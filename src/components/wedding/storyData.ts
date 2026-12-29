/**
 * Contenu de la page « Notre histoire ».
 *
 * À personnaliser :
 * - Remplacez les textes et les années (« 20XX ») par votre propre récit.
 * - Pour ajouter une photo, déposez le fichier dans public/images/histoire/
 *   puis indiquez son chemin, par exemple : photo: "/images/histoire/rencontre.jpg".
 *   Tant qu'aucune photo n'est indiquée, un emplacement élégant s'affiche à la place.
 */

export interface StoryChapter {
  /** Identifiant utilisé pour l'ancre de navigation */
  id: string;
  /** Repère temporel affiché en grand (année, saison...) */
  period: string;
  title: string;
  /** Petite phrase d'accroche en italique */
  tagline: string;
  text: string;
  photo?: string;
  /** Cadrage de la photo dans son cadre (object-position CSS), par exemple "50% 20%" pour garder les visages */
  photoPosition?: string;
  photoAlt: string;
}

export const COUPLE_PHOTOS: { name: string; role: string; photo?: string }[] = [
  { name: "Ariane Dora", role: "La mariée", photo: undefined },
  { name: "Ghislain", role: "Le marié", photo: undefined },
];

/**
 * Les deux photos du bandeau de fin (pied de page), de part et d'autre des prénoms.
 * Déposez les fichiers dans public/images/ puis indiquez leur chemin,
 * par exemple : photo: "/images/couple-1.jpg". Format portrait conseillé (4:5).
 */
export const FOOTER_PHOTOS: { photo?: string; alt: string }[] = [
  { photo: undefined, alt: "Ariane Dora et Ghislain, photo de couple" },
  { photo: undefined, alt: "Ariane Dora et Ghislain, seconde photo de couple" },
];

export const STORY_INTRO =
  "Avant les promesses et les fleurs, il y a eu des regards, des rires, des appels qui ne finissaient jamais. Voici, en quelques chapitres, le chemin qui nous mène jusqu'à vous.";

export const STORY_CHAPTERS: StoryChapter[] = [
  {
    id: "rencontre",
    period: "20XX",
    title: "La rencontre",
    tagline: "Le premier regard",
    text: "Tout a commencé par un hasard que nous appelons aujourd'hui le destin. Une rencontre simple, une conversation qui s'étire, et la certitude discrète que quelque chose venait de naître.",
    photo: "/images/histoire/rencontre.jpg",
    photoPosition: "55% 40%",
    photoAlt: "Ariane Dora et Ghislain joue contre joue, au début de leur histoire",
  },
  {
    id: "rendez-vous",
    period: "20XX",
    title: "Les premiers rendez-vous",
    tagline: "Apprendre à se connaître",
    text: "Des promenades, des repas qui durent, des fous rires partagés. Peu à peu, nos univers se sont rapprochés, nos familles se sont découvertes et nos projets ont commencé à se conjuguer au pluriel.",
    photo: "/images/histoire/premiers-rendez-vous.jpg",
    photoPosition: "50% 22%",
    photoAlt: "Ariane Dora et Ghislain souriants, lors de leurs premiers rendez-vous",
  },
  {
    id: "evidence",
    period: "20XX",
    title: "L'évidence",
    tagline: "Construire à deux",
    text: "Les épreuves comme les joies nous ont soudés. Entre Dschang et Yaoundé, nous avons appris que l'amour se construit chaque jour, avec patience, confiance et beaucoup de tendresse.",
    photoAlt: "Photo du couple ensemble",
  },
  {
    id: "demande",
    period: "20XX",
    title: "La demande",
    tagline: "Le plus beau des « oui »",
    text: "Un moment suspendu, une question posée avec le cœur, et une réponse qui a tout changé. Ce jour-là, nous avons décidé d'écrire la suite de notre histoire main dans la main.",
    photoAlt: "Photo de la demande en mariage",
  },
  {
    id: "mariage",
    period: "2027",
    title: "Le mariage",
    tagline: "26 juin & 3 juillet 2027",
    text: "La dot au village FOMOPEA, puis le civil et la soirée à Yaoundé : deux célébrations pour unir nos familles et partager notre bonheur avec vous. Le plus beau chapitre reste à écrire, et nous voulons l'écrire entourés de ceux que nous aimons.",
    photoAlt: "Photo des mariés",
  },
];

export const STORY_QUOTE = {
  text: "L'amour ne consiste pas à se regarder l'un l'autre, mais à regarder ensemble dans la même direction.",
  author: "Antoine de Saint-Exupéry",
};
