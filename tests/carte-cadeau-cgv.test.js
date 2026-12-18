/* Consentement de la carte cadeau : le lien « conditions d'utilisation »
   ne doit JAMAIS être dans le <label> de la case « J'ai lu et j'accepte »,
   sinon le toucher du lien coche la case.
   Rend la page avec react-dom/server via Vite (déjà en devDependency) :
   aucune dépendance ajoutée. Pas de DOM ici, donc on vérifie la structure ;
   le clic réel a été vérifié dans le navigateur.
   Lancer avec : node --test tests/ */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

const racine = fileURLToPath(new URL("..", import.meta.url));
let vite;
let html;

before(async () => {
  vite = await createServer({
    root: racine,
    configFile: false,
    logLevel: "silent",
    appType: "custom",
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: "automatic" },
  });
  const { default: CarteCadeau } = await vite.ssrLoadModule("/src/pages/CarteCadeau.jsx");
  html = renderToString(createElement(CarteCadeau));
});

after(async () => {
  await vite?.close();
});

test("le label de la case CGV ne contient aucun lien", () => {
  const labels = [...html.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/g)]
    .map((m) => m[1])
    .filter((contenu) => contenu.includes('type="checkbox"'));
  assert.equal(labels.length, 1, "une seule case à cocher attendue");
  assert.doesNotMatch(labels[0], /<a\b/);
  assert.match(labels[0], /J&#x27;ai lu et j&#x27;accepte les conditions d&#x27;utilisation de la carte cadeau\./);
});

test("le lien vers #conditions existe, hors du label", () => {
  const avantLien = html.split('href="#conditions"')[0];
  assert.ok(avantLien.length < html.length, "lien #conditions absent");
  const ouverts = (avantLien.match(/<label\b/g) || []).length;
  const fermes = (avantLien.match(/<\/label>/g) || []).length;
  assert.equal(ouverts, fermes, "le lien est à l'intérieur d'un <label>");
  assert.match(html, /id="conditions"/);
});
