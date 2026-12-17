/* Tests de la limite d'essais admin.
   Lancer avec : node --test tests/
   (node:test et node:assert, aucune dépendance ajoutée) */

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { verifierAdmin, DUREE_MS } from "../netlify/functions/_admin.js";

/* Faux stockage Blobs, en mémoire */
function fauxStore() {
  const donnees = new Map();
  return {
    donnees,
    async get(cle) { return donnees.has(cle) ? structuredClone(donnees.get(cle)) : null; },
    async setJSON(cle, valeur) { donnees.set(cle, structuredClone(valeur)); },
    async delete(cle) { donnees.delete(cle); },
  };
}

const requete = (motDePasse) =>
  new Request("http://localhost/.netlify/functions/admin-temoignages", {
    headers: motDePasse === undefined ? {} : { "x-admin-password": motDePasse },
  });

const T0 = 1_700_000_000_000;
let store;

beforeEach(() => {
  process.env.ADMIN_PASSWORD = "bon-mot-de-passe";
  store = fauxStore();
});

async function echouer(n, ip = "1.2.3.4", maintenant = T0) {
  let res;
  for (let i = 0; i < n; i++) res = await verifierAdmin(requete("faux"), { ip }, store, maintenant);
  return res;
}

test("bon mot de passe : accès autorisé et compteur effacé", async () => {
  await echouer(3);
  const res = await verifierAdmin(requete("bon-mot-de-passe"), { ip: "1.2.3.4" }, store, T0);
  assert.equal(res, null);
  assert.equal(store.donnees.has("ip/1.2.3.4"), false);
});

test("mauvais mot de passe : 401 et un échec compté", async () => {
  const res = await echouer(1);
  assert.equal(res.status, 401);
  assert.equal(store.donnees.get("ip/1.2.3.4").echecs, 1);
});

test("10e échec : 429 avec Retry-After", async () => {
  assert.equal((await echouer(9)).status, 401);
  const res = await echouer(1);
  assert.equal(res.status, 429);
  assert.equal(res.headers.get("retry-after"), String(DUREE_MS / 1000));
});

test("pendant le blocage, même le bon mot de passe est refusé", async () => {
  await echouer(10);
  const res = await verifierAdmin(requete("bon-mot-de-passe"), { ip: "1.2.3.4" }, store, T0 + 60_000);
  assert.equal(res.status, 429);
  assert.equal(res.headers.get("retry-after"), String(DUREE_MS / 1000 - 60));
});

test("après 15 minutes, le bon mot de passe passe de nouveau", async () => {
  await echouer(10);
  const res = await verifierAdmin(requete("bon-mot-de-passe"), { ip: "1.2.3.4" }, store, T0 + DUREE_MS);
  assert.equal(res, null);
});

test("les échecs anciens de plus de 15 minutes ne comptent plus", async () => {
  await echouer(9);
  const res = await echouer(1, "1.2.3.4", T0 + DUREE_MS);
  assert.equal(res.status, 401);
  assert.equal(store.donnees.get("ip/1.2.3.4").echecs, 1);
});

test("ADMIN_PASSWORD vide ou absent : toujours 401, jamais null", async () => {
  for (const valeur of ["", undefined]) {
    if (valeur === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = valeur;
    for (const essai of ["", undefined, "x"]) {
      const res = await verifierAdmin(requete(essai), { ip: `ip-${valeur}-${essai}` }, store, T0);
      assert.notEqual(res, null);
      assert.equal(res.status, 401);
    }
  }
});

test("deux IP ont des compteurs séparés", async () => {
  await echouer(10, "1.1.1.1");
  const res = await verifierAdmin(requete("bon-mot-de-passe"), { ip: "2.2.2.2" }, store, T0);
  assert.equal(res, null);
  assert.equal((await verifierAdmin(requete("faux"), { ip: "1.1.1.1" }, store, T0)).status, 429);
});

test("IP absente : comptée sous « inconnue »", async () => {
  await verifierAdmin(requete("faux"), {}, store, T0);
  assert.equal(store.donnees.get("ip/inconnue").echecs, 1);
});
