/**
 * Informations de l'événement utilisées par le billet et l'administration.
 * Une copie existe dans supabase/functions/send-ticket/index.ts (e-mail) :
 * pensez à la mettre à jour si vous modifiez ces informations.
 */
export const COUPLE = "Ariane Dora & Ghislain";
export const THEME = "Amour et Tradition";
export const DATES_LABEL = "26 juin & 3 juillet 2027 · Dschang & Yaoundé";

export const EVENTS = [
  { title: "Dot au village FOMOPEA", when: "Samedi 26 juin 2027 · 17h", where: "Village FOMOPEA, Dschang" },
  { title: "Cérémonie civile", when: "Samedi 3 juillet 2027 · 12h", where: "Mairie d'Efoulan, Yaoundé 6" },
  { title: "Vin d'honneur", when: "Samedi 3 juillet 2027 · 17h", where: "Platinium Lounge, Tamtam" },
  { title: "Soirée", when: "Samedi 3 juillet 2027 · 20h", where: "Salle de fête de Kamthe Hôtel" },
];

export const STATUSES = ["M.", "Mlle", "Mme", "M. & Mme"] as const;

export const RELATIONSHIPS = [
  "Famille du marié",
  "Famille de la mariée",
  "Collègue du marié",
  "Collègue de la mariée",
  "Ami (e) du marié",
  "Ami (e) de la mariée",
] as const;

/** Capacité totale de l'événement (copie dans la base : fonction rsvp_capacity) */
export const CAPACITY = 150;

/** Places occupées selon le statut : un couple compte pour deux (copie dans la base : rsvp_seats) */
export const seatsFor = (status: string | null | undefined) => (status === "M. & Mme" ? 2 : 1);
