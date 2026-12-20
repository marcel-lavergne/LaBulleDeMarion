/* ─────────────────────────────────────────────
   Data — Soins
   Source : Site_internet_la_bulle_de_marion.docx
   Les images sont importées puis associées à chaque soin.
   imageSize = [largeur, hauteur] du fichier en pixels : à mettre à jour
   si on change la photo.
───────────────────────────────────────────── */

import imgRebozo       from "../assets/soin-rebozo.webp";
import imgPrenatal     from "../assets/soin-massage-prenatal.jpg";
import imgPostnatal    from "../assets/soin-massage-postnatal.webp";
import imgBassin       from "../assets/soin-serrage-bassin.webp";
import imgBainEnv      from "../assets/soin-bain-enveloppe.jpg";
import imgBainThera    from "../assets/soin-bain-therapeutique.jpg";
import imgMassageBebe  from "../assets/soin-massage-bebe.jpg";
import imgAtelier      from "../assets/soin-atelier-bebe.jpg";
import imgVentre       from "../assets/soin-maux-ventre.jpg";
import imgEnfant from "../assets/soin-massage-enfant.jpg";
import imgHeadSpa from "../assets/soin-head-massage.webp";
import imgHeadSpaSkin from "../assets/soin-head-skin-to-skin-massage.webp";
import imgBulle from "../assets/soin-bulle-douceur.webp";

export const SOINS = [
  {
    id: "rebozo",
    icon: "flower",
    image: imgRebozo,
    imageSize: [912, 1182],
    name: "Rituel Rebozo",
    duration: "3h00",
    price: "220€",
    formules: [
      { id: "rebozo",          nom: "Seul",      price: "220€" },
      { id: "rebozo-4-mains",  nom: "À 4 mains", price: "340€" },
    ],
    encart: "Pour un lâcher-prise encore plus profond et un cocon enveloppant absolu, le rituel Rebozo vous est proposé en formule à 4 mains, bercées par la présence et l'énergie simultanée de deux praticiennes.",
    cible: "Femme",
    color: "terra",
    description:
      "Soin d'origine mexicaine traditionnellement proposé aux femmes après l'accouchement, mais pouvant convenir lors de périodes de transition, de fatigue physique et émotionnelle. Comprend un temps d'échange, un massage du corps entier, un moment de sudation avec méditation et le soin Rebozo.",
    apporte: [
      "Profonde détente physique et mentale",
      "Sensation de recentrage et de relâchement",
      "Un temps pour déposer les émotions",
      "Soulagement des tensions corporelles",
      "Accompagnement symbolique des changements de vie",
    ],
    contrindications:
      "Césarienne (attendre 6 semaines), fièvre, maladie cardiaque (pacemaker), grossesse avant 3 mois, varices et problème circulatoire grave.",
  },
  {
    id: "prenatal",
    icon: "drops",
    image: imgPrenatal,
    imageSize: [912, 1149],
    name: "Massage prénatal",
    duration: "2h",
    price: "120€",
    cible: "Femme enceinte",
    color: "rose",
    description:
      "Un temps d'échange suivi d'un massage d'1h30 pour relâcher les tensions, se reconnecter à son corps et à son bébé dans une ambiance apaisante et sécurisante.",
    apporte: [
      "Détente muculaire",
      "Soulage les tensions",
      "Stimulation de la circulation sanguine et lymphatique",
      "Etat de relaxation profonde",
      "Bien être et appaisement du bébé",
      "favorise le lien précoce entre la mère et son bébé",
    ],
    contrindications: "Premier trimestre de grossesse, infectieux (états fébriles, infections, inflammations, plaies.), grossesse (Saignements vaginaux, contractions prématurées, menace d’accouchement prématurés, ruptures des membranes, col de l’utérus ouvert, douleurs abdominales), certaines pathologies (prééclampsie, hypertension artérielle, placenta prævia, retard de croissance fœtal), thrombose, phlébite, trouble circulatoire",
  },
  {
    id: "bulle-douceur-prenatale",
    icon: "flower",
    image: imgBulle,
    imageSize: [1408, 768],
    name: "Une bulle de douceur prénatale",
    duration: "1h15",
    price: "100€",
    cible: "Femme enceinte · dès le 1er trimestre",
    color: "rose",
    description:
      "Parce que le corps et l'esprit d'une future maman traversent un tsunami de changements dès les premiers mois, La Bulle de Marion vous propose un soin sur-mesure, tout en douceur et en sécurité. Ici, pas de pressions ni de serrage : place à l'enveloppement, au bercement et à la reconnexion avec votre bébé.",
    deroule: [
      {
        titre: "Un temps d'accueil et de méditation guidée",
        texte: "Pour déposer les émotions, apaiser le mental, relâcher les petites tensions du quotidien et vous connecter en douceur à votre bulle intérieure.",
      },
      {
        titre: "Des bercements enveloppants au Rebozo",
        texte: "Réalisés tout en délicatesse (sans aucune compression du bassin ni du ventre), ces mouvements de balancier procurent un sentiment de sécurité profonde et imitent le bercement utérin.",
      },
      {
        titre: "L'enveloppement des extrémités (tête, épaules, genoux et pieds)",
        texte: "Un rituel de contenance réconfortant avec les tissus pour relâcher les articulations, procurer un ancrage chaleureux et offrir un apaisement total du système nerveux.",
      },
    ],
    apporte: [
      "Sécurité & douceur, dès le 1er trimestre",
      "Apaisement du stress",
      "Aide à mieux vivre les petits maux de début de grossesse",
      "Reconnexion à son corps et à son bébé",
    ],
    encart: "Soin réalisé sans huiles essentielles et sans chaleur excessive, dans le plus strict respect de la physiologie de la grossesse.",
    contrindications: null, // à compléter avec Marion
  },
  {
    id: "postnatal",
    icon: "feet",
    image: imgPostnatal,
    imageSize: [1408, 768],
    name: "Massage post-natal",
    duration: "1h30",
    price: "100€",
    cible: "Post-partum",
    color: "rouge",
    description:
      "Une heure de massage et d'échange pour aider la jeune maman à se reconnecter à elle-même, soulager les tensions corporelles et retrouver un moment de détente profonde.",
    apporte: [
      "Un moment pour soi",
      "Reconnexion à soi",
      "Détente physique et mentale",
      "Soulagement des tensions corporelles",
    ],
    contrindications: null,
  },
  {
    id: "bassin",
    icon: "clover",
    image: imgBassin,
    imageSize: [960, 1098],
    name: "Serrage du bassin",
    duration: "1h15",
    price: "70€",
    cible: "Post-partum",
    color: "terra",
    description:
      "Comprend un massage du dos et de la tête, puis le serrage du bassin avec le tissu Rebozo. Apporte une sensation de recentrage, de relâchement et un soutien enveloppant.",
    apporte: [
      "Profonde détente physique et mentale",
      "Sensation de recentrage",
      "Soulagement des tensions corporelles",
      "Soutien du bassin par le tissu Rebozo",
    ],
    contrindications:"Césarienne (attendre 6 semaines), fièvre, maladie cardiaque (pacemaker), grossesse avant 3 mois, varices et problème circulatoire grave.",
  },
  {
    id: "bain-enveloppe",
    encart: "Parce que ces premiers moments sont uniques et éphémères, La Bulle de Marion s'associe à un photographe professionnel pour vous proposer des séances photos exclusives pendant le bain enveloppé ou le thalasso bain bébé. Un merveilleux moyen de graver ces instants suspendus en images. N'hésitez pas à me contacter si vous êtes intéressés.",
    icon: "drops",
    image: imgBainEnv,
    imageSize: [896, 1344],
    name: "Bain enveloppé",
    duration: "1h30",
    price: "90€",
    cible: "Bébé",
    color: "rose",
    description:
      "Soin pouvant être accompagné par les parents. Apaise et relaxe bébé, améliore le sommeil et renforce le lien parent-enfant. Aide à la transition après la naissance.",
    apporte: [
      "Apaisement et relaxation",
      "Réduction du stress et de l'anxiété",
      "Améliore le sommeil",
      "Renforce le lien parent-enfant",
      "Aide à la transition après la naissance",
    ],
    contrindications:
      "Perte de poids ou mauvaise prise de poids, bébé malade. Avis médical impératif par la suite.",
  },
  {
    id: "bain-therapeutique",
    encart: "Parce que ces premiers moments sont uniques et éphémères, La Bulle de Marion s'associe à un photographe professionnel pour vous proposer des séances photos exclusives pendant le bain enveloppé ou le thalasso bain bébé. Un merveilleux moyen de graver ces instants suspendus en images. N'hésitez pas à me contacter si vous êtes intéressés.",
    icon: "flower",
    image: imgBainThera,
    imageSize: [896, 1344],
    name: "Thalasso bain bébé",
    certif: "Certifié par Sonia Krief",
    duration: "1h30",
    price: "100€",
    cible: "Bébé",
    color: "rouge",
    description:
      "Bain enveloppé effectué par Marion elle-même. Offre les mêmes bénéfices profonds dans un cadre apaisant et sécurisant.",
    apporte: [
      "Apaisement et relaxation",
      "Réduction du stress et de l'anxiété",
      "Améliore le sommeil",
      "Renforce le lien parent-enfant",
    ],
    contrindications:
      "Perte de poids ou mauvaise prise de poids, bébé malade. Avis médical impératif par la suite.",
  },
  {
    id: "massage-bebe-accompagnement",
    icon: "feet",
    image: imgMassageBebe,
    imageSize: [800, 800],
    name: "Accompagnement massage bébé",
    duration: "3 séances d'1h",
    price: "150€",
    cible: "Bébé",
    color: "terra",
    description:
      "Parcours de 3 séances pour apprendre le massage bébé. Renforce le lien d'attachement, apaise l'inconfort et développe la confiance parentale.",
    apporte: [
      "Renforcement du lien d'attachement",
      "Apaisement et détente",
      "Soulagement de certains inconforts",
      "Favorise le sommeil",
      "Développe la confiance parentale",
    ],
    contrindications: null,
  },
  {
    id: "atelier-decouverte",
    icon: "clover",
    image: imgAtelier,
    imageSize: [800, 1200],
    name: "Atelier découverte massage bébé",
    duration: "1h",
    price: "55€",
    cible: "Bébé",
    color: "rose",
    description:
      "Séance d'initiation au massage bébé pour les parents souhaitant découvrir cette pratique douce et bienveillante.",
    apporte: [
      "Renforcement du lien d'attachement",
      "Apaisement et détente",
      "Stimulation du développement corporel",
      "Développe la confiance parentale",
    ],
    contrindications: null,
  },
  {
    id: "maux-de-ventre",
    icon: "drops",
    image: imgVentre,
    imageSize: [1024, 1024],
    name: "Massage spécial maux de ventre",
    duration: "1h",
    price: "55€",
    cible: "Bébé",
    color: "rouge",
    description:
      "Massage ciblé du ventre pour soulager l'inconfort digestif, favoriser le sommeil et soutenir le système digestif de bébé.",
    apporte: [
      "Apaisement et détente",
      "Soulagement de l'inconfort digestif",
      "Favorise le sommeil",
      "Soutient le système digestif",
      "Offre un moment de plaisir partagé",
    ],
    contrindications: null,
  },
  {
  id: "massage-enfant",
  icon: "feet",
  image: imgEnfant,
  imageSize: [1240, 848],
  name: "Massage enfant",
  duration: "1h",
  price: "55€",
  cible: "6 à 14 ans",
  color: "terra",
  description:
    "Comprend un temps d'échange et de préparation, puis un massage de 45 minutes : tout le corps ou seulement certaines parties, selon le choix de l'enfant. La présence d'un adulte est obligatoire durant tout le soin.",
  apporte: [
    "Relaxation et apaisement",
    "Améliore le sommeil",
    "Réduit le stress",
    "Libère les tensions du quotidien",
  ],
  contrindications: null,
},
 {
  id: "head-spa",
  lieu: "Uniquement à la Symphonie des Mains (Massy)",
  icon: "head",
  image: imgHeadSpa,
  imageSize: [640, 569],
  name: "Head Spa",
  duration: "1h30",
  price: "110€",
  cible: "Femme",
  color: "terra",
  description:
    "Ce soin tire ses origines d'ancienne traditions japonaises. Le head spa mets en lumière le lien entre le corps et l'esprit, offrant une expérience sensorielle qui nourrit le corps, apaise l'esprit et réveille les sens. Il combine des techniques de massage et des soins capillaires pour offrir une expérience holistique et apaisante. Ce soin comporte un temps d'échange et une heure de soins.",
  apporte: [
    "Amélioration de l'état du cuir chevelu",
    "Réduction du stress, de l'anxieté et de la charge mentale",
    "Détente profonde",
    "Relâchement des tensions du cuir chevelu, de la nuque et des épaules",
    "Temps de reconnection à soi",
  ],
  contrindications: "Premier trimestre de grossesse, grossesse à risques, menace d'accouchement prématuré, contractions ou saignements, hypertension artérielle, pré éclampsie, malaises, présence de poux, maladies contagieuses (zona, herpes, psoriasis...), phlébite, traitement anticoagulant, chirurgie récente ou plaies ouvertes, épilepsie, migraines, cervicalgies importantes ou hernies cervicales, cancer en cours de traitement, botox ou greffe capillaire.",
},
 {
  id: "head-spa-skin",
  lieu: "Uniquement à la Symphonie des Mains (Massy)",
  icon: "head-skin",
  image: imgHeadSpaSkin,
  imageSize: [478, 640],
  name: "Head Spa peau à peau",
  duration: "1h30",
  price: "130€",
  cible: "Femme",
  color: "terra",
  description:
    "Le head spa va permettre à la maman de se reconnecter, de récupérer, et de se détendre. Il y a aussi des bienfaits pour le bébé comme la sécurité affective l'apaisement et l’éveil sensoriel doux. Ce duo favorise le renforcement du lien d’attachement et va harmoniser les énergies et les rythmes de la maman et de bébé. Ce soin se déroule avec un temps d’échange et une heure de soin.",
  apporte: [
    "Lien d’attachement",
    "Sécurité affective",
    "Temps de connexion entre soi et son bébé",
    "Amélioration de l’état du cuir chevelu",
    "Détente profonde / apaisement",
    "Relâchement des tensions du cuir chevelu, nuque,épaules"
  ],
  contrindications: "Hypertension artérielle, pré éclampsie, malaises, présence de poux, maladies contagieuses (zona, herpes, psoriasis...), phlébite, traitement anticoagulant, chirurgie récente ou plaies ouvertes, épilepsie, migraines, cervicalgies importantes ou hernies cervicales, cancer en cours de traitement, botox ou greffe capillaire.",
},
];
