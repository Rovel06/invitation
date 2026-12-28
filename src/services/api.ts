import { supabase } from "@/db/supabase";
import type { GuestRsvp, RsvpFormData, RsvpHistoryEntry, RsvpNotification, RsvpResponse, TicketData } from "@/types/types";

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
    .select("id,rsvp_id,event,audience,recipient,subject,status,error,attempts,created_at,sent_at")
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
