/* Tests du dépôt d'un témoignage et de sa notification par e-mail.
   Lancer avec : node --test tests/
   Faux stockages et faux réseau : aucun e-mail n'est envoyé. */

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { traiterTemoignages } from "../netlify/functions/temoignages.js";
import { traiterContact, PAR_HEURE_ET_IP, PAR_JOUR, PAR_MOIS, JOUR_MS } from "../netlify/lib/contact.js";
import { CONTACT_EMAIL, EMAILJS_TEMPLATE_ID } from "../src/config/email.js";

const T0 = 1_700_000_000_000;
const IP = "1.2.3.4";
const VALIDE = { author: "Maman de Léa", detail: "Bain enveloppé", text: "Un très beau moment.", site_web: "" };

const vraiFetch = globalThis.fetch;
const vraiConsoleError = console.error;

let temoignages, compteur, appels, journal, reponseEmailJS, ouvrirStore;

beforeEach(() => {
  temoignages = [];
  compteur = null;
  appels = [];
  journal = [];
  reponseEmailJS = () => new Response("OK", { status: 200 });
  ouvrirStore = () => ({
    async get() { return structuredClone(compteur); },
    async setJSON(cle, valeur) { compteur = structuredClone(valeur); },
  });
  globalThis.fetch = async (url, options) => {
    // L'enregistrement doit être fait AVANT la notification.
    appels.push({ url, corps: JSON.parse(options.body), dejaEnregistres: temoignages.length });
    return reponseEmailJS();
  };
  console.error = (...args) => journal.push(args.join(" "));
});

afterEach(() => {
  globalThis.fetch = vraiFetch;
  console.error = vraiConsoleError;
});

const requete = (corps) =>
  new Request("http://localhost/.netlify/functions/temoignages", { method: "POST", body: JSON.stringify(corps) });

const requeteContact = () =>
  new Request("http://localhost/.netlify/functions/contact", {
    method: "POST",
    body: JSON.stringify({ prenom: "Marie", email: "marie@exemple.fr", message: "Bonjour" }),
  });

const deposer = (champs = {}, ip = IP) =>
  traiterTemoignages(requete({ ...VALIDE, ...champs }), { ip }, {
    lire: async () => structuredClone(temoignages),
    ecrire: async (liste) => { temoignages = structuredClone(liste); },
    ouvrirStore: () => ouvrirStore(),
    maintenant: T0,
  });

test("dépôt valide : enregistré, puis notification avec le modèle de contact", async () => {
  const res = await deposer();
  assert.equal(res.status, 201);
  assert.equal(temoignages.length, 1);
  assert.equal(temoignages[0].approved, false);
  assert.equal(appels.length, 1);
  assert.equal(appels[0].dejaEnregistres, 1);
  assert.equal(appels[0].corps.template_id, EMAILJS_TEMPLATE_ID);
  assert.deepEqual(appels[0].corps.template_params, {
    to_email: CONTACT_EMAIL,
    from_name: VALIDE.author,
    from_email: CONTACT_EMAIL,
    reply_to: CONTACT_EMAIL,
    message: "NOUVEAU TÉMOIGNAGE EN ATTENTE (à valider dans /admin)\n\nAuteur : Maman de Léa\nSoin : Bain enveloppé\n\nUn très beau moment.",
  });
});

test("un autre destinataire dans le corps ne change rien", async () => {
  await deposer();
  await deposer({
    to_email: "autre@exemple.fr", reply_to: "autre@exemple.fr", from_email: "autre@exemple.fr",
    template_id: "autre", template_params: { to_email: "autre@exemple.fr" },
  });
  assert.equal(appels.length, 2);
  assert.deepEqual(appels[1].corps, appels[0].corps);
});

test("la notification reprend les valeurs coupées, sans caractère de contrôle dans le nom", async () => {
  await deposer({ author: "a\r\nb\u2028" + "c".repeat(200), detail: "d".repeat(200), text: "t".repeat(3000) });
  const t = temoignages[0];
  assert.deepEqual([t.author.length, t.detail.length, t.text.length], [120, 160, 2000]);
  const p = appels[0].corps.template_params;
  assert.equal(p.from_name, "ab" + "c".repeat(115));
  assert.ok(p.message.endsWith(`Auteur : ${t.author}\nSoin : ${t.detail}\n\n${t.text}`));
});

test("sans soin ni nom lisible : valeurs de remplacement", async () => {
  await deposer({ author: "\0", detail: "" });
  const p = appels[0].corps.template_params;
  assert.equal(p.from_name, "Témoignage");
  assert.ok(p.message.includes("\nSoin : —\n"));
});

test("champ piège ou dépôt refusé : rien d'enregistré, envoyé ni compté", async () => {
  assert.equal((await deposer({ site_web: "x" })).status, 201);
  assert.equal((await deposer({ author: " " })).status, 400);
  assert.equal((await deposer({ text: "" })).status, 400);
  assert.equal(temoignages.length, 0);

  temoignages = Array.from({ length: 50 }, () => ({ approved: false }));
  assert.equal((await deposer()).status, 429);
  assert.equal(temoignages.length, 50);
  assert.equal(appels.length, 0);
  assert.equal(compteur, null);
});

test("enregistrement impossible : aucune notification", async () => {
  await assert.rejects(traiterTemoignages(requete(VALIDE), { ip: IP }, {
    lire: async () => [],
    ecrire: async () => { throw new Error("panne"); },
    ouvrirStore: () => ouvrirStore(),
  }));
  assert.equal(appels.length, 0);
});

/* ── La notification ne bloque jamais le dépôt ── */

async function enregistreSansEnvoi(nbAppels) {
  const avant = temoignages.length;
  assert.equal((await deposer()).status, 201);
  assert.equal(temoignages.length, avant + 1);
  assert.equal(appels.length, nbAppels);
}

test("plafonds atteints (IP, jour, mois) : enregistré, sans notification", async () => {
  for (let i = 0; i < PAR_HEURE_ET_IP; i++) await deposer();
  await enregistreSansEnvoi(PAR_HEURE_ET_IP);
  compteur = { ips: [], envois: Array(PAR_JOUR).fill(T0) };
  await enregistreSansEnvoi(PAR_HEURE_ET_IP);
  compteur = { ips: [], envois: Array(PAR_MOIS).fill(T0 - 2 * JOUR_MS) };
  await enregistreSansEnvoi(PAR_HEURE_ET_IP);
});

test("compteur en panne : enregistré, sans notification ni détail au journal", async () => {
  const panne = async () => { throw new Error(`panne ${IP}`); };
  for (const ouvrir of [
    () => { throw new Error(`panne ${IP}`); },
    () => ({ get: panne }),
    () => ({ get: async () => null, setJSON: panne }),
    () => ({ get: async () => "illisible" }),
  ]) {
    ouvrirStore = ouvrir;
    await enregistreSansEnvoi(0);
  }
  assert.deepEqual(new Set(journal), new Set(["Témoignages — compteur d'envois indisponible"]));
});

test("échec d'EmailJS : enregistré, seulement le code HTTP au journal", async () => {
  reponseEmailJS = () => new Response(`détail ${VALIDE.author}`, { status: 422 });
  await enregistreSansEnvoi(1);
  reponseEmailJS = () => { throw new Error(`délai dépassé ${VALIDE.author}`); };
  await enregistreSansEnvoi(2);
  assert.deepEqual(journal, ["Témoignages — EmailJS : 422", "Témoignages — EmailJS : sans réponse"]);
});

test("délai dépassé : 3 s pour la notification, 8 s pour le contact, dépôt enregistré", async (t) => {
  // Le délai demandé est noté, puis écourté pour ne pas attendre.
  const delais = [];
  t.mock.method(AbortSignal, "timeout", (ms) => {
    delais.push(ms);
    const c = new AbortController();
    setTimeout(() => c.abort(new DOMException("délai", "TimeoutError")), 5);
    return c.signal;
  });
  globalThis.fetch = (url, { signal }) =>
    new Promise((_, rejeter) => signal.addEventListener("abort", () => rejeter(signal.reason)));

  assert.equal((await deposer()).status, 201);
  assert.equal(temoignages.length, 1);
  assert.deepEqual(journal, ["Témoignages — EmailJS : sans réponse"]);

  assert.equal((await traiterContact(requeteContact(), { ip: IP }, ouvrirStore, T0)).status, 502);
  assert.deepEqual(delais, [3000, 8000]);
});

test("le compteur est commun avec le formulaire de contact", async () => {
  for (let i = 0; i < PAR_HEURE_ET_IP; i++) await deposer();
  assert.equal((await traiterContact(requeteContact(), { ip: IP }, ouvrirStore, T0)).status, 429);
});
