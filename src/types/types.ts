/** « annule » : billet remplacé avant son envoi (placement modifié ou retiré) */
export type EmailStatus = "en_attente" | "envoi_en_cours" | "envoye" | "echec" | "annule";
export type TicketStatus = "genere" | "invalide";
export type ReservationStatus = "confirmee" | "annulee";

export interface RsvpResponse {
  id: string;
  status: string | null;
  guest_name: string;
  email: string | null;
  phone_number: string | null;
  drink_preference: string | null;
  /** Boisson de la seconde personne d'un couple « M. & Mme » (null sinon) */
  drink_preference_2?: string | null;
  relationship: string | null;
  attending: boolean;
  guest_count: number;
  message: string | null;
  ticket_token: string;
  ticket_status: TicketStatus;
  ticket_generated_at: string;
  email_status: EmailStatus;
  email_error: string | null;
  email_attempts: number;
  email_last_attempt_at: string | null;
  email_sent_at: string | null;
  admin_notes: string | null;
  reservation_status: ReservationStatus;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface RsvpFormData {
  status: string;
  guest_name: string;
  email: string;
  phone_number: string;
  drink_preference: string;
  /** Seconde boisson, uniquement pour « M. & Mme » */
  drink_preference_2?: string;
  relationship: string;
  attending: boolean | null;
  guest_count: number;
  message?: string;
}

/** Inscription retrouvée par l'invité grâce à son adresse e-mail */
export interface GuestRsvp {
  status: string | null;
  guest_name: string;
  email: string;
  phone_number: string | null;
  drink_preference: string | null;
  /** Boisson de la seconde personne d'un couple « M. & Mme » (null sinon) */
  drink_preference_2?: string | null;
  relationship: string | null;
  attending: boolean;
  guest_count: number;
  message: string | null;
  reservation_status: ReservationStatus;
  cancelled_at: string | null;
  updated_at: string;
  /** Jeton du billet : sert aussi à confirmer une annulation */
  token: string;
  /** Les inscriptions sont-elles encore ouvertes ? */
  open: boolean;
}

/** Ligne de l'historique d'une inscription (état AVANT le changement) */
export interface RsvpHistoryEntry {
  id: string;
  rsvp_id: string;
  action: "modification" | "annulation" | "reactivation";
  actor: "invite" | "admin";
  previous: Partial<
    Pick<
      RsvpResponse,
      | "status"
      | "guest_name"
      | "email"
      | "phone_number"
      | "drink_preference"
      | "drink_preference_2"
      | "relationship"
      | "attending"
      | "guest_count"
      | "message"
      | "reservation_status"
    >
  >;
  created_at: string;
}

/** Notification par e-mail liée à une inscription (file d'envoi et historique) */
export interface RsvpNotification {
  id: string;
  rsvp_id: string;
  /** placement : billet envoyé après l'attribution des sièges ; replacement : billet actualisé après un changement */
  event: "inscription" | "modification" | "annulation" | "reactivation" | "renvoi" | "placement" | "replacement";
  audience: "invite" | "organisateur";
  recipient: string | null;
  subject: string | null;
  status: EmailStatus;
  error: string | null;
  attempts: number;
  created_at: string;
  sent_at: string | null;
  /** Table et sièges indiqués sur le billet (e-mails de billet uniquement) */
  placement?: TicketPlacement | null;
}

/** Table et siège(s) d'un invité */
export interface TicketPlacement {
  table: string;
  seats: number[];
}

/** E-mail de billet adressé à un invité, avec le placement qu'il indique */
export type TicketNotification = Pick<RsvpNotification, "id" | "rsvp_id" | "event" | "status" | "error" | "created_at" | "sent_at"> & {
  placement: TicketPlacement | null;
};

/** Données publiques d'un billet (lecture par jeton secret) */
export interface TicketData {
  status: string | null;
  guest_name: string;
  attending: boolean;
  guest_count: number;
  relationship: string | null;
  ticket_status: TicketStatus;
  reservation_status?: ReservationStatus;
  reference: string;
  updated_at: string;
  /** Table et sièges, une fois le placement complet ; sinon le billet est en préparation */
  placement?: TicketPlacement | null;
}

export interface CountdownTime {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export interface ProgramEvent {
  time: string;
  title: string;
  description: string;
  icon: string;
}

/* ------------------------------------------------------------------ */
/* Plan de salle                                                       */
/* ------------------------------------------------------------------ */

export interface SeatingTable {
  id: string;
  name: string;
  capacity: number;
  created_at: string;
  updated_at: string;
}

/** Un siège attribué : la paire (table, siège) est unique dans la base */
export interface SeatingAssignment {
  id: string;
  table_id: string;
  seat_number: number;
  rsvp_id: string;
  created_at: string;
}

export interface SeatingHistoryEntry {
  id: string;
  rsvp_id: string | null;
  guest_name: string;
  action: "attribution" | "deplacement" | "retrait" | "liberation";
  reason: string | null;
  from_table: string | null;
  from_seats: number[] | null;
  to_table: string | null;
  to_seats: number[] | null;
  actor: "admin" | "systeme";
  created_at: string;
}
