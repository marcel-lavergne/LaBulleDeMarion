/* ═══════════════════════════════════════════════════════════════
   Accès ADMIN — un seul point d'entrée pour les fonctions admin
   (admin-temoignages, admin-cartes).

   verifierAdmin(req, context) renvoie :
   • null           → accès autorisé, la fonction continue ;
   • une Response   → accès refusé, à renvoyer telle quelle :
       401 = mauvais mot de passe,
       429 = trop d'essais, adresse IP bloquée 15 minutes.

   Limite d'essais (par adresse IP, stockée dans Netlify Blobs) :
   • 10 mauvais mots de passe en 15 minutes → blocage 15 minutes ;
   • pendant le blocage, même le BON mot de passe est refusé
     (sinon l'attaquant saurait qu'il a trouvé) ;
   • un bon mot de passe efface le compteur : une session admin
     normale, qui renvoie le mot de passe à chaque requête, n'est
     jamais bloquée.

   Limites connues (acceptées) :
   • lecture puis écriture du compteur ne sont pas atomiques : des
     essais envoyés en rafale, en parallèle, peuvent en passer
     quelques-uns de plus que 10 ;
   • un attaquant qui change d'adresse IP contourne la limite.
═══════════════════════════════════════════════════════════════ */

import { getStore } from "@netlify/blobs";
import { timingSafeEqual } from "node:crypto";

export const ESSAIS_MAX = 10;
export const DUREE_MS = 15 * 60 * 1000; // fenêtre de comptage ET durée du blocage

/* Compare deux textes sans fuite de temps (mots de passe, jetons).
   Un texte vide n'est jamais égal à rien : si ADMIN_PASSWORD n'est
   pas défini, personne n'entre. */
export function egalSecurise(a, b) {
  const x = Buffer.from(String(a ?? ""));
  const y = Buffer.from(String(b ?? ""));
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

function reponse(data, status, entetes = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", ...entetes },
  });
}

function bloque(jusqua, maintenant) {
  const secondes = Math.max(1, Math.ceil((jusqua - maintenant) / 1000));
  const message = "Trop d'essais. Réessayez dans 15 minutes.";
  return reponse({ error: message, erreur: message }, 429, { "retry-after": String(secondes) });
}

/* store et maintenant ne sont passés que par les tests
   (faux stockage en mémoire, horloge choisie). */
export async function verifierAdmin(
  req,
  context,
  store = getStore({ name: "admin-essais", consistency: "strong" }),
  maintenant = Date.now(),
) {
  const cle = `ip/${context?.ip || "inconnue"}`;
  const etat = await store.get(cle, { type: "json" });

  // 1. Bloqué ? On refuse AVANT de regarder le mot de passe.
  if (etat?.bloqueJusqua > maintenant) return bloque(etat.bloqueJusqua, maintenant);

  // 2. Bon mot de passe : on oublie les échecs passés.
  if (egalSecurise(req.headers.get("x-admin-password"), process.env.ADMIN_PASSWORD)) {
    if (etat) await store.delete(cle);
    return null;
  }

  // 3. Mauvais mot de passe : un échec de plus, compté sur 15 minutes.
  const fenetreFinie = !etat || maintenant - etat.premierEchec >= DUREE_MS;
  const nouvel = fenetreFinie
    ? { echecs: 1, premierEchec: maintenant, bloqueJusqua: 0 }
    : { ...etat, echecs: etat.echecs + 1 };

  if (nouvel.echecs >= ESSAIS_MAX) {
    nouvel.bloqueJusqua = maintenant + DUREE_MS;
    await store.setJSON(cle, nouvel);
    return bloque(nouvel.bloqueJusqua, maintenant);
  }

  await store.setJSON(cle, nouvel);
  return reponse({ error: "Non autorisé.", erreur: "Non autorisé." }, 401);
}
