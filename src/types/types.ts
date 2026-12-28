export type EmailStatus = "en_attente" | "envoi_en_cours" | "envoye" | "echec";
export type TicketStatus = "genere" | "invalide";
export type ReservationStatus = "confirmee" | "annulee";

export interface RsvpResponse {
  id: string;
  status: string | null;
  guest_name: string;
  email: string | null;
  phone_number: string | null;
  drink_preference: string | null;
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
  event: "inscription" | "modification" | "annulation" | "reactivation" | "renvoi";
  audience: "invite" | "organisateur";
  recipient: string | null;
  subject: string | null;
  status: EmailStatus;
  error: string | null;
  attempts: number;
  created_at: string;
  sent_at: string | null;
}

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
