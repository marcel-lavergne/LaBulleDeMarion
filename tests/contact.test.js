/* Tests du formulaire de contact (côté serveur).
   Lancer avec : node --test tests/
   Faux stockage et faux réseau : aucun e-mail n'est envoyé. */

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fonction from "../netlify/functions/contact.js";
import {
  traiterContact, HEURE_MS, JOUR_MS, MOIS_MS, CORPS_MAX,
  PRENOM_MAX, EMAIL_MAX, MESSAGE_MAX, PAR_HEURE_ET_IP, PAR_JOUR, PAR_MOIS,
} from "../netlify/lib/contact.js";
import {
  CONTACT_EMAIL, EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY,
} from "../src/config/email.js";

const T0 = 1_700_000_000_000;
const IP = "1.2.3.4";
const VALIDE = { prenom: "Marie", email: "marie@exemple.fr", message: "Bonjour,\nune question." };

const vraiFetch = globalThis.fetch;
const vraiConsoleError = console.error;
const vraieCle = process.env.EMAILJS_PRIVATE_KEY;

let store, appels, journal, reponseEmailJS;

/* Faux stockage Blobs, en mémoire */
function fauxStore() {
  const donnees = new Map();
  return {
    donnees,
    async get(cle) { return donnees.has(cle) ? structuredClone(donnees.get(cle)) : null; },
    async setJSON(cle, valeur) { donnees.set(cle, structuredClone(valeur)); },
  };
}

beforeEach(() => {
  store = fauxStore();
  appels = [];
  journal = [];
  reponseEmailJS = () => new Response("OK", { status: 200 });
  process.env.EMAILJS_PRIVATE_KEY = "cle-de-test";
  globalThis.fetch = async (url, options) => {
    appels.push({ url, options, corps: JSON.parse(options.body) });
    return reponseEmailJS();
  };
  console.error = (...args) => journal.push(args.join(" "));
});

afterEach(() => {
  globalThis.fetch = vraiFetch;
  console.error = vraiConsoleError;
  if (vraieCle === undefined) delete process.env.EMAILJS_PRIVATE_KEY;
  else process.env.EMAILJS_PRIVATE_KEY = vraieCle;
});

const requete = (corps) =>
  new Request("http://localhost/.netlify/functions/contact", {
    method: "POST",
    body: typeof corps === "string" ? corps : JSON.stringify(corps),
  });

const envoyer = (champs = {}, { ip = IP, maintenant = T0 } = {}) =>
  traiterContact(requete({ ...VALIDE, ...champs }), { ip }, () => store, maintenant);

/* Refusé, sans envoi et sans compter d'essai */
async function refuse(res, status) {
  assert.equal(res.status, status);
  assert.ok((await res.json()).erreur);
  assert.equal(appels.length, 0);
  assert.equal(store.donnees.size, 0);
}

/* ── Envoi ── */

test("message valide : envoyé à CONTACT_EMAIL avec le modèle de contact", async () => {
  const res = await envoyer();
  assert.equal(res.status, 200);
  assert.equal(appels.length, 1);
  assert.equal(appels[0].url, "https://api.emailjs.com/api/v1.0/email/send");
  assert.ok(appels[0].options.signal instanceof AbortSignal);
  assert.deepEqual(appels[0].corps, {
    service_id: EMAILJS_SERVICE_ID,
    template_id: EMAILJS_TEMPLATE_ID,
    user_id: EMAILJS_PUBLIC_KEY,
    accessToken: "cle-de-test",
    template_params: {
      to_email: CONTACT_EMAIL,
      from_name: VALIDE.prenom,
      from_email: VALIDE.email,
      reply_to: VALIDE.email,
      message: VALIDE.message,
    },
  });
});

test("des champs en plus ne changent rien à l'envoi", async () => {
  await envoyer();
  const res = await envoyer({
    to_email: "autre@exemple.fr", reply_to: "autre@exemple.fr", subject: "Autre", bcc: "autre@exemple.fr",
    template_id: "autre", service_id: "autre", template_params: { to_email: "autre@exemple.fr" },
  });
  assert.equal(res.status, 200);
  assert.deepEqual(appels[1].corps, appels[0].corps);
});

test("la fonction refuse les autres méthodes que POST", async () => {
  const res = await fonction(new Request("http://localhost/.netlify/functions/contact"), { ip: IP });
  assert.equal(res.status, 405);
  assert.equal(appels.length, 0);
});

/* ── Vérification ── */

for (const champ of ["prenom", "email", "message"]) {
  for (const valeur of [undefined, null, "", "   ", 12, true, ["a@b.fr"], { a: 1 }]) {
    test(`${champ} = ${JSON.stringify(valeur)} : refusé`, async () => {
      await refuse(await envoyer({ [champ]: valeur }), 400);
    });
  }
}

test("corps illisible ou qui n'est pas un objet : refusé", async () => {
  for (const corps of ["", "{", "null", "12", "\"texte\"", "[]"]) {
    await refuse(await traiterContact(requete(corps), { ip: IP }, () => store, T0), 400);
  }
});

test("champ piège rempli : fausse réussite, rien n'est envoyé ni compté", async () => {
  const res = await envoyer({ site_web: "x" });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(appels.length, 0);
  assert.equal(store.donnees.size, 0);
});

test("champ piège vide : envoyé ; autre chose qu'une chaîne : refusé", async () => {
  await refuse(await envoyer({ site_web: 1 }), 400);
  assert.equal((await envoyer({ site_web: "" })).status, 200);
});

test("longueurs : le maximum passe entier, un caractère de plus est refusé", async () => {
  const email = (n) => "a".repeat(n - "@exemple.fr".length) + "@exemple.fr";
  await refuse(await envoyer({ prenom: "é".repeat(PRENOM_MAX + 1) }), 400);
  await refuse(await envoyer({ email: email(EMAIL_MAX + 1) }), 400);
  await refuse(await envoyer({ message: "é".repeat(MESSAGE_MAX + 1) }), 400);

  const champs = { prenom: "é".repeat(PRENOM_MAX), email: email(EMAIL_MAX), message: "€".repeat(MESSAGE_MAX) };
  assert.equal((await envoyer(champs)).status, 200);
  const p = appels[0].corps.template_params;
  assert.deepEqual([p.from_name, p.from_email, p.message], [champs.prenom, champs.email, champs.message]);
});

test("corps de plus de 10 Ko : refusé avant la lecture en JSON", async () => {
  // JSON invalide : un 413 (et non 400) montre qu'il n'a pas été lu.
  await refuse(await traiterContact(requete("{".repeat(CORPS_MAX + 1)), { ip: IP }, () => store, T0), 413);
  // La taille compte en octets : 2 octets par « é ».
  await refuse(await traiterContact(requete("é".repeat(CORPS_MAX / 2 + 1)), { ip: IP }, () => store, T0), 413);
});

test("content-length annoncé trop grand : refusé sans lire le corps", async () => {
  const req = {
    method: "POST",
    headers: new Headers({ "content-length": String(CORPS_MAX + 1) }),
    text: () => assert.fail("le corps ne doit pas être lu"),
  };
  await refuse(await traiterContact(req, { ip: IP }, () => store, T0), 413);
});

test("caractères de contrôle dans le prénom ou l'e-mail : refusés", async () => {
  for (const c of ["\n", "\r", "\t", "\0", "\x1b", "\x7f", "\x85"]) {
    await refuse(await envoyer({ prenom: `Ma${c}rie` }), 400);
    await refuse(await envoyer({ prenom: `Marie${c}` }), 400);
    await refuse(await envoyer({ email: `marie${c}@exemple.fr` }), 400);
    await refuse(await envoyer({ email: `marie@exemple.fr${c}` }), 400);
  }
});

test("liens dans le prénom ou le message : refusés", async () => {
  for (const lien of ["http://exemple.fr", "HTTPS://exemple.fr", "www.exemple.fr"]) {
    await refuse(await envoyer({ prenom: lien }), 400);
    await refuse(await envoyer({ message: `Voir ${lien} merci` }), 400);
  }
});

test("e-mail : une seule adresse, sans nom autour", async () => {
  for (const email of [
    "marie", "marie@exemple", "@exemple.fr", "marie@@exemple.fr", "marie @exemple.fr",
    "a@exemple.fr,b@exemple.fr", "a@exemple.fr;b@exemple.fr", "a@exemple.fr b@exemple.fr",
    "a,b@exemple.fr", "a;b@exemple.fr", "Marie <a@exemple.fr>", "<a@exemple.fr>",
    "\"marie\"@exemple.fr", "“marie”@exemple.fr", "marie@exemple.fr,", "marie@exemple.fr>",
  ]) {
    await refuse(await envoyer({ email }), 400);
  }
  for (const email of ["marie.o'neil+bebe@mail.exemple.fr", " marie@exemple.fr "]) {
    assert.equal((await envoyer({ email })).status, 200);
    assert.equal(appels.at(-1).corps.template_params.reply_to, email.trim());
  }
});

/* ── Limite d'envois ── */

/* Un compteur déjà rempli de n envois, tous à la même date */
const remplir = (n, date) => store.donnees.set("compteur", { ips: [], envois: Array(n).fill(date) });

async function limite(res) {
  assert.equal(res.status, 429);
  const { erreur } = await res.json();
  assert.ok(erreur.includes("07 43 71 41 53"));
  assert.ok(erreur.includes(CONTACT_EMAIL));
}

test("les maximums sont ceux prévus", () => {
  assert.deepEqual([PAR_HEURE_ET_IP, PAR_JOUR, PAR_MOIS], [5, 20, 100]);
});

test("par IP : le 6e essai en une heure est refusé, une autre IP passe", async () => {
  for (let i = 0; i < PAR_HEURE_ET_IP; i++) assert.equal((await envoyer()).status, 200);
  await limite(await envoyer({}, { maintenant: T0 + HEURE_MS - 1 }));
  assert.equal(appels.length, PAR_HEURE_ET_IP);
  assert.equal((await envoyer({}, { ip: "5.6.7.8" })).status, 200);
  assert.equal((await envoyer({}, { maintenant: T0 + HEURE_MS })).status, 200);
});

test("par jour : le 21e essai du site est refusé, puis repasse après 24 h", async () => {
  remplir(PAR_JOUR - 1, T0);
  assert.equal((await envoyer()).status, 200);
  await limite(await envoyer({}, { ip: "5.6.7.8", maintenant: T0 + JOUR_MS - 1 }));
  assert.equal(appels.length, 1);
  assert.equal((await envoyer({}, { maintenant: T0 + JOUR_MS })).status, 200);
});

test("par mois : le 101e essai du site est refusé, puis repasse", async () => {
  remplir(PAR_MOIS - 1, T0 - 2 * JOUR_MS);
  assert.equal((await envoyer()).status, 200);
  await limite(await envoyer({}, { ip: "5.6.7.8" }));
  assert.equal(appels.length, 1);
  assert.equal((await envoyer({}, { maintenant: T0 - 2 * JOUR_MS + MOIS_MS })).status, 200);
});

test("l'essai est compté avant l'appel à EmailJS, même si l'envoi échoue", async () => {
  let comptesPendantAppel;
  reponseEmailJS = () => {
    comptesPendantAppel = store.donnees.get("compteur")?.envois.length;
    return new Response("détail", { status: 500 });
  };
  assert.equal((await envoyer()).status, 502);
  assert.equal(comptesPendantAppel, 1);
  for (let i = 1; i < PAR_HEURE_ET_IP; i++) await envoyer();
  await limite(await envoyer());
});

test("les IP de plus d'une heure sont effacées à l'écriture", async () => {
  await envoyer({}, { ip: "9.9.9.9" });
  await envoyer({}, { maintenant: T0 + HEURE_MS });
  const etat = store.donnees.get("compteur");
  assert.deepEqual(etat.ips, [{ ip: IP, date: T0 + HEURE_MS }]);
  assert.equal(etat.envois.length, 2);
});

test("IP absente : comptée sous « inconnue »", async () => {
  await traiterContact(requete(VALIDE), undefined, () => store, T0);
  assert.equal(store.donnees.get("compteur").ips[0].ip, "inconnue");
});

test("compteur illisible, impossible à ouvrir ou à écrire : envoi refusé", async () => {
  const panne = async () => { throw new Error(`panne ${IP}`); };
  const stores = [
    () => { throw new Error("pas de stockage"); },
    () => ({ ...store, get: panne }),
    () => ({ ...store, setJSON: panne }),
    ...[{}, [], "x", 0, { ips: [] }, { ips: [], envois: ["x"] }, { ips: [null], envois: [] }]
      .map((etat) => () => ({ ...store, get: async () => etat })),
  ];
  for (const ouvrir of stores) {
    const res = await traiterContact(requete(VALIDE), { ip: IP }, ouvrir, T0);
    await refuse(res, 503);
  }
  assert.ok(!journal.join("\n").includes(IP));
});

/* ── Échec d'EmailJS ── */

test("échec d'EmailJS : erreur neutre, et seulement le code HTTP au journal", async () => {
  reponseEmailJS = () => new Response(`secret ${VALIDE.email}`, { status: 422 });
  const res = await envoyer();
  assert.equal(res.status, 502);
  const { erreur } = await res.json();
  assert.ok(!/EmailJS|422|secret/i.test(erreur));
  assert.deepEqual(journal, ["Contact — EmailJS : 422"]);
});

test("EmailJS ne répond pas : erreur neutre, sans détail au journal", async () => {
  reponseEmailJS = () => { throw new Error(`délai dépassé ${VALIDE.email}`); };
  assert.equal((await envoyer()).status, 502);
  assert.deepEqual(journal, ["Contact — EmailJS : sans réponse"]);
});
