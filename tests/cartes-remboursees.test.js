/* Tests des cartes marquées « remboursée ».
   Faux stockage et faux réseau : aucun vrai mail, paiement ou accès à Netlify.
   Lancer avec : node --test tests/ */

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import adminCartes from "../netlify/functions/admin-cartes.js";
import webhook from "../netlify/functions/stripe-webhook.js";
import { installerFauxReseau, messageStripe, ancienneCarte, requeteAdmin } from "./outils/faux-reseau.js";

/* Le PDF a besoin de ressources/fichiers.js, absent du dépôt : on le génère
   comme le fait « npm run build », PUIS on charge la fonction (d'où import()). */
await import("../scripts/encoder-carte.mjs");
const { default: pdf } = await import("../netlify/functions/carte-cadeau-pdf.js");

const NUMERO = "BDM-ABCDEF";
const CLE = `carte/${NUMERO}`;
const REMBOURSEE = "2026-03-01T10:00:00.000Z";
let reseau;

beforeEach(() => { reseau = installerFauxReseau(); });

const agir = (action, extra = {}, methode = "PUT") =>
  adminCartes(requeteAdmin(methode, { numero: NUMERO, action, ...extra }), { ip: "1.2.3.4" });
const lePdf = (jeton) =>
  pdf(new Request(`http://localhost/.netlify/functions/carte-cadeau-pdf?n=${NUMERO}&t=${jeton}`));

test("rembourser n'ajoute que la date ; annuler rend la carte exactement comme avant", async () => {
  for (const avant of [ancienneCarte(), ancienneCarte({ statut: "utilisee", solde: 0, modifieLe: REMBOURSEE })]) {
    reseau.poser(CLE, avant);
    const res = await agir("rembourser");
    assert.equal(res.status, 200);
    const { remboursee, ...reste } = reseau.lire(CLE);
    assert.ok(!Number.isNaN(Date.parse(remboursee)));
    assert.deepEqual(reste, avant);

    assert.equal((await agir("annuler-remboursement")).status, 200);
    assert.deepEqual(reseau.lire(CLE), avant);
  }
});

test("carte remboursée : toutes les autres actions sont refusées, rien ne change", async () => {
  const carte = ancienneCarte({ remboursee: REMBOURSEE });
  reseau.poser(CLE, carte);
  const essais = [
    ["utiliser"], ["deduire", { montant: 10 }], ["annuler"], ["prolonger", { date: "2027-01-01" }],
    ["rembourser"], ["inconnue"], ["renvoyer", {}, "POST"], ["annuler-remboursement", {}, "POST"],
  ];
  for (const essai of essais) assert.equal((await agir(...essai)).status, 409, essai[0]);
  assert.deepEqual(reseau.lire(CLE), carte);
  assert.equal(reseau.mails.length, 0);
});

test("annuler un remboursement qui n'existe pas : 400", async () => {
  reseau.poser(CLE, ancienneCarte());
  assert.equal((await agir("annuler-remboursement")).status, 400);
});

test("PDF : jeton vérifié d'abord (404 identique), puis 410 si remboursée, et 200 après annulation", async () => {
  reseau.poser(CLE, ancienneCarte());
  const mauvaisAvant = await lePdf("b".repeat(32));
  const bonAvant = await lePdf("a".repeat(32));
  assert.equal(bonAvant.status, 200);
  assert.equal(bonAvant.headers.get("content-type"), "application/pdf");

  reseau.poser(CLE, ancienneCarte({ remboursee: REMBOURSEE }));
  const mauvais = await lePdf("b".repeat(32));
  assert.equal(mauvais.status, 404);
  assert.equal(await mauvais.text(), await mauvaisAvant.text());
  const bon = await lePdf("a".repeat(32));
  assert.equal(bon.status, 410);
  assert.equal(await bon.text(), "Cette carte n'est plus valable, contactez Marion");

  assert.equal((await agir("annuler-remboursement")).status, 200);
  const retour = await lePdf("a".repeat(32));
  assert.equal(retour.status, 200);
  assert.equal(retour.headers.get("content-type"), "application/pdf");
});

test("webhook : carte remboursée, 200 sans mail, « remboursee » conservé", async () => {
  const carte = ancienneCarte({ remboursee: REMBOURSEE, mails: undefined });
  reseau.poser(CLE, carte);
  reseau.poser("session/cs_test_1", { numero: NUMERO });
  const avant = reseau.lire(CLE);
  assert.equal((await webhook(messageStripe())).status, 200);
  assert.equal(reseau.mails.length, 0);
  assert.deepEqual(reseau.lire(CLE), avant);
});

test("cartes existantes : lues telles quelles, et les actions habituelles marchent", async () => {
  const carte = ancienneCarte();
  reseau.poser(CLE, carte);
  const res = await adminCartes(requeteAdmin("GET"), { ip: "1.2.3.4" });
  assert.deepEqual(await res.json(), [carte]);
  assert.deepEqual(reseau.lire(CLE), carte);

  assert.equal((await agir("deduire", { montant: 20 })).status, 200);
  assert.equal(reseau.lire(CLE).solde, 30);
  assert.equal((await agir("annuler")).status, 200);
  assert.equal(reseau.lire(CLE).solde, 50);
  assert.equal((await agir("renvoyer", {}, "POST")).status, 200);
  assert.equal(reseau.mails.length, 1);
});
