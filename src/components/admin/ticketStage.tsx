import { AlertTriangle, Armchair, CheckCircle2, Clock, RefreshCw } from "lucide-react";
import { seatsFor } from "@/components/wedding/eventData";
import type { RsvpResponse, SeatingAssignment, SeatingTable, TicketNotification } from "@/types/types";

/**
 * Étape du billet d'une réservation confirmée. Le billet n'est envoyé qu'une fois
 * tous les sièges attribués ; il est renvoyé à chaque changement de placement.
 */
export type TicketStage = "attente_attribution" | "attente_envoi" | "envoye" | "echec" | "a_actualiser";

export const STAGE_LABEL: Record<TicketStage, string> = {
  attente_attribution: "RSVP enregistré - En attente d'attribution",
  attente_envoi: "Sièges attribués - En attente d'envoi",
  envoye: "Billet envoyé",
  echec: "Échec d'envoi",
  a_actualiser: "Placement modifié - Billet à actualiser",
};

/** Libellés courts, pour les listes étroites */
export const STAGE_SHORT: Record<TicketStage, string> = {
  attente_attribution: "En attente d'attribution",
  attente_envoi: "En attente d'envoi",
  envoye: "Billet envoyé",
  echec: "Échec d'envoi",
  a_actualiser: "Billet à actualiser",
};

export const STAGES = Object.keys(STAGE_LABEL) as TicketStage[];

export interface TicketInfo {
  stage: TicketStage;
  /** Placement actuel (table et sièges), même incomplet */
  table: string | null;
  seats: number[];
  /** Date de la dernière attribution de siège */
  assignedAt: string | null;
  /** Date du dernier billet envoyé avec succès */
  sentAt: string | null;
  /** Message du dernier échec, quand l'étape est « Échec d'envoi » */
  error: string | null;
}

const samePlacement = (n: TicketNotification, table: string, seats: number[]) =>
  n.placement?.table === table && n.placement.seats.length === seats.length && n.placement.seats.every((s, i) => s === seats[i]);

/** Étape du billet de chaque réservation confirmée, d'après le plan de salle et les e-mails de billet */
export function ticketInfos(
  rows: RsvpResponse[],
  tables: SeatingTable[],
  assignments: SeatingAssignment[],
  notifications: TicketNotification[],
): Map<string, TicketInfo> {
  const tableNames = new Map(tables.map((t) => [t.id, t.name]));
  const seatsByGuest = new Map<string, SeatingAssignment[]>();
  for (const a of assignments) {
    if (!tableNames.has(a.table_id)) continue;
    seatsByGuest.set(a.rsvp_id, [...(seatsByGuest.get(a.rsvp_id) ?? []), a]);
  }
  // Billets comportant un placement, du plus ancien au plus récent (les annulés ne comptent pas)
  const ticketsByGuest = new Map<string, TicketNotification[]>();
  for (const n of [...notifications].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    if (n.status === "annule" || !n.placement) continue;
    ticketsByGuest.set(n.rsvp_id, [...(ticketsByGuest.get(n.rsvp_id) ?? []), n]);
  }

  const result = new Map<string, TicketInfo>();
  for (const r of rows) {
    if (!r.attending || r.reservation_status !== "confirmee") continue;
    const mine = (seatsByGuest.get(r.id) ?? []).sort((a, b) => a.seat_number - b.seat_number);
    const seats = mine.map((a) => a.seat_number);
    const table = mine.length ? (tableNames.get(mine[0].table_id) ?? null) : null;
    const complete = mine.length === seatsFor(r.status) && mine.every((a) => a.table_id === mine[0].table_id);
    const tickets = ticketsByGuest.get(r.id) ?? [];
    const sent = tickets.filter((n) => n.status === "envoye");
    const latest = tickets[tickets.length - 1];

    let stage: TicketStage;
    if (!complete || !table) stage = "attente_attribution";
    else if (!latest) stage = "attente_envoi";
    else if (latest.status === "echec") stage = "echec";
    else if (latest.status === "envoye") stage = samePlacement(latest, table, seats) ? "envoye" : "a_actualiser";
    else stage = sent.length > 0 ? "a_actualiser" : "attente_envoi";

    result.set(r.id, {
      stage,
      table,
      seats,
      assignedAt: mine.reduce<string | null>((max, a) => (!max || a.created_at > max ? a.created_at : max), null),
      sentAt: sent.reduce<string | null>((max, n) => (n.sent_at && (!max || n.sent_at > max) ? n.sent_at : max), null),
      error: stage === "echec" ? (latest?.error ?? null) : null,
    });
  }
  return result;
}

const STAGE_STYLE: Record<TicketStage, { background: string; color: string }> = {
  attente_attribution: { background: "hsl(40 95% 90%)", color: "hsl(30 80% 28%)" },
  attente_envoi: { background: "hsl(var(--bleu-ciel))", color: "hsl(var(--bleu-1))" },
  envoye: { background: "hsl(150 55% 92%)", color: "hsl(150 60% 24%)" },
  echec: { background: "hsl(0 80% 95%)", color: "hsl(0 65% 40%)" },
  a_actualiser: { background: "hsl(270 60% 94%)", color: "hsl(270 45% 36%)" },
};

const STAGE_ICON = {
  attente_attribution: Armchair,
  attente_envoi: Clock,
  envoye: CheckCircle2,
  echec: AlertTriangle,
  a_actualiser: RefreshCw,
} as const;

/** Pastille de l'étape du billet ; `short` pour les listes étroites */
export function TicketStageBadge({ stage, short = false }: { stage: TicketStage; short?: boolean }) {
  const Icon = STAGE_ICON[stage];
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-left text-xs font-semibold leading-tight"
      style={STAGE_STYLE[stage]}
      data-stage={stage}
      title={STAGE_LABEL[stage]}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {short ? STAGE_SHORT[stage] : STAGE_LABEL[stage]}
    </span>
  );
}
