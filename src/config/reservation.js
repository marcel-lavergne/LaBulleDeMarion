/* ─────────────────────────────────────────────
   Message déjà écrit dans le formulaire de contact
   quand on arrive par « Réserver ce soin » ou « Réserver ce pack ».
───────────────────────────────────────────── */

/** Nom du soin ou du pack → message ; sans nom, message vide */
export function messageReservation(nom) {
  if (!nom) return "";
  return `Bonjour Marion, je souhaite réserver : ${nom}.\nMes disponibilités : `;
}
