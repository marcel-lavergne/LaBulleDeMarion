/* ═══════════════════════════════════════════════════════════════
   Formulaire de contact — vérification, limite d'envois, e-mail

   traiterContact(req, context) renvoie toujours une Response :
   • 200 = message envoyé (ou champ piège rempli : rien n'est envoyé) ;
   • 400 = champ manquant ou refusé, 413 = corps trop gros ;
   • 429 = limite d'envois atteinte ;
   • 502 = EmailJS a refusé ou n'a pas répondu ;
   • 503 = compteur illisible : dans le doute, on n'envoie pas.

   Limite d'envois (une seule entrée « compteur » dans Netlify Blobs) :
   • partagée avec la notification de netlify/functions/temoignages.js ;
   • durées glissantes, pas des jours ou des mois du calendrier ;
   • un essai compte dès que le formulaire est valide, même si l'envoi
     échoue ensuite ;
   • les adresses IP de plus d'une heure sont effacées à chaque écriture.

   Limite connue (acceptée) : lecture puis écriture du compteur ne sont
   pas atomiques, une rafale peut dépasser légèrement les maximums.
═══════════════════════════════════════════════════════════════ */

import { getStore } from "@netlify/blobs";
import {
  CONTACT_EMAIL,
  EMAILJS_SERVICE_ID,
  EMAILJS_TEMPLATE_ID,
  EMAILJS_PUBLIC_KEY,
} from "../../src/config/email.js";
import { json } from "./data.js";

export const PRENOM_MAX = 80;
export const EMAIL_MAX = 254;
export const MESSAGE_MAX = 3000;
export const CORPS_MAX = 10 * 1024; // octets

export const PAR_HEURE_ET_IP = 5;
export const PAR_JOUR = 20;
export const PAR_MOIS = 100;

export const HEURE_MS = 60 * 60 * 1000;
export const JOUR_MS = 24 * HEURE_MS;
export const MOIS_MS = 31 * JOUR_MS;

const DELAI_EMAILJS_MS = 8000;

export const CONTROLE = /[\p{Cc}\u2028\u2029]/u;
const LIEN = /https?:\/\/|www\./i; // même règle que dans src/pages/Contact.jsx
/* Une seule adresse : aucun des caractères qui servent à en écrire
   plusieurs, ou à ajouter un nom autour (reply_to). */
const EMAIL_OK = /^[^\s@,;:<>()[\]\\"«»“”„]+@[^\s@,;:<>()[\]\\"«»“”„]+\.[^\s@,;:<>()[\]\\"«»“”„]+$/;

const ERREUR_ENVOI = `L'envoi a échoué. Réessayez ou écrivez directement à ${CONTACT_EMAIL}.`;
const ERREUR_LIMITE =
  `Trop de messages envoyés pour le moment. Appelez le 07 43 71 41 53 ou écrivez à ${CONTACT_EMAIL}.`;

/* ── Vérification ──────────────────────────────────────────────
   Renvoie { erreur } ou { prenom, email, message }. */
function verifier(f) {
  if ([f.prenom, f.email, f.message].some((v) => typeof v !== "string")) {
    return { erreur: "Le prénom, l'e-mail et le message sont obligatoires." };
  }
  // Avant trim(), qui retirerait les retours à la ligne en début et en fin.
  if (CONTROLE.test(f.prenom)) return { erreur: "Le prénom contient un caractère non autorisé." };
  if (CONTROLE.test(f.email)) return { erreur: "Votre e-mail n'est pas valide." };

  const prenom = f.prenom.trim();
  const email = f.email.trim();
  const message = f.message.trim();

  if (!prenom || !email || !message) {
    return { erreur: "Le prénom, l'e-mail et le message sont obligatoires." };
  }
  if (prenom.length > PRENOM_MAX) return { erreur: `Le prénom est trop long (${PRENOM_MAX} caractères au plus).` };
  if (email.length > EMAIL_MAX) return { erreur: `L'e-mail est trop long (${EMAIL_MAX} caractères au plus).` };
  if (message.length > MESSAGE_MAX) return { erreur: `Le message est trop long (${MESSAGE_MAX} caractères au plus).` };
  if (!EMAIL_OK.test(email)) return { erreur: "Votre e-mail n'est pas valide." };
  if (LIEN.test(prenom) || LIEN.test(message)) {
    return { erreur: "Merci de ne pas mettre de lien dans le prénom ni dans le message." };
  }
  return { prenom, email, message };
}

export const ouvrirCompteur = () => getStore({ name: "contact-envois", consistency: "strong" });

/* ── Limite d'envois ───────────────────────────────────────────
   Compte l'essai et renvoie true, ou renvoie false si un maximum est
   atteint. Lève une erreur si le compteur est illisible. */
export async function compterEssai(store, ip, maintenant) {
  const etat = (await store.get("compteur", { type: "json" })) ?? { ips: [], envois: [] };
  const lisible =
    Array.isArray(etat.ips) && etat.ips.every((e) => typeof e?.ip === "string" && Number.isFinite(e.date)) &&
    Array.isArray(etat.envois) && etat.envois.every(Number.isFinite);
  if (!lisible) throw new Error("compteur illisible");

  const ips = etat.ips.filter((e) => maintenant - e.date < HEURE_MS);
  const envois = etat.envois.filter((date) => maintenant - date < MOIS_MS);

  if (
    ips.filter((e) => e.ip === ip).length >= PAR_HEURE_ET_IP ||
    envois.filter((date) => maintenant - date < JOUR_MS).length >= PAR_JOUR ||
    envois.length >= PAR_MOIS
  ) return false;

  ips.push({ ip, date: maintenant });
  envois.push(maintenant);
  await store.setJSON("compteur", { ips, envois });
  return true;
}

/* ── Envoi via EmailJS (API REST) ──────────────────────────────
   Destinataire et modèle sont fixés ici ; le sujet est dans le modèle.
   Renvoie le code HTTP d'EmailJS. */
export async function envoyer({ prenom, email, message }, delaiMs = DELAI_EMAILJS_MS) {
  const reponse = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(delaiMs),
    body: JSON.stringify({
      service_id: EMAILJS_SERVICE_ID,
      template_id: EMAILJS_TEMPLATE_ID,
      user_id: EMAILJS_PUBLIC_KEY,
      accessToken: process.env.EMAILJS_PRIVATE_KEY,
      template_params: {
        to_email: CONTACT_EMAIL,
        from_name: prenom,
        from_email: email,
        reply_to: email,
        message,
      },
    }),
  });
  return reponse.status;
}

/* ouvrirStore et maintenant ne sont passés que par les tests
   (faux stockage en mémoire, horloge choisie). */
export async function traiterContact(
  req,
  context,
  ouvrirStore = ouvrirCompteur,
  maintenant = Date.now(),
) {
  if (req.method !== "POST") return json({ erreur: "Méthode non autorisée." }, 405);

  // 1. Taille du corps, avant de le lire en JSON.
  const tropGros = () => json({ erreur: "Le message est trop long." }, 413);
  if (Number(req.headers.get("content-length")) > CORPS_MAX) return tropGros();
  let f = null;
  try {
    const corps = await req.text();
    if (Buffer.byteLength(corps) > CORPS_MAX) return tropGros();
    f = JSON.parse(corps);
  } catch { /* corps illisible */ }
  if (f === null || typeof f !== "object") return json({ erreur: "Formulaire illisible." }, 400);

  // 2. Champ piège rempli : c'est un robot. On fait comme si tout allait
  //    bien, sans rien envoyer, pour ne pas lui apprendre qu'il est repéré.
  const piege = f.site_web ?? "";
  if (typeof piege !== "string") return json({ erreur: "Formulaire illisible." }, 400);
  if (piege !== "") return json({ ok: true });

  // 3. Les champs.
  const champs = verifier(f);
  if (champs.erreur) return json({ erreur: champs.erreur }, 400);

  // 4. La limite d'envois. Les journaux ne contiennent jamais l'adresse IP.
  try {
    if (!(await compterEssai(ouvrirStore(), context?.ip || "inconnue", maintenant))) {
      return json({ erreur: ERREUR_LIMITE }, 429);
    }
  } catch {
    console.error("Contact — compteur d'envois indisponible");
    return json({ erreur: ERREUR_ENVOI }, 503);
  }

  // 5. L'envoi. Journal : le code HTTP, rien d'autre.
  let code;
  try { code = await envoyer(champs); } catch { code = "sans réponse"; }
  if (code >= 200 && code < 300) return json({ ok: true });
  console.error("Contact — EmailJS :", code);
  return json({ erreur: ERREUR_ENVOI }, 502);
}
