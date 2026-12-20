/* ═══════════════════════════════════════════════════════════════
   Cartes cadeaux — outils partagés par les fonctions serveur
   (stockage, numéros, dates, envoi des mails)
═══════════════════════════════════════════════════════════════ */

import { getStore } from "@netlify/blobs";
import { randomBytes } from "node:crypto";

import { SITE_URL } from "../../src/config/routes.js";
import { VALIDITE_MOIS } from "../../src/config/cartesCadeaux.js";
import {
  CONTACT_EMAIL,
  EMAILJS_SERVICE_ID,
  EMAILJS_PUBLIC_KEY,
  EMAILJS_TEMPLATE_CARTE,
} from "../../src/config/email.js";
import TARIFS from "./tarifs.json" with { type: "json" };

/* ── Stockage ──────────────────────────────────────────────────
   Une entrée par carte : « carte/BDM-XXXXXX »
   + une entrée par paiement Stripe : « session/cs_... » → numéro
   (sert à ne jamais créer deux cartes pour le même paiement)
   + une entrée par carte pour ses mails : « mails/BDM-XXXXXX »
     → { <nom du mail>: date d'envoi } */
export function store() {
  return getStore({ name: "cartes-cadeaux", consistency: "strong" });
}

export async function lireCarte(numero) {
  return store().get(`carte/${numero}`, { type: "json" });
}

export async function ecrireCarte(carte) {
  await store().setJSON(`carte/${carte.numero}`, carte);
}

/* Écrit une entrée seulement si la clé est libre, puis la relit :
   c'est la valeur relue qui fait foi, pas la réponse à l'écriture.
   • relue = la nôtre                  → renvoyée
   • relue différente mais acceptable  → renvoyée (elle remplace la nôtre)
   • rien, ou valeur non acceptable    → erreur
   set() et non setJSON() : avec @netlify/blobs 10.x, seul set()
   transmet la condition onlyIfNew. */
export async function ecrireSiNouveau(cle, valeur, acceptable) {
  const s = store();
  await s.set(cle, JSON.stringify(valeur), { onlyIfNew: true });
  const relue = await s.get(cle, { type: "json" });
  if (!relue) throw new Error(`Écriture non confirmée : ${cle}`);
  if (!acceptable(relue)) throw new Error(`Entrée déjà prise : ${cle}`);
  return relue;
}

/* Mails déjà partis pour une carte : { <nom du mail>: date d'envoi } */
export async function lireMails(numero) {
  return (await store().get(`mails/${numero}`, { type: "json" })) || {};
}

/* Relit l'entrée juste avant d'écrire, pour garder ce qu'un autre
   envoi aurait noté entre-temps. */
export async function noterMail(numero, nom) {
  const mails = await lireMails(numero);
  await store().setJSON(`mails/${numero}`, { ...mails, [nom]: new Date().toISOString() });
}

export async function toutesLesCartes() {
  const s = store();
  const { blobs } = await s.list({ prefix: "carte/" });
  const cartes = await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" })));
  return cartes.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/* ── Tarifs ────────────────────────────────────────────────────
   tarifs.json est régénéré à chaque « npm run build » à partir de
   src/data/soins.js et packs.js : le prix vient TOUJOURS du serveur. */
export function trouverTarif(id) {
  // Object.hasOwn : « constructor » ou « __proto__ » ne doivent pas
  // renvoyer un objet hérité de JavaScript.
  return Object.hasOwn(TARIFS, id) ? TARIFS[id] : null; // { nom, prix } ou null
}

/* ── Numéros et jetons ────────────────────────────────────────── */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0/O ni 1/I (lisible au téléphone)

export function genererNumero() {
  const octets = randomBytes(6);
  let code = "";
  for (const o of octets) code += ALPHABET[o % ALPHABET.length];
  return `BDM-${code}`;
}

/* Jeton secret glissé dans le lien du PDF : sans lui, impossible
   de télécharger la carte d'un autre en devinant son numéro. */
export function genererJeton() {
  return randomBytes(16).toString("hex");
}

/* Comparaison à temps constant : définie dans admin.js,
   ré-exportée ici pour carte-cadeau-pdf. */
export { egalSecurise } from "./admin.js";

/* ── Dates ─────────────────────────────────────────────────────── */
export function dateFinValidite(depuis = new Date()) {
  const fin = new Date(depuis);
  fin.setMonth(fin.getMonth() + VALIDITE_MOIS);
  return fin;
}

export function dateFr(iso) {
  return new Date(iso).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
}

/* Ce qui est écrit sur la carte à la ligne « Soins : » */
export function libelleCarte(carte) {
  return carte.type === "montant" ? `Valeur de ${carte.montant} € (soin au choix)` : carte.offreNom;
}

/* ── Adresses utiles ──────────────────────────────────────────── */
/* URL fournie par Netlify (site en ligne, aperçu ou netlify dev) */
export function urlDuSite() {
  return process.env.URL || SITE_URL;
}

export function lienPdf(carte) {
  return `${urlDuSite()}/.netlify/functions/carte-cadeau-pdf?n=${carte.numero}&t=${carte.jeton}`;
}

/* ── Réponses ──────────────────────────────────────────────────── */
export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/* ── Envoi d'un mail via EmailJS (API REST) ───────────────────────
   Un seul modèle EmailJS sert à tous les mails des cartes :
   destinataire, sujet et contenu HTML sont fournis ici.
   Nécessite la clé privée EMAILJS_PRIVATE_KEY (variable Netlify). */
export async function envoyerMail({ to, subject, contenu, replyTo = CONTACT_EMAIL }) {
  const reponse = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      service_id: EMAILJS_SERVICE_ID,
      template_id: EMAILJS_TEMPLATE_CARTE,
      user_id: EMAILJS_PUBLIC_KEY,
      accessToken: process.env.EMAILJS_PRIVATE_KEY,
      template_params: { to_email: to, subject, contenu, reply_to: replyTo },
    }),
  });
  if (!reponse.ok) {
    throw new Error(`EmailJS ${reponse.status} : ${await reponse.text()}`);
  }
}

/* Échappe le texte saisi par les clients avant de le mettre dans un mail */
export function esc(texte) {
  return String(texte ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
