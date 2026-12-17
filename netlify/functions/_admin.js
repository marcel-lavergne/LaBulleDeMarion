/* ═══════════════════════════════════════════════════════════════
   Accès ADMIN — un seul point d'entrée pour les fonctions admin
   (admin-temoignages, admin-cartes).

   verifierAdmin(req) renvoie :
   • null           → accès autorisé, la fonction continue ;
   • une Response   → accès refusé (401), à renvoyer telle quelle.
═══════════════════════════════════════════════════════════════ */

import { timingSafeEqual } from "node:crypto";

/* Compare deux textes sans fuite de temps (mots de passe, jetons).
   Un texte vide n'est jamais égal à rien : si ADMIN_PASSWORD n'est
   pas défini, personne n'entre. */
export function egalSecurise(a, b) {
  const x = Buffer.from(String(a ?? ""));
  const y = Buffer.from(String(b ?? ""));
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

function reponse(data, status) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export async function verifierAdmin(req) {
  if (egalSecurise(req.headers.get("x-admin-password"), process.env.ADMIN_PASSWORD)) return null;
  return reponse({ error: "Non autorisé.", erreur: "Non autorisé." }, 401);
}
