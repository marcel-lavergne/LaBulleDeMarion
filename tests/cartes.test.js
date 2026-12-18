/* Tests de trouverTarif (prix des cartes cadeaux, côté serveur).
   Lancer avec : node --test tests/
   (node:test et node:assert, aucune dépendance ajoutée) */

import { test } from "node:test";
import assert from "node:assert/strict";
import { trouverTarif } from "../netlify/lib/cartes.js";
import TARIFS from "../netlify/lib/tarifs.json" with { type: "json" };

test("un vrai identifiant renvoie { nom, prix }", () => {
  const id = Object.keys(TARIFS)[0];
  const tarif = trouverTarif(id);
  assert.deepEqual(tarif, TARIFS[id]);
  assert.equal(typeof tarif.nom, "string");
  assert.equal(typeof tarif.prix, "number");
});

for (const id of ["constructor", "__proto__", "toString", "hasOwnProperty"]) {
  test(`« ${id} » (propriété héritée de JavaScript) renvoie null`, () => {
    assert.equal(trouverTarif(id), null);
  });
}

test("un identifiant inconnu ou vide renvoie null", () => {
  assert.equal(trouverTarif("inconnu"), null);
  assert.equal(trouverTarif(""), null);
  assert.equal(trouverTarif(undefined), null);
});
