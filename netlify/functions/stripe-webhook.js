/* ═══════════════════════════════════════════════════════════════
   Fonction APPELÉE PAR STRIPE — /.netlify/functions/stripe-webhook
   Stripe prévient ici quand un paiement est validé. On vérifie que
   le message vient bien de Stripe (signature), puis on :
     1. crée la carte (numéro, date de validité, jeton du PDF)
     2. l'enregistre dans la base (Netlify Blobs)
     3. envoie les mails (carte + copie pour Marion)
   Si une étape échoue, Stripe renvoie le même message plus tard :
   on reprend alors là où on s'était arrêté.
   Variables Netlify : STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET,
                       EMAILJS_PRIVATE_KEY
═══════════════════════════════════════════════════════════════ */

import Stripe from "stripe";
import {
  store, lireCarte, ecrireSiNouveau,
  genererNumero, genererJeton, dateFinValidite, json,
} from "../lib/cartes.js";
import { envoyerMailsCarte } from "../lib/mails.js";

export default async (req) => {
  if (req.method !== "POST") return json({ erreur: "Méthode non autorisée." }, 405);

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

  /* ── 1. Le message vient-il vraiment de Stripe ? ── */
  let event;
  try {
    const corps = await req.text(); // le texte BRUT est indispensable à la vérification
    event = await stripe.webhooks.constructEventAsync(
      corps,
      req.headers.get("stripe-signature"),
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error("Webhook refusé (signature invalide) :", err.message);
    return json({ erreur: "Signature invalide." }, 400);
  }

  /* On ne s'intéresse qu'aux paiements terminés et encaissés */
  const session = event.data.object;
  const payeMaintenant = event.type === "checkout.session.completed" && session.payment_status === "paid";
  const payePlusTard   = event.type === "checkout.session.async_payment_succeeded";
  if (!payeMaintenant && !payePlusTard) return json({ recu: true });

  try {
    /* event.created : l'heure du paiement, la même à chaque essai de Stripe */
    const carte = await carteDuPaiement(session, new Date(event.created * 1000));

    /* Carte remboursée entre-temps : plus aucun mail */
    if (carte.remboursee) return json({ recu: true, numero: carte.numero });

    /* ── 3. Les mails (seulement ceux qui ne sont pas encore partis) ── */
    await envoyerMailsCarte(carte);
    return json({ recu: true, numero: carte.numero });
  } catch (err) {
    /* Réponse 500 → Stripe réessaiera automatiquement plus tard.
       La carte déjà créée et les mails déjà notés seront retrouvés. */
    console.error("Webhook — traitement impossible :", err.message);
    return json({ erreur: "Traitement impossible, réessayer." }, 500);
  }
};

/* ── 2. Retrouve la carte de ce paiement, ou la crée ──────────────
   Stripe peut envoyer le même événement plusieurs fois : la clé
   « session/<id> » réserve un seul numéro par paiement, et la carte
   n'est écrite que si ce numéro est encore libre. */
async function carteDuPaiement(session, payeLe) {
  const cleSession = `session/${session.id}`;
  let reservation = await store().get(cleSession, { type: "json" });
  if (!reservation) {
    /* Numéro unique (on retire au sort tant qu'il est déjà pris) */
    let numero = genererNumero();
    while (await lireCarte(numero)) numero = genererNumero();
    /* Si un autre envoi de Stripe a réservé entre-temps, on prend SON numéro */
    reservation = await ecrireSiNouveau(cleSession, { numero }, (r) => Boolean(r.numero));
  }

  /* Une carte n'est reprise que si elle vient bien de ce paiement */
  const { numero } = reservation;
  const duPaiement = (c) => c.stripe?.sessionId === session.id;
  const carte = await lireCarte(numero);
  if (!carte) return ecrireSiNouveau(`carte/${numero}`, nouvelleCarte(session, numero, payeLe), duPaiement);
  if (!duPaiement(carte)) throw new Error(`La carte ${numero} vient d'un autre paiement.`);
  return carte;
}

function nouvelleCarte(session, numero, payeLe) {
  const m = session.metadata;
  const montant = Math.round(session.amount_total / 100);

  return {
    numero,
    jeton: genererJeton(),
    createdAt: payeLe.toISOString(),
    expireLe: dateFinValidite(payeLe).toISOString(),
    type: m.type,                       // "soin" | "montant"
    offre: m.offre || null,
    offreNom: m.offreNom,
    montant,                            // ce qui a été payé, en euros
    solde: m.type === "montant" ? montant : null, // reste à utiliser (montant libre)
    statut: "valide",                   // "valide" | "utilisee"
    utilisations: [],                   // historique : { date, montant, note }
    acheteur: {
      nom: m.acheteurNom,
      email: session.customer_details?.email || session.customer_email,
    },
    beneficiaire: { nom: m.beneficiaireNom, email: m.beneficiaireEmail || null },
    destinataire: m.destinataire,
    message: m.message || "",
    stripe: {
      sessionId: session.id,
      paymentIntent: session.payment_intent || null,
      test: !session.livemode,           // true = paiement de test
    },
  };
}
