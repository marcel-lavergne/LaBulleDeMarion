/* ─────────────────────────────────────────────
   Page — Contact
   Infos personnelles + formulaire (prénom, email, message)
   Envoi par la fonction du site (voir netlify/functions/contact.js)
───────────────────────────────────────────── */

import { useState, useRef } from "react";
import Button from "../components/ui/Button.jsx";
import styles from "./Contact.module.css";

const API = "/.netlify/functions/contact";

const INITIAL_FORM = { prenom: "", email: "", message: "" };

/* États possibles de l'envoi */
const STATUS = {
  IDLE:    "idle",
  SENDING: "sending",
  SENT:    "sent",
  ERROR:   "error",
  ERROR_LIEN: "error_lien",
};

export default function Contact() {
  const [form, setForm]     = useState(INITIAL_FORM);
  const [status, setStatus] = useState(STATUS.IDLE);
  const [erreurServeur, setErreurServeur] = useState(""); // raison du refus, donnée par le serveur
  const [piege, setPiege]   = useState("");        // champ caché anti-robot
  const ouvertLe            = useRef(Date.now());  // heure d'arrivée sur la page
  const envoiEnCours        = useRef(false);       // verrou immédiat contre le double clic

  const set = (key) => (e) => setForm(prev => ({ ...prev, [key]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (envoiEnCours.current) return;

    /* ── Anti-spam ──
       Un robot remplit le champ caché, ou envoie en moins de 3 secondes :
       on fait comme si c'était parti, mais rien n'est envoyé à Marion. */
    if (piege !== "" || Date.now() - ouvertLe.current < 3000) {
      setStatus(STATUS.SENT);
      setForm(INITIAL_FORM);
      return;
    }
    /* Les liens sont la marque des messages publicitaires */
    if (/https?:\/\/|www\./i.test(form.message)) {
      setStatus(STATUS.ERROR_LIEN);
      return;
    }

    envoiEnCours.current = true;
    setStatus(STATUS.SENDING);
    setErreurServeur("");

    try {
      const res = await fetch(API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...form, site_web: piege }),
      });
      if (!res.ok) {
        // Champ refusé ou limite atteinte : on affiche le message du serveur.
        const data = await res.json().catch(() => null);
        setErreurServeur(data?.erreur || "");
        setStatus(STATUS.ERROR);
        return;
      }

      setStatus(STATUS.SENT);
      setForm(INITIAL_FORM);
      setTimeout(() => setStatus(STATUS.IDLE), 5000);
    } catch (err) {
      console.error("Échec de l'envoi du message :", err);
      setStatus(STATUS.ERROR);
    } finally {
      envoiEnCours.current = false;
    }
  };

  const sending = status === STATUS.SENDING;

  return (
    <div>

      {/* ── En-tête ── */}
      <div className={styles.header}>
        <p className="reveal reveal--1 label-section" style={{ marginBottom: ".8rem" }}>
          Me contacter
        </p>
        <h1 className="reveal reveal--2 title-display" style={{ fontSize: "clamp(2.2rem,4vw,3.8rem)" }}>
          Prenons contact
        </h1>
        <p className="reveal reveal--3 body-light" style={{ marginTop: "1rem", maxWidth: 480 }}>
          N'hésitez pas à me contacter pour toute question sur les soins,
          les disponibilités ou pour en savoir plus sur mon approche.
        </p>
      </div>

      <div className={styles.layout}>

        {/* ── Infos personnelles ── */}
        <div className={styles.info}>

          <div className={styles.infoBlock}>
            <p className={styles.infoLabel}>Téléphone</p>
            <a href="tel:+33743714153" className={styles.infoValue}>
              07 43 71 41 53
            </a>
          </div>

          <div className={styles.infoBlock}>
            <p className={styles.infoLabel}>Email</p>
            <a href="mailto:contact@labulledemarion.fr" className={styles.infoValue}>
              contact@labulledemarion.fr
            </a>
          </div>

          <div className={styles.infoBlock}>
            <p className={styles.infoLabel}>Zone d'intervention</p>
            <p className={styles.infoValue}>À domicile — Essonne (91), Hauts-de-Seine (92), Val-de-Marne (94)</p>
            <p style={{ fontSize: ".82rem", marginTop: ".45rem", opacity: .8, fontWeight: 300, lineHeight: 1.6 }}>
              Dans un rayon de 15 km autour de Massy. Au-delà, un supplément
              kilométrique de 0,60 €/km s'applique pour un aller et un retour.
            </p>
            <p className={styles.infoValue} style={{ marginTop: ".5rem" }}>
              À La symphonie des mains - 8 rue Normandie Niemen 91300 Massy 
            </p>
          </div>

          <div className={styles.infoBlock}>
            <p className={styles.infoLabel}>Site</p>
            <p className={styles.infoValue}>labulledemarion.fr</p>
          </div>

          <div className={styles.infoNote}>
            <p>
              Je vous accueille à la symphonie des mains ou je me déplace directement à votre domicile pour vous offrir
              un moment de douceur dans votre environnement.
            </p>
          </div>

        </div>

        {/* ── Formulaire ── */}
        <div className={styles.formCol}>

          <h2 className="title-display" style={{ fontSize: "1.7rem", marginBottom: "2rem" }}>
            Une question ?
          </h2>

          {status === STATUS.SENT ? (
            <div className={styles.success}>
              <p style={{ fontFamily: "var(--font-display)", fontSize: "1.5rem" }}>
                Message envoyé ✓
              </p>
              <p style={{ fontSize: ".82rem", marginTop: ".5rem", opacity: .75, fontWeight: 300 }}>
                Je vous répondrai très bientôt.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>

              {/* Piège à robots : invisible pour les visiteurs, rempli par les robots */}
              <div className={styles.piege} aria-hidden="true">
                <label>
                  Ne pas remplir ce champ
                  <input tabIndex={-1} autoComplete="off" value={piege} onChange={(e) => setPiege(e.target.value)} />
                </label>
              </div>

              <div className="field" style={{ marginBottom: "1rem" }}>
                <label>Prénom *</label>
                <input
                  required
                  placeholder="Marie"
                  value={form.prenom}
                  onChange={set("prenom")}
                  disabled={sending}
                />
              </div>

              <div className="field" style={{ marginBottom: "1rem" }}>
                <label>Email *</label>
                <input
                  type="email"
                  required
                  placeholder="marie@exemple.fr"
                  value={form.email}
                  onChange={set("email")}
                  disabled={sending}
                />
              </div>

              <div className="field" style={{ marginBottom: "1.5rem" }}>
                <label>Votre message *</label>
                <textarea
                  required
                  placeholder="Posez-moi votre question…"
                  value={form.message}
                  onChange={set("message")}
                  disabled={sending}
                  style={{ minHeight: "140px" }}
                />
              </div>

              {status === STATUS.ERROR_LIEN && (
                <p className={styles.error}>
                  Merci de ne pas mettre de lien dans le message : décrivez simplement votre demande.
                </p>
              )}

              {status === STATUS.ERROR && (
                <p className={styles.error}>
                  {erreurServeur || "L'envoi a échoué. Réessayez ou écrivez directement à contact@labulledemarion.fr."}
                </p>
              )}

              <Button type="submit" variant="fill" fullWidth>
                {sending ? "Envoi en cours…" : "Envoyer"}
              </Button>

            </form>
          )}

        </div>
      </div>
    </div>
  );
}
