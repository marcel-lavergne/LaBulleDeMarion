/* Faux réseau pour les tests des cartes cadeaux.
   Remplace fetch : Netlify Blobs est simulé en mémoire (avec la condition
   if-none-match) et EmailJS ne fait que noter les mails. Le vrai client
   @netlify/blobs est utilisé ; tout autre appel réseau est une erreur. */

import Stripe from "stripe";

const SECRET = "whsec_test";
const BLOBS = "https://blobs.test";

export function installerFauxReseau() {
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({
    edgeURL: BLOBS, uncachedEdgeURL: BLOBS, siteID: "site-test", token: "jeton-test",
  })).toString("base64");
  process.env.STRIPE_SECRET_KEY = "sk_test_faux";
  process.env.STRIPE_WEBHOOK_SECRET = SECRET;
  process.env.ADMIN_PASSWORD = "bon-mot-de-passe";
  process.env.EMAILJS_PRIVATE_KEY = "cle-test";

  const reseau = {
    donnees: new Map(),            // clé → texte JSON enregistré
    ecritures: [],                 // { cle, conditionnelle }
    mails: [],                     // sujets des mails partis
    refuserEcriture: () => false,  // (cle) → true : répond 403
    avantEcriture: () => {},       // (cle) → appelé juste avant l'écriture
    refuserMail: () => false,      // (params) → true : EmailJS répond 500
    lire: (cle) => JSON.parse(reseau.donnees.get(cle) ?? "null"),
    poser: (cle, valeur) => reseau.donnees.set(cle, JSON.stringify(valeur)),
    cles: (prefixe) => [...reseau.donnees.keys()].filter((c) => c.startsWith(prefixe)),
  };

  globalThis.fetch = async (url, options = {}) => {
    const u = new URL(url);

    if (u.origin === "https://api.emailjs.com") {
      const params = JSON.parse(options.body).template_params;
      if (reseau.refuserMail(params)) return new Response("panne", { status: 500 });
      reseau.mails.push(params.subject);
      return new Response("OK");
    }
    if (u.origin !== BLOBS) throw new Error(`Appel réseau inattendu : ${u.origin}`);

    const [, , magasin, ...reste] = decodeURIComponent(u.pathname).split("/");
    const brute = reste.join("/");
    const cle = magasin === "site:cartes-cadeaux" ? brute : `${magasin}/${brute}`;
    const methode = (options.method || "get").toLowerCase();

    if (methode === "get" && !brute) {
      const blobs = reseau.cles(u.searchParams.get("prefix") || "").map((key) => ({ key, etag: "x" }));
      return Response.json({ blobs, directories: [] });
    }
    if (methode === "get") {
      return reseau.donnees.has(cle) ? new Response(reseau.donnees.get(cle)) : new Response(null, { status: 404 });
    }
    if (methode === "put") {
      const conditionnelle = new Headers(options.headers).get("if-none-match") === "*";
      reseau.ecritures.push({ cle, conditionnelle });
      reseau.avantEcriture(cle);
      if (reseau.refuserEcriture(cle)) return new Response(null, { status: 403 });
      if (conditionnelle && reseau.donnees.has(cle)) return new Response(null, { status: 412 });
      reseau.donnees.set(cle, options.body);
      return new Response(null, { status: 200, headers: { etag: "x" } });
    }
    throw new Error(`Méthode inattendue : ${methode}`);
  };

  return reseau;
}

/* Un paiement validé, signé comme le ferait Stripe */
export const PAYE_LE = "2026-01-15T10:00:00.000Z";

export function messageStripe({ id = "cs_test_1", destinataire = "beneficiaire" } = {}) {
  const corps = JSON.stringify({
    id: "evt_1",
    object: "event",
    type: "checkout.session.completed",
    created: Date.parse(PAYE_LE) / 1000,
    data: {
      object: {
        id, object: "checkout.session", payment_status: "paid", payment_intent: "pi_1",
        amount_total: 8000, livemode: true, customer_details: { email: "alice@example.com" },
        metadata: {
          type: "montant", offre: "", offreNom: "Montant libre de 80 €", acheteurNom: "Alice",
          beneficiaireNom: "Zoé", beneficiaireEmail: "zoe@example.com", destinataire, message: "",
        },
      },
    },
  });
  const signature = new Stripe("sk_test_faux").webhooks.generateTestHeaderString({ payload: corps, secret: SECRET });
  return new Request("http://localhost/.netlify/functions/stripe-webhook", {
    method: "POST", headers: { "stripe-signature": signature }, body: corps,
  });
}

/* Une carte déjà enregistrée, telle que les versions précédentes l'écrivaient */
export function ancienneCarte(extra = {}) {
  return {
    numero: "BDM-ABCDEF", jeton: "a".repeat(32),
    createdAt: "2026-01-15T10:00:00.000Z", expireLe: "2026-07-15T10:00:00.000Z",
    type: "montant", offre: null, offreNom: "Montant libre de 80 €", montant: 80, solde: 50,
    statut: "valide", utilisations: [{ date: "2026-02-01T10:00:00.000Z", montant: 30, note: "" }],
    acheteur: { nom: "Alice", email: "alice@example.com" },
    beneficiaire: { nom: "Zoé", email: "zoe@example.com" },
    destinataire: "beneficiaire", message: "",
    stripe: { sessionId: "cs_test_1", paymentIntent: "pi_1", test: false },
    mails: { envoyes: true, date: "2026-01-15T10:00:05.000Z" },
    ...extra,
  };
}

/* Une requête de l'admin, avec le bon mot de passe */
export function requeteAdmin(method, corps) {
  return new Request("http://localhost/.netlify/functions/admin-cartes", {
    method,
    headers: { "x-admin-password": "bon-mot-de-passe" },
    body: corps && JSON.stringify(corps),
  });
}
