/* ═══════════════════════════════════════════════════════════════
   Fonction PUBLIQUE — /.netlify/functions/temoignages
   • GET  → liste des témoignages VALIDÉS (les seuls visibles)
   • POST → dépôt d'un témoignage par un visiteur (statut « en attente »,
            invisible tant que tu ne l'as pas validé dans /admin)
═══════════════════════════════════════════════════════════════ */

import { readAll, writeAll, json } from "../lib/data.js";

/* Au-delà de ce nombre de témoignages en attente de validation,
   on refuse les nouveaux dépôts (protection contre le remplissage). */
const EN_ATTENTE_MAX = 50;

export default async (req) => {
  if (req.method === "GET") {
    const all = await readAll();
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

    const all = await readAll();

    // Plafond : on compte dans la liste déjà lue (pas de deuxième lecture).
    const enAttente = all.filter((t) => !t.approved).length;
    if (enAttente >= EN_ATTENTE_MAX) {
      return json({ error: "Trop de témoignages en attente, réessayez plus tard." }, 429);
    }

    all.push({
      id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      author: author.slice(0, 120),
      detail: detail.slice(0, 160),
      text: text.slice(0, 2000),
      approved: false,            // ← en attente de validation
      createdAt: Date.now(),
    });
    await writeAll(all);

    return json({ ok: true }, 201);
  }

  return json({ error: "Méthode non autorisée." }, 405);
};
