/* Tests du message déjà écrit par « Réserver ce soin / ce pack ».
   Lancer avec : node --test tests/ */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { messageReservation } from "../src/config/reservation.js";
import { PACKS } from "../src/data/packs.js";

const LIEN = /https?:\/\/|www\./i; // même règle que dans src/pages/Contact.jsx

/* soins.js importe des images, illisibles par node : on relève les noms dans le texte. */
const source = readFileSync(new URL("../src/data/soins.js", import.meta.url), "utf8");
const SOINS = [...source.matchAll(/^\s*name: "(.+)",$/gm)].map((m) => m[1]);

test("message sur deux lignes, avec le nom exact", () => {
  assert.equal(
    messageReservation("Massage prénatal"),
    "Bonjour Marion, je souhaite réserver : Massage prénatal.\nMes disponibilités : ",
  );
});

test("sans soin ni pack : message vide", () => {
  assert.equal(messageReservation(""), "");
  assert.equal(messageReservation(undefined), "");
});

test("message court et sans lien, pour chaque soin et chaque pack", () => {
  assert.equal(SOINS.length, [...source.matchAll(/^\s*imageSize:/gm)].length);

  for (const nom of [...SOINS, ...PACKS.map((p) => p.name)]) {
    const message = messageReservation(nom);
    assert.ok(message.length < 300, nom);
    assert.ok(!LIEN.test(message), nom);
  }
});
