/* ═══════════════════════════════════════════════════════════════
   Fonction PUBLIQUE — /.netlify/functions/contact
   Reçoit le formulaire de la page Contact (POST), vérifie tout,
   puis envoie le message à CONTACT_EMAIL via EmailJS.
   Le détail est dans netlify/lib/contact.js.
   Variable Netlify nécessaire : EMAILJS_PRIVATE_KEY
═══════════════════════════════════════════════════════════════ */

import { traiterContact } from "../lib/contact.js";

export default async (req, context) => traiterContact(req, context);
