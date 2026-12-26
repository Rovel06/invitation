export type EmailStatus = "en_attente" | "envoi_en_cours" | "envoye" | "echec";
export type TicketStatus = "genere" | "invalide";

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

/** Données publiques d'un billet (lecture par jeton secret) */
export interface TicketData {
  status: string | null;
  guest_name: string;
  attending: boolean;
  guest_count: number;
  relationship: string | null;
  ticket_status: TicketStatus;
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
