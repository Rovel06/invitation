/**
 * Thème, code couleur, tissu et dress code de l'événement.
 *
 * Tout ce qui suit est à personnaliser. Rien n'est inventé pour les couleurs
 * et le tissu : tant qu'une valeur est vide, un emplacement « à définir » s'affiche.
 */

export const EVENT_THEME = {
  title: "Amour et Tradition",
  tagline:
    "Deux cœurs qui s'unissent, deux familles qui se rejoignent, et l'héritage de nos traditions pour célébrer l'amour.",
};

/**
 * Couleurs officielles de l'événement.
 * Renseignez `name` (ex. « Bleu roi ») et `hex` (ex. "#1F3A93").
 * Ajoutez ou retirez des lignes selon le nombre de couleurs retenues.
 */
export const EVENT_COLORS: { name?: string; hex?: string }[] = [
  // Palette officielle fournie par les mariés : cinq bleus, du plus profond au plus clair
  { name: undefined, hex: "#0644A7" },
  { name: undefined, hex: "#2375B1" },
  { name: undefined, hex: "#4197CA" },
  { name: undefined, hex: "#64AEDB" },
  { name: undefined, hex: "#A0CFED" },
];

/**
 * Tissu officiel.
 * Pour ajouter ou remplacer la photo : déposez le fichier dans public/images/
 * sous le nom « tissu-evenement.jpg » (ou changez le chemin ci-dessous).
 * Une photo nette, prise à la lumière du jour, met mieux en valeur motifs et couleurs.
 */
export const EVENT_FABRIC = {
  photo: "/images/tissu-evenement.jpg",
  title: "Le tissu de l'événement",
  note: "Voici le tissu officiel retenu pour notre mariage.",
  /** Facultatif : où et comment se le procurer (contact, date limite...). */
  details: undefined as string | undefined,
};

export type Outfit = "femme-traditionnelle" | "homme-traditionnel" | "femme-soiree" | "homme-soiree";

/** Recommandations vestimentaires, par célébration. Textes modifiables. */
export const DRESS_CODE: {
  event: string;
  when: string;
  title: string;
  description: string;
  looks: { outfit: Outfit; label: string; hint: string }[];
}[] = [
  {
    event: "La dot",
    when: "Samedi 26 juin · Dschang",
    title: "Tenue traditionnelle",
    description: "Place à la tradition : tenue traditionnelle, idéalement dans le tissu de l'événement.",
    looks: [
      { outfit: "femme-traditionnelle", label: "Elle", hint: "Robe ou ensemble traditionnel" },
      { outfit: "homme-traditionnel", label: "Lui", hint: "Ensemble ou tunique traditionnelle" },
    ],
  },
  {
    event: "Civil & soirée",
    when: "Samedi 3 juillet · Yaoundé",
    title: "Tenue de cérémonie",
    description: "Élégance et raffinement, en reprenant les couleurs de l'événement.",
    looks: [
      { outfit: "femme-soiree", label: "Elle", hint: "Robe de soirée ou tailleur chic" },
      { outfit: "homme-soiree", label: "Lui", hint: "Costume ou tenue habillée" },
    ],
  },
];

/** Petits rappels affichés sous le dress code. */
export const DRESS_TIPS = [
  { icon: "palette", text: "Les couleurs de l'événement sont à l'honneur" },
  { icon: "fabric", text: "Le tissu officiel, idéal pour la dot" },
  { icon: "sparkles", text: "Élégance et confort pour danser toute la soirée" },
] as const;
