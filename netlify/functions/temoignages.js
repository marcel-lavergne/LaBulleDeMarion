/* ═══════════════════════════════════════════════════════════════
   Fonction PUBLIQUE — /.netlify/functions/temoignages
   • GET  → liste des témoignages VALIDÉS (les seuls visibles)
   • POST → dépôt d'un témoignage par un visiteur (statut « en attente »,
            invisible tant que tu ne l'as pas validé dans /admin),
            puis notification par e-mail à CONTACT_EMAIL
   Variable Netlify nécessaire à la notification : EMAILJS_PRIVATE_KEY
═══════════════════════════════════════════════════════════════ */

import { CONTACT_EMAIL } from "../../src/config/email.js";
import { CONTROLE, compterEssai, envoyer, ouvrirCompteur } from "../lib/contact.js";
import { readAll, writeAll, json } from "../lib/data.js";

/* Au-delà de ce nombre de témoignages en attente de validation,
   on refuse les nouveaux dépôts (protection contre le remplissage). */
const EN_ATTENTE_MAX = 50;

/* Plus court que pour le contact : le visiteur attend la fin de cet envoi. */
const DELAI_NOTIFICATION_MS = 3000;

/* Prévient qu'un témoignage attend d'être validé. Ne lève jamais d'erreur :
   le témoignage est déjà enregistré, la notification est facultative.
   Les envois comptent dans la même limite que le formulaire de contact. */
async function notifier({ author, detail, text }, ip, ouvrirStore, maintenant) {
  try {
    if (!(await compterEssai(ouvrirStore(), ip, maintenant))) return;
  } catch {
    console.error("Témoignages — compteur d'envois indisponible");
    return;
  }

  // Journal : le code HTTP, rien d'autre.
  let code;
  try {
    code = await envoyer({
      prenom: author.replace(new RegExp(CONTROLE, "gu"), "") || "Témoignage",
      email: CONTACT_EMAIL,
      message: `NOUVEAU TÉMOIGNAGE EN ATTENTE (à valider dans /admin)\n\nAuteur : ${author}\nSoin : ${detail || "—"}\n\n${text}`,
    }, DELAI_NOTIFICATION_MS);
  } catch { code = "sans réponse"; }
  if (!(code >= 200 && code < 300)) console.error("Témoignages — EmailJS :", code);
}

/* Le dernier paramètre n'est passé que par les tests
   (faux stockages en mémoire, horloge choisie). */
export async function traiterTemoignages(
  req,
  context,
  { lire = readAll, ecrire = writeAll, ouvrirStore = ouvrirCompteur, maintenant = Date.now() } = {},
) {
  if (req.method === "GET") {
    const all = await lire();
    const visibles = all
      .filter((t) => t.approved)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(({ id, text, author, detail }) => ({ id, text, author, detail }));
    return json(visibles);
  }

  if (req.method === "POST") {
    let body = null;
    try { body = await req.json(); } catch { /* ignore */ }

    // Champ piège rempli : c'est un robot. On fait comme si tout allait bien,
    // sans rien enregistrer, pour ne pas lui apprendre qu'il est repéré.
    if ((body?.site_web ?? "").toString().trim() !== "") {
      return json({ ok: true }, 201);
    }

    const author = (body?.author || "").toString().trim();
    const text   = (body?.text   || "").toString().trim();
    const detail = (body?.detail || "").toString().trim();

    if (!author || !text) {
      return json({ error: "Le nom et le témoignage sont obligatoires." }, 400);
    }

    const all = await lire();

    // Plafond : on compte dans la liste déjà lue (pas de deuxième lecture).
    const enAttente = all.filter((t) => !t.approved).length;
    if (enAttente >= EN_ATTENTE_MAX) {
      return json({ error: "Trop de témoignages en attente, réessayez plus tard." }, 429);
    }

    const nouveau = {
      id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      author: author.slice(0, 120),
      detail: detail.slice(0, 160),
      text: text.slice(0, 2000),
      approved: false,            // ← en attente de validation
      createdAt: Date.now(),
    };
    all.push(nouveau);
    await ecrire(all);
    await notifier(nouveau, context?.ip || "inconnue", ouvrirStore, maintenant);

    return json({ ok: true }, 201);
  }

  return json({ error: "Méthode non autorisée." }, 405);
}

export default async (req, context) => traiterTemoignages(req, context);
