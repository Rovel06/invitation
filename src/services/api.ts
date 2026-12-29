import { supabase } from "@/db/supabase";
import type {
  GuestRsvp,
  RsvpFormData,
  RsvpHistoryEntry,
  RsvpNotification,
  RsvpResponse,
  SeatingAssignment,
  SeatingHistoryEntry,
  SeatingTable,
  TicketData,
  TicketNotification,
} from "@/types/types";

/* ------------------------------------------------------------------ */
/* Public : formulaire RSVP et billet                                  */
/* ------------------------------------------------------------------ */

export type SubmitResult =
  | { result: "created" | "updated" | "reactivated" | "unchanged"; token: string; attending: boolean }
  | { result: "exists" }
  | { result: "error"; error: string };

/**
 * Enregistre une réponse via la fonction serveur submit_rsvp (validation
 * côté base, e-mail unique). Avec `update = false`, une adresse déjà connue
 * renvoie { result: "exists" } sans rien modifier. Avec `update = true`, la
 * ligne existante est mise à jour ("updated"), réactivée si elle était annulée
 * ("reactivated"), ou laissée telle quelle si rien n'a changé ("unchanged").
 */
export async function submitRsvp(data: RsvpFormData, update = false): Promise<SubmitResult> {
  try {
    const { data: res, error } = await supabase.rpc("submit_rsvp", {
      p_status: data.status.trim(),
      p_guest_name: data.guest_name.trim(),
      p_email: data.email.trim().toLowerCase(),
      p_phone_number: data.phone_number.trim(),
      p_drink_preference: data.drink_preference.trim(),
      p_relationship: data.relationship.trim(),
      p_attending: data.attending,
      p_guest_count: data.guest_count,
      p_message: data.message?.trim() || null,
      p_update: update,
      // seconde boisson : transmise uniquement pour un couple
      ...(data.status.trim() === "M. & Mme" ? { p_drink_preference_2: data.drink_preference_2?.trim() ?? "" } : {}),
    });
    if (error) return { result: "error", error: error.message };
    return res as SubmitResult;
  } catch (err) {
    return { result: "error", error: err instanceof Error ? err.message : String(err) };
  }
}

/** Retrouve l'inscription liée à une adresse e-mail. `null` si l'adresse est inconnue. */
export async function findRsvp(email: string): Promise<GuestRsvp | null> {
  const { data, error } = await supabase.rpc("find_rsvp", { p_email: email.trim().toLowerCase() });
  if (error) throw new Error(error.message);
  return (data as GuestRsvp | null) ?? null;
}

export type CancelResult =
  | { result: "cancelled" | "already"; cancelled_at: string }
  | { result: "not_found" }
  | { result: "error"; error: string };

/** Annulation logique d'une réservation par l'invité (rien n'est supprimé). */
export async function cancelRsvp(email: string, token: string): Promise<CancelResult> {
  try {
    const { data, error } = await supabase.rpc("cancel_rsvp", { p_email: email.trim().toLowerCase(), p_token: token });
    if (error) return { result: "error", error: error.message };
    return data as CancelResult;
  } catch (err) {
    return { result: "error", error: err instanceof Error ? err.message : String(err) };
  }
}

/** Demande l'envoi du billet par e-mail (fonction serveur send-ticket). */
export async function requestTicketEmail(token: string): Promise<boolean> {
  try {
    const { error } = await supabase.functions.invoke("send-ticket", { body: { token } });
    return !error;
  } catch {
    return false;
  }
}

/** Lit un billet par son jeton secret. `null` si introuvable. */
export async function getTicket(token: string): Promise<TicketData | null> {
  const { data, error } = await supabase.rpc("get_ticket", { p_token: token });
  if (error) throw new Error(error.message);
  return (data as TicketData | null) ?? null;
}

/* ------------------------------------------------------------------ */
/* Administration (protégée par RLS : réservée aux admin_users)        */
/* ------------------------------------------------------------------ */

export async function isAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_admin");
  if (error) return false;
  return data === true;
}

export async function listRsvps(): Promise<RsvpResponse[]> {
  const { data, error } = await supabase
    .from("rsvp_responses")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) throw new Error(error.message);
  return (data ?? []) as RsvpResponse[];
}

/** Historique d'une inscription, du plus récent au plus ancien. */
export async function listRsvpHistory(rsvpId: string): Promise<RsvpHistoryEntry[]> {
  const { data, error } = await supabase
    .from("rsvp_history")
    .select("*")
    .eq("rsvp_id", rsvpId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as RsvpHistoryEntry[];
}

/** E-mails envoyés ou à envoyer pour une inscription, du plus récent au plus ancien. */
export async function listRsvpNotifications(rsvpId: string): Promise<RsvpNotification[]> {
  const { data, error } = await supabase
    .from("rsvp_notifications")
    .select("id,rsvp_id,event,audience,recipient,subject,status,error,attempts,created_at,sent_at,placement:details->placement")
    .eq("rsvp_id", rsvpId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as RsvpNotification[];
}

export type RsvpPatch = Partial<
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
    | "message"
    | "admin_notes"
    | "reservation_status"
    | "cancelled_at"
    | "ticket_status"
  >
>;

export async function updateRsvp(id: string, patch: RsvpPatch): Promise<RsvpResponse> {
  const clean = { ...patch };
  if (clean.email) clean.email = clean.email.trim().toLowerCase();
  const { data, error } = await supabase.from("rsvp_responses").update(clean).eq("id", id).select("*").single();
  if (error) {
    if (/duplicate key|unique/i.test(error.message)) throw new Error("Cette adresse e-mail est déjà utilisée par une autre inscription.");
    if (/places disponibles insuffisant/i.test(error.message)) throw new Error(error.message);
    throw new Error(error.message);
  }
  return data as RsvpResponse;
}

export async function deleteRsvp(id: string): Promise<void> {
  const { error } = await supabase.from("rsvp_responses").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export type EmailSetupReport = {
  ok: boolean;
  provider: "brevo" | "gmail" | "resend" | null;
  sender: string | null;
  senderName: string | null;
  problems: string[];
};

/** Diagnostic de la configuration d'envoi (réservé à l'administration, n'envoie aucun e-mail). */
export async function checkEmailSetup(): Promise<EmailSetupReport> {
  const failed = (problem: string): EmailSetupReport => ({
    ok: false,
    provider: null,
    sender: null,
    senderName: null,
    problems: [problem],
  });
  try {
    const { data, error } = await supabase.functions.invoke("send-ticket", { body: { check: true } });
    if (error) {
      let detail = error.message;
      try {
        const ctx = (error as { context?: Response }).context;
        const payload = ctx ? await ctx.json() : null;
        if (payload?.error) detail = payload.error;
      } catch {
        /* réponse non JSON */
      }
      return failed(detail);
    }
    return data as EmailSetupReport;
  } catch (err) {
    return failed(err instanceof Error ? err.message : String(err));
  }
}

/** Renvoi du billet depuis l'administration (le JWT de l'admin est transmis automatiquement). */
export async function resendTicket(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke("send-ticket", { body: { id } });
    if (error) {
      let detail = error.message;
      try {
        const ctx = (error as { context?: Response }).context;
        const payload = ctx ? await ctx.json() : null;
        if (payload?.error) detail = payload.error;
      } catch {
        /* réponse non JSON */
      }
      return { ok: false, error: detail };
    }
    return { ok: data?.status === "envoye", error: data?.error };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/* ------------------------------------------------------------------ */
/* Plan de salle (administration)                                      */
/* Lecture protégée par RLS ; toute écriture passe par les fonctions   */
/* seating_* de la base, qui contrôlent les droits et l'unicité.       */
/* ------------------------------------------------------------------ */

/**
 * Envoi automatique du billet juste après l'attribution des sièges. N'envoie que ce
 * qui est en attente : un clic répété ou un appel simultané n'envoie rien de plus.
 * ticket : "envoye", "echec", ou null s'il n'y avait aucun billet à envoyer.
 */
export async function sendPlacementTicket(id: string): Promise<{ ticket: "envoye" | "echec" | null; error?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke("send-ticket", { body: { id, auto: true } });
    if (error) {
      let payload: { ticket?: "envoye" | "echec" | null; error?: string } | null = null;
      try {
        const ctx = (error as { context?: Response }).context;
        payload = ctx ? await ctx.json() : null;
      } catch {
        /* réponse non JSON */
      }
      // l'échec ne concerne le billet que si la fonction le dit (ou si elle est injoignable)
      if (payload && payload.ticket !== "echec") return { ticket: payload.ticket ?? null, error: payload.error };
      return { ticket: "echec", error: payload?.error ?? error.message };
    }
    return { ticket: data?.ticket ?? null, error: data?.error };
  } catch (err) {
    return { ticket: "echec", error: err instanceof Error ? err.message : String(err) };
  }
}

/** E-mails de billet adressés aux invités (administration) : sert à suivre l'étape de chaque billet */
export async function listTicketNotifications(): Promise<TicketNotification[]> {
  const { data, error } = await supabase
    .from("rsvp_notifications")
    .select("id,rsvp_id,event,status,error,created_at,sent_at,placement:details->placement")
    .eq("audience", "invite")
    .in("event", ["placement", "replacement", "renvoi"])
    .order("created_at", { ascending: true })
    .limit(5000);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as TicketNotification[];
}

export const SEATING_NOT_INSTALLED =
  "Le plan de salle n'est pas encore installé dans la base : exécutez le fichier supabase/migrations/00009_seating_plan.sql dans l'éditeur SQL de Supabase.";

function seatingError(error: { message: string; code?: string }): Error {
  const missing =
    error.code === "PGRST205" ||
    error.code === "PGRST202" ||
    error.code === "42P01" ||
    /could not find the (table|function)|does not exist|schema cache/i.test(error.message);
  return new Error(missing ? SEATING_NOT_INSTALLED : error.message);
}

export async function listSeatingTables(): Promise<SeatingTable[]> {
  const { data, error } = await supabase.from("seating_tables").select("*").order("created_at", { ascending: true });
  if (error) throw seatingError(error);
  return (data ?? []) as SeatingTable[];
}

export async function listSeatingAssignments(): Promise<SeatingAssignment[]> {
  const { data, error } = await supabase.from("seating_assignments").select("*").limit(1000);
  if (error) throw seatingError(error);
  return (data ?? []) as SeatingAssignment[];
}

export async function listSeatingHistory(limit = 80): Promise<SeatingHistoryEntry[]> {
  const { data, error } = await supabase
    .from("seating_history")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw seatingError(error);
  return (data ?? []) as SeatingHistoryEntry[];
}

/** Crée une table (id = null) ou modifie son nom et sa capacité. */
export async function saveSeatingTable(id: string | null, name: string, capacity: number): Promise<SeatingTable> {
  const { data, error } = await supabase.rpc("seating_save_table", { p_id: id, p_name: name, p_capacity: capacity });
  if (error) throw seatingError(error);
  return data as SeatingTable;
}

/** release = true : retire d'abord les invités placés à cette table, puis la supprime. */
export async function deleteSeatingTable(id: string, release: boolean): Promise<void> {
  const { error } = await supabase.rpc("seating_delete_table", { p_id: id, p_release: release });
  if (error) throw seatingError(error);
}

/** Attribue ou déplace un invité : un siège, ou deux à la même table pour « M. & Mme ». */
export async function assignSeats(rsvpId: string, tableId: string, seats: number[]): Promise<"assigned" | "moved" | "unchanged"> {
  const { data, error } = await supabase.rpc("seating_assign", { p_rsvp_id: rsvpId, p_table_id: tableId, p_seats: seats });
  if (error) throw seatingError(error);
  return (data as { result: "assigned" | "moved" | "unchanged" }).result;
}

export async function unassignSeats(rsvpId: string): Promise<void> {
  const { error } = await supabase.rpc("seating_unassign", { p_rsvp_id: rsvpId });
  if (error) throw seatingError(error);
}

/**
 * Prévient à chaque changement du plan de salle fait ailleurs (autre administrateur,
 * annulation d'un invité...). Renvoie la fonction de désabonnement.
 */
export function subscribeSeating(onChange: () => void): () => void {
  if (typeof supabase.channel !== "function") return () => undefined;
  const channel = supabase
    .channel("plan-de-salle")
    .on("postgres_changes", { event: "*", schema: "public", table: "seating_assignments" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "seating_tables" }, onChange)
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}
