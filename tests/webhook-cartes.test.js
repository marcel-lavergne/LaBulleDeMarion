/* Tests du webhook Stripe : une carte payée arrive toujours, une seule fois.
   Faux stockage et faux réseau : aucun vrai mail, paiement ou accès à Netlify.
   Lancer avec : node --test tests/ */

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import webhook from "../netlify/functions/stripe-webhook.js";
import adminCartes from "../netlify/functions/admin-cartes.js";
import { ecrireSiNouveau } from "../netlify/lib/cartes.js";
import {
  installerFauxReseau, messageStripe, ancienneCarte, requeteAdmin, PAYE_LE,
} from "./outils/faux-reseau.js";

const CONTEXTE = { ip: "1.2.3.4" };
let reseau;

beforeEach(() => {
  reseau = installerFauxReseau();
  console.error = () => {}; // les échecs sont voulus
});

const laCarte = () => {
  const cles = reseau.cles("carte/");
  assert.equal(cles.length, 1, "une seule carte attendue");
  return reseau.lire(cles[0]);
};

/* ── Écriture conditionnelle ── */

test("ecrireSiNouveau : clé libre, la valeur écrite est renvoyée et if-none-match est envoyé", async () => {
  const relue = await ecrireSiNouveau("carte/X", { jeton: "a" }, () => true);
  assert.deepEqual(relue, { jeton: "a" });
  assert.deepEqual(reseau.ecritures, [{ cle: "carte/X", conditionnelle: true }]);
});

test("ecrireSiNouveau : écriture refusée (403), erreur", async () => {
  reseau.refuserEcriture = () => true;
  await assert.rejects(ecrireSiNouveau("carte/X", { jeton: "a" }, () => true), /non confirmée/);
});

test("ecrireSiNouveau : valeur différente, reprise si acceptable, sinon erreur, jamais remplacée", async () => {
  reseau.poser("carte/X", { jeton: "b" });
  assert.deepEqual(await ecrireSiNouveau("carte/X", { jeton: "a" }, (v) => v.jeton === "b"), { jeton: "b" });
  await assert.rejects(ecrireSiNouveau("carte/X", { jeton: "a" }, () => false), /déjà prise/);
  assert.deepEqual(reseau.lire("carte/X"), { jeton: "b" });
});

/* ── Création de la carte ── */

test("paiement validé : carte créée sous condition, trois mails notés, 200", async () => {
  const res = await webhook(messageStripe());
  assert.equal(res.status, 200);
  const carte = laCarte();
  assert.equal(carte.montant, 80);
  assert.equal(reseau.mails.length, 3);
  assert.deepEqual(Object.keys(reseau.lire(`mails/${carte.numero}`)), ["carte", "confirmation", "marion"]);
  for (const prefixe of ["session/", "carte/"]) {
    const ecritures = reseau.ecritures.filter((e) => e.cle.startsWith(prefixe));
    assert.deepEqual(ecritures.map((e) => e.conditionnelle), [true], prefixe);
  }
});

test("même message reçu à nouveau : ni carte ni mail de plus", async () => {
  await webhook(messageStripe());
  const avant = laCarte();
  assert.equal((await webhook(messageStripe())).status, 200);
  assert.deepEqual(laCarte(), avant);
  assert.equal(reseau.mails.length, 3);
});

test("enregistrement en échec puis repris : numéro réservé gardé, validité depuis le paiement", async () => {
  reseau.refuserEcriture = (cle) => cle.startsWith("carte/");
  assert.equal((await webhook(messageStripe())).status, 500);
  assert.equal(reseau.mails.length, 0);
  assert.equal(reseau.cles("carte/").length, 0);
  const { numero } = reseau.lire("session/cs_test_1");

  reseau.refuserEcriture = () => false;
  assert.equal((await webhook(messageStripe())).status, 200);
  const carte = laCarte();
  assert.equal(carte.numero, numero);
  assert.equal(carte.createdAt, PAYE_LE);
  assert.equal(carte.expireLe.slice(0, 10), "2026-07-15");
  assert.equal(reseau.mails.length, 3);
});

test("réservation refusée : 500, aucune carte et aucun mail", async () => {
  reseau.refuserEcriture = (cle) => cle.startsWith("session/");
  assert.equal((await webhook(messageStripe())).status, 500);
  assert.equal(reseau.donnees.size, 0);
  assert.equal(reseau.mails.length, 0);
});

test("deux envois simultanés : une seule carte", async () => {
  const reponses = await Promise.all([webhook(messageStripe()), webhook(messageStripe())]);
  assert.deepEqual(reponses.map((r) => r.status), [200, 200]);
  assert.equal(reseau.ecritures.filter((e) => e.cle.startsWith("session/")).length, 2, "les deux envois se croisent");
  const { numero } = laCarte();
  assert.deepEqual(await Promise.all(reponses.map((r) => r.json())), [{ recu: true, numero }, { recu: true, numero }]);
});

test("carte écrite par un autre envoi du même paiement : reprise avec son jeton", async () => {
  const autre = ancienneCarte({ mails: undefined });
  reseau.poser("session/cs_test_1", { numero: autre.numero });
  reseau.avantEcriture = (cle) => { if (cle.startsWith("carte/")) reseau.poser(cle, autre); };
  assert.equal((await webhook(messageStripe())).status, 200);
  assert.equal(laCarte().jeton, autre.jeton);
  assert.equal(reseau.mails.length, 3);
});

test("carte d'un autre paiement sous le même numéro : 500, aucun mail, carte intacte", async () => {
  const autre = ancienneCarte({ stripe: { sessionId: "cs_autre" }, mails: undefined });
  reseau.poser("session/cs_test_1", { numero: autre.numero });

  // Elle apparaît au moment de l'écriture…
  reseau.avantEcriture = (cle) => { if (cle.startsWith("carte/")) reseau.poser(cle, autre); };
  assert.equal((await webhook(messageStripe())).status, 500);
  // … ou elle est déjà là à la lecture
  assert.equal((await webhook(messageStripe())).status, 500);

  assert.equal(reseau.mails.length, 0);
  assert.equal(laCarte().stripe.sessionId, "cs_autre");
});

/* ── Mails ── */

test("un mail en échec : les autres partent, l'essai suivant n'envoie que celui qui manque", async () => {
  reseau.refuserMail = (p) => p.to_email === "zoe@example.com";
  assert.equal((await webhook(messageStripe())).status, 500);
  assert.equal(reseau.mails.length, 2);
  const carte = laCarte();

  reseau.refuserMail = () => false;
  reseau.mails.length = 0;
  assert.equal((await webhook(messageStripe())).status, 200);
  assert.deepEqual(reseau.mails, ["Alice vous offre une carte cadeau La Bulle de Marion"]);
  assert.deepEqual(laCarte(), carte, "la carte n'est pas réécrite");
});

test("mail parti mais impossible à noter : 500", async () => {
  reseau.refuserEcriture = (cle) => cle.startsWith("mails/");
  assert.equal((await webhook(messageStripe())).status, 500);
});

test("ancienne carte aux mails déjà envoyés : 200 sans aucun mail ni écriture", async () => {
  reseau.poser("carte/BDM-ABCDEF", ancienneCarte());
  reseau.poser("session/cs_test_1", { numero: "BDM-ABCDEF" });
  assert.equal((await webhook(messageStripe())).status, 200);
  assert.equal(reseau.mails.length, 0);
  assert.equal(reseau.ecritures.length, 0);
});

/* ── Ce que l'admin affiche ── */

test("admin : mails.envoyes est juste pour les cartes anciennes et nouvelles", async () => {
  reseau.refuserMail = (p) => p.to_email === "zoe@example.com";
  await webhook(messageStripe({ id: "cs_test_2" }));
  reseau.poser("carte/BDM-ABCDEF", ancienneCarte());
  const { numero } = reseau.lire("session/cs_test_2");
  const envoyes = async () => {
    const cartes = await (await adminCartes(requeteAdmin("GET"), CONTEXTE)).json();
    return Object.fromEntries(cartes.map((c) => [c.numero, c.mails.envoyes]));
  };
  assert.deepEqual(await envoyes(), { "BDM-ABCDEF": true, [numero]: false });

  reseau.refuserMail = () => false;
  await webhook(messageStripe({ id: "cs_test_2" }));
  assert.deepEqual(await envoyes(), { "BDM-ABCDEF": true, [numero]: true });

  // Une action renvoie la même information, sans l'enregistrer dans la carte
  const res = await adminCartes(requeteAdmin("PUT", { numero, action: "deduire", montant: 10 }), CONTEXTE);
  assert.equal((await res.json()).mails.envoyes, true);
  assert.equal(reseau.lire(`carte/${numero}`).mails, undefined);
});
