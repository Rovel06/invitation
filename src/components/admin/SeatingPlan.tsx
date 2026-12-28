import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast as baseToast } from "sonner";
import { Armchair, CheckCircle2, History, Loader2, Pencil, Plus, Search, Send, Trash2, UserMinus, Users, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { STAGE_LABEL, STAGES, TicketStageBadge, ticketInfos } from "@/components/admin/ticketStage";
import { CAPACITY, seatsFor } from "@/components/wedding/eventData";
import {
  assignSeats,
  deleteSeatingTable,
  listSeatingAssignments,
  listSeatingHistory,
  listSeatingTables,
  listTicketNotifications,
  resendTicket,
  saveSeatingTable,
  sendPlacementTicket,
  subscribeSeating,
  unassignSeats,
} from "@/services/api";
import type { RsvpResponse, SeatingAssignment, SeatingHistoryEntry, SeatingTable, TicketNotification } from "@/types/types";

const B1 = "hsl(var(--bleu-1))";
const B2 = "hsl(var(--bleu-2))";
const NIGHT = "hsl(var(--bleu-nuit))";
/** Couleur du siège sélectionné : l'or des alliances, bien distinct des bleus et du gris */
const GOLD = "#E9B93A";
const MAX_TABLE_SEATS = 24;

const NIGHT_BTN =
  "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50";
const GHOST_BTN =
  "inline-flex items-center justify-center gap-2 rounded-full border border-[hsl(var(--bleu-4))] bg-white px-4 py-2 text-sm font-semibold text-[hsl(var(--bleu-1))] transition hover:bg-[hsl(var(--bleu-ciel))] disabled:cursor-not-allowed disabled:opacity-50";

// Messages en haut de l'écran : en bas, ils masqueraient la barre d'attribution
const TOP = { position: "top-center" } as const;
const toast = {
  success: (message: string) => baseToast.success(message, TOP),
  error: (message: string) => baseToast.error(message, { ...TOP, duration: 7000 }),
  info: (message: string) => baseToast.info(message, TOP),
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

const fullName = (r: RsvpResponse) => `${r.status ? `${r.status} ` : ""}${r.guest_name}`;
const seatList = (seats: number[]) => (seats.length > 1 ? `sièges ${seats.join(" et ")}` : `siège ${seats[0]}`);

type Placement = { tableId: string; seats: number[] };
type GuestFilter = "sans" | "places" | "tous";

/* ------------------------------------------------------------------ */
/* Une table ronde et ses sièges                                       */
/* ------------------------------------------------------------------ */

function TableCard({
  table,
  occupants,
  guestsById,
  activeGuestId,
  selection,
  onPickSeat,
  onSelectGuest,
  onEdit,
  onDelete,
}: {
  table: SeatingTable;
  /** numéro de siège -> identifiant de l'invité */
  occupants: Map<number, string>;
  guestsById: Map<string, RsvpResponse>;
  activeGuestId: string | null;
  selection: number[];
  onPickSeat: (seat: number) => void;
  onSelectGuest: (id: string) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const used = occupants.size;
  const rate = Math.round((used / table.capacity) * 100);
  // Taille des sièges selon leur nombre : ils restent lisibles et ne se chevauchent pas
  const seatRem = table.capacity <= 12 ? 2.25 : table.capacity <= 18 ? 2 : 1.75;
  const boardRem = table.capacity <= 8 ? 11.5 : table.capacity <= 12 ? 13.5 : table.capacity <= 18 ? 15.5 : 18;
  const half = seatRem / 2;

  // Invités assis à cette table, dans l'ordre des sièges
  const seated = useMemo(() => {
    const byGuest = new Map<string, number[]>();
    for (const [seat, id] of [...occupants.entries()].sort((a, b) => a[0] - b[0])) {
      byGuest.set(id, [...(byGuest.get(id) ?? []), seat]);
    }
    return [...byGuest.entries()];
  }, [occupants]);

  return (
    <li className="paper-card flex flex-col p-4" data-testid={`table-${table.name}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="break-words font-display text-xl leading-tight" style={{ color: B1 }}>
            {table.name}
          </h3>
          <p className="text-xs" style={{ color: B2 }}>
            {used} / {table.capacity} sièges occupés · {rate} %
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button type="button" onClick={onEdit} aria-label={`Modifier ${table.name}`} title="Modifier la table" className="rounded-full p-2 transition hover:bg-[hsl(var(--bleu-ciel))]" style={{ color: B1 }}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={onDelete} aria-label={`Supprimer ${table.name}`} title="Supprimer la table" className="rounded-full p-2 text-red-700 transition hover:bg-red-50">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full"
        style={{ background: "hsl(var(--bleu-ciel))" }}
        role="progressbar"
        aria-label={`Occupation de ${table.name}`}
        aria-valuemin={0}
        aria-valuemax={table.capacity}
        aria-valuenow={used}
      >
        <div className="h-full rounded-full" style={{ width: `${rate}%`, background: NIGHT }} />
      </div>

      {/* Plan : les sièges sont répartis autour de la table, le siège 1 en haut */}
      <div className="relative mx-auto mt-4 aspect-square w-full" style={{ maxWidth: `${boardRem}rem` }}>
        <div
          className="absolute flex items-center justify-center rounded-full text-center"
          style={{
            inset: `${seatRem + 0.45}rem`,
            background: "radial-gradient(circle at 35% 30%, hsl(var(--bleu-brume)), hsl(var(--bleu-ciel)))",
            border: "1px solid hsl(var(--filet))",
          }}
          aria-hidden="true"
        >
          <span className="px-2 font-display text-sm italic leading-tight" style={{ color: B2 }}>
            {used} / {table.capacity}
          </span>
        </div>
        {Array.from({ length: table.capacity }, (_, i) => {
          const seat = i + 1;
          const angle = (i / table.capacity) * 2 * Math.PI - Math.PI / 2;
          const occupantId = occupants.get(seat);
          const occupant = occupantId ? guestsById.get(occupantId) : undefined;
          const mine = Boolean(occupantId) && occupantId === activeGuestId;
          const taken = Boolean(occupantId) && !mine;
          const picked = selection.includes(seat);
          const state = picked ? "selectionne" : taken ? "occupe" : mine ? "actuel" : "disponible";
          const label = picked
            ? `Siège ${seat}, sélectionné`
            : taken
              ? `Siège ${seat}, occupé par ${occupant ? fullName(occupant) : "un invité"}`
              : mine
                ? `Siège ${seat}, place actuelle de l'invité sélectionné`
                : `Siège ${seat}, disponible`;
          const style =
            state === "selectionne"
              ? { background: GOLD, color: "#3A2A00", borderColor: "#B98A12", boxShadow: `0 0 0 3px ${GOLD}55` }
              : state === "occupe"
                ? { background: "#D5D9E0", color: "#6B7280", borderColor: "#B8BEC9", cursor: "not-allowed" }
                : state === "actuel"
                  ? { background: NIGHT, color: "#fff", borderColor: NIGHT }
                  : { background: "#fff", color: B1, borderColor: "hsl(var(--bleu-4))" };
          return (
            <button
              key={seat}
              type="button"
              data-seat={seat}
              data-state={state}
              disabled={taken}
              aria-pressed={picked}
              aria-label={label}
              title={label}
              onClick={() => onPickSeat(seat)}
              className="absolute flex items-center justify-center rounded-full border text-xs font-semibold transition-transform enabled:hover:scale-110 enabled:active:scale-95"
              style={{
                width: `${seatRem}rem`,
                height: `${seatRem}rem`,
                left: `calc(50% + ${Math.cos(angle).toFixed(4)} * (50% - ${half}rem) - ${half}rem)`,
                top: `calc(50% + ${Math.sin(angle).toFixed(4)} * (50% - ${half}rem) - ${half}rem)`,
                ...style,
              }}
            >
              {seat}
            </button>
          );
        })}
      </div>

      {seated.length > 0 && (
        <ul className="mt-4 space-y-1 border-t pt-3 text-xs" style={{ borderColor: "hsl(var(--filet))", color: B1 }}>
          {seated.map(([id, seats]) => {
            const guest = guestsById.get(id);
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => onSelectGuest(id)}
                  className={`flex w-full items-baseline gap-2 rounded-lg px-2 py-1 text-left transition hover:bg-[hsl(var(--bleu-ciel))] ${id === activeGuestId ? "bg-[hsl(var(--bleu-ciel))] font-semibold" : ""}`}
                  title="Sélectionner cet invité pour le déplacer"
                >
                  <span className="shrink-0 tabular-nums" style={{ color: B2 }}>
                    {seats.join("-")}
                  </span>
                  <span className="min-w-0 break-words">{guest ? fullName(guest) : "Invité"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Création et modification d'une table                                */
/* ------------------------------------------------------------------ */

function TableDialog({
  table,
  remaining,
  minCapacity,
  suggestedName,
  onClose,
  onSaved,
}: {
  /** null : création */
  table: SeatingTable | null;
  /** sièges encore disponibles pour cette table (capacité de la salle moins les autres tables) */
  remaining: number;
  /** plus grand numéro de siège occupé : on ne peut pas descendre en dessous */
  minCapacity: number;
  suggestedName: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const max = Math.min(MAX_TABLE_SEATS, remaining);
  const [name, setName] = useState(table?.name ?? suggestedName);
  const [capacity, setCapacity] = useState(String(table?.capacity ?? Math.min(10, Math.max(max, 1))));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const seats = Number.parseInt(capacity, 10);
    if (!name.trim()) return setError("Donnez un nom ou un numéro à la table.");
    if (!Number.isInteger(seats) || seats < 1) return setError("Indiquez un nombre de sièges valide.");
    if (seats > MAX_TABLE_SEATS) return setError(`Une table compte au plus ${MAX_TABLE_SEATS} sièges.`);
    if (seats > remaining) return setError(`Il ne reste que ${remaining} siège(s) à répartir sur les ${CAPACITY} places de la salle.`);
    if (seats < minCapacity) return setError(`Le siège ${minCapacity} est occupé : déplacez d'abord cet invité pour réduire la table.`);
    setSaving(true);
    setError("");
    try {
      await saveSeatingTable(table?.id ?? null, name.trim(), seats);
      toast.success(table ? "Table modifiée." : "Table créée.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-w-md bg-white">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl" style={{ color: B1 }}>
            {table ? "Modifier la table" : "Nouvelle table"}
          </DialogTitle>
          <DialogDescription style={{ color: B2 }}>
            {remaining > 0
              ? `Jusqu'à ${max} sièges pour cette table (${remaining} encore disponibles sur les ${CAPACITY} places de la salle).`
              : `Les ${CAPACITY} places de la salle sont déjà réparties : réduisez une autre table pour en créer une nouvelle.`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div>
            <label htmlFor="seat-table-name" className="field-label">
              Nom ou numéro de la table
            </label>
            <input id="seat-table-name" className="field" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Table 1, Table VIP..." autoFocus />
          </div>
          <div>
            <label htmlFor="seat-table-capacity" className="field-label">
              Nombre de sièges
            </label>
            <input
              id="seat-table-capacity"
              className="field"
              type="number"
              inputMode="numeric"
              min={Math.max(1, minCapacity)}
              max={Math.max(max, 1)}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={onClose} disabled={saving} className={GHOST_BTN}>
              Annuler
            </button>
            <button type="submit" disabled={saving} className={NIGHT_BTN} style={{ background: NIGHT }}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {table ? "Enregistrer" : "Créer la table"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Module complet                                                      */
/* ------------------------------------------------------------------ */

export default function SeatingPlan({
  rows,
  onRefreshRsvps,
}: {
  /** Toutes les inscriptions (le module ne retient que les réservations confirmées) */
  rows: RsvpResponse[];
  /** Recharge les inscriptions, pour suivre les annulations et changements de statut */
  onRefreshRsvps: () => void;
}) {
  const [tables, setTables] = useState<SeatingTable[]>([]);
  const [assignments, setAssignments] = useState<SeatingAssignment[]>([]);
  const [history, setHistory] = useState<SeatingHistoryEntry[]>([]);
  const [tickets, setTickets] = useState<TicketNotification[]>([]);
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<GuestFilter>("sans");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [selection, setSelection] = useState<Placement | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<SeatingTable | "new" | null>(null);
  const [toDelete, setToDelete] = useState<SeatingTable | null>(null);
  const [deleting, setDeleting] = useState(false);
  const planRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      // le suivi des billets est secondaire : son échec ne doit pas bloquer le plan de salle
      const [t, a, h, n] = await Promise.all([listSeatingTables(), listSeatingAssignments(), listSeatingHistory(), listTicketNotifications().catch(() => null)]);
      if (n) setTickets(n);
      setTables(t);
      setAssignments(a);
      setHistory(h);
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Chargement du plan de salle impossible.");
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshRsvps = useRef(onRefreshRsvps);
  refreshRsvps.current = onRefreshRsvps;

  // Synchronisation : temps réel (changements faits ailleurs), relève toutes les 20 s
  // en secours, et au retour sur l'onglet.
  useEffect(() => {
    void load();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void load(true);
        refreshRsvps.current();
      }, 250);
    };
    const unsubscribe = subscribeSeating(sync);
    const interval = setInterval(sync, 20000);
    const onVisible = () => document.visibilityState === "visible" && sync();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  /* ----- Données dérivées ----- */

  const confirmed = useMemo(
    () => rows.filter((r) => r.attending && r.reservation_status === "confirmee").sort((a, b) => a.guest_name.localeCompare(b.guest_name, "fr")),
    [rows],
  );
  const guestsById = useMemo(() => new Map(confirmed.map((r) => [r.id, r])), [confirmed]);
  const tablesById = useMemo(() => new Map(tables.map((t) => [t.id, t])), [tables]);

  /** Sièges réellement occupés : ceux des réservations confirmées, sur des tables existantes */
  const live = useMemo(
    () => assignments.filter((a) => guestsById.has(a.rsvp_id) && tablesById.has(a.table_id)),
    [assignments, guestsById, tablesById],
  );

  const placements = useMemo(() => {
    const map = new Map<string, Placement>();
    for (const a of live) {
      const current = map.get(a.rsvp_id);
      if (current) current.seats.push(a.seat_number);
      else map.set(a.rsvp_id, { tableId: a.table_id, seats: [a.seat_number] });
    }
    for (const p of map.values()) p.seats.sort((x, y) => x - y);
    return map;
  }, [live]);

  const occupantsByTable = useMemo(() => {
    const map = new Map<string, Map<number, string>>();
    for (const a of live) {
      if (!map.has(a.table_id)) map.set(a.table_id, new Map());
      map.get(a.table_id)?.set(a.seat_number, a.rsvp_id);
    }
    return map;
  }, [live]);

  const guestState = useCallback(
    (r: RsvpResponse): "sans" | "incomplet" | "place" => {
      const have = placements.get(r.id)?.seats.length ?? 0;
      return have === 0 ? "sans" : have < seatsFor(r.status) ? "incomplet" : "place";
    },
    [placements],
  );

  const stats = useMemo(() => {
    const created = tables.reduce((sum, t) => sum + t.capacity, 0);
    const assigned = live.length;
    return {
      created,
      assigned,
      free: Math.max(created - assigned, 0),
      unplaced: confirmed.filter((r) => guestState(r) !== "place").length,
      rate: created ? Math.round((assigned / created) * 100) : 0,
    };
  }, [tables, live, confirmed, guestState]);

  /** Étape du billet de chaque invité confirmé */
  const infos = useMemo(() => ticketInfos(confirmed, tables, assignments, tickets), [confirmed, tables, assignments, tickets]);
  const stageCounts = useMemo(() => {
    const counts = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<(typeof STAGES)[number], number>;
    for (const info of infos.values()) counts[info.stage]++;
    return counts;
  }, [infos]);

  const visibleGuests = useMemo(() => {
    const q = query.trim().toLowerCase();
    return confirmed.filter((r) => {
      if (q && !`${r.guest_name} ${r.status ?? ""} ${r.email ?? ""}`.toLowerCase().includes(q)) return false;
      const state = guestState(r);
      if (filter === "sans") return state !== "place";
      if (filter === "places") return state === "place";
      return true;
    });
  }, [confirmed, query, filter, guestState]);

  const active = activeId ? (guestsById.get(activeId) ?? null) : null;
  const need = active ? seatsFor(active.status) : 1;
  const activePlacement = active ? placements.get(active.id) : undefined;
  const activeInfo = active ? infos.get(active.id) : undefined;

  // L'invité sélectionné a disparu des réservations confirmées (annulation, absence) : on le désélectionne
  useEffect(() => {
    if (activeId && !guestsById.has(activeId)) {
      setActiveId(null);
      setSelection(null);
    }
  }, [activeId, guestsById]);

  // Un siège sélectionné vient d'être pris par quelqu'un d'autre : la sélection est abandonnée
  useEffect(() => {
    if (!selection) return;
    const occupants = occupantsByTable.get(selection.tableId);
    const table = tablesById.get(selection.tableId);
    const lost = !table || selection.seats.some((s) => s > table.capacity || (occupants?.has(s) && occupants.get(s) !== activeId));
    if (lost) {
      setSelection(null);
      toast.info("Le siège sélectionné vient d'être attribué : choisissez-en un autre.");
    }
  }, [selection, occupantsByTable, tablesById, activeId]);

  /* ----- Actions ----- */

  function selectGuest(id: string) {
    setSelection(null);
    setActiveId((current) => (current === id ? null : id));
  }

  function pickSeat(table: SeatingTable, seat: number) {
    if (!active) {
      toast.info("Sélectionnez d'abord un invité dans la liste, puis touchez un siège disponible.");
      return;
    }
    const occupants = occupantsByTable.get(table.id);
    const isFree = (s: number) => !occupants?.has(s) || occupants.get(s) === active.id;
    if (!isFree(seat)) return;

    const current = selection?.tableId === table.id ? selection.seats : [];
    let next: number[];
    if (current.includes(seat)) {
      next = current.filter((s) => s !== seat);
    } else if (need === 1) {
      next = [seat];
    } else if (current.length === 1) {
      next = [current[0], seat];
    } else {
      // Couple : on propose d'office le siège voisin (les sièges sont en cercle)
      const after = (seat % table.capacity) + 1;
      const before = ((seat - 2 + table.capacity) % table.capacity) + 1;
      const neighbour = [after, before].find((s) => s !== seat && isFree(s));
      next = neighbour ? [seat, neighbour] : [seat];
      if (!neighbour) {
        const others = Array.from({ length: table.capacity }, (_, i) => i + 1).some((s) => s !== seat && isFree(s));
        toast.info(
          others
            ? "Aucun siège voisin n'est libre : choisissez le second siège à cette table, ou une autre table."
            : "Cette table n'a plus deux sièges libres : choisissez une autre table pour ce couple.",
        );
      }
    }
    setSelection(next.length ? { tableId: table.id, seats: next.sort((a, b) => a - b) } : null);
  }

  async function confirmSelection() {
    if (!active || !selection || selection.seats.length !== need) return;
    const table = tablesById.get(selection.tableId);
    setBusy(true);
    try {
      const result = await assignSeats(active.id, selection.tableId, selection.seats);
      // Effet immédiat : les sièges passent en gris sans attendre le rechargement
      setAssignments((list) => [
        ...list.filter((a) => a.rsvp_id !== active.id),
        ...selection.seats.map((s) => ({ id: `local-${selection.tableId}-${s}`, table_id: selection.tableId, seat_number: s, rsvp_id: active.id, created_at: new Date().toISOString() })),
      ]);
      toast.success(
        result === "unchanged"
          ? `${fullName(active)} occupe déjà cette place.`
          : `${fullName(active)} : ${table?.name ?? "table"}, ${seatList(selection.seats)}.`,
      );
      setSelection(null);
      setActiveId(null);
      // Placement validé : le billet part aussitôt. En cas d'échec, l'attribution est conservée.
      const sent = await sendPlacementTicket(active.id);
      if (sent.ticket === "envoye") toast.success(`Billet envoyé à ${active.email ?? fullName(active)}.`);
      else if (sent.ticket === "echec") {
        toast.error(`Sièges attribués, mais le billet n'a pas pu être envoyé : ${sent.error ?? "erreur inconnue"}. L'attribution est conservée : sélectionnez l'invité pour relancer l'envoi.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Attribution impossible.");
      setSelection(null);
    } finally {
      setBusy(false);
      void load(true);
    }
  }

  async function removeActive() {
    if (!active) return;
    setBusy(true);
    try {
      await unassignSeats(active.id);
      setAssignments((list) => list.filter((a) => a.rsvp_id !== active.id));
      toast.success(`${fullName(active)} n'a plus de siège attribué.`);
      setSelection(null);
      setActiveId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Retrait impossible.");
    } finally {
      setBusy(false);
      void load(true);
    }
  }

  /** Envoi ou renvoi manuel du billet de l'invité sélectionné, sans toucher à ses sièges */
  async function sendActiveTicket() {
    if (!active) return;
    setSending(true);
    const res = await resendTicket(active.id);
    setSending(false);
    if (res.ok) toast.success(`Billet envoyé à ${active.email ?? fullName(active)}.`);
    else toast.error(`Échec de l'envoi du billet : ${res.error ?? "erreur inconnue"}`);
    void load(true);
    refreshRsvps.current();
  }

  const deleteGuests = toDelete ? new Set(occupantsByTable.get(toDelete.id)?.values() ?? []).size : 0;

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteSeatingTable(toDelete.id, deleteGuests > 0);
      toast.success(deleteGuests > 0 ? `${toDelete.name} supprimée : ${deleteGuests} invité(s) à replacer.` : `${toDelete.name} supprimée.`);
      if (selection?.tableId === toDelete.id) setSelection(null);
      setToDelete(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Suppression impossible.");
    } finally {
      setDeleting(false);
      void load(true);
    }
  }

  /* ----- Affichage ----- */

  if (loading) {
    return (
      <p className="mt-10 flex items-center justify-center gap-2 text-sm" style={{ color: B1 }}>
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Chargement du plan de salle...
      </p>
    );
  }
  if (loadError && tables.length === 0) {
    return (
      <div className="paper-card mt-5 p-6 text-center">
        <p role="alert" className="text-sm text-red-700">
          {loadError}
        </p>
        <button type="button" onClick={() => load()} className={`${GHOST_BTN} mt-4`}>
          Réessayer
        </button>
      </div>
    );
  }

  const cards = [
    { label: "Capacité totale", value: CAPACITY, hint: `${stats.created} sièges répartis en tables` },
    { label: "Places attribuées", value: stats.assigned },
    { label: "Places encore disponibles", value: stats.free, hint: "dans les tables créées" },
    { label: "Invités sans placement", value: stats.unplaced, alert: stats.unplaced > 0 },
    { label: "Tables créées", value: tables.length },
    { label: "Occupation des tables", value: `${stats.rate} %` },
  ];
  const remainingForNew = CAPACITY - stats.created;
  const editedTable = editing && editing !== "new" ? editing : null;
  const selectionTable = selection ? tablesById.get(selection.tableId) : undefined;
  const ready = Boolean(selection) && selection?.seats.length === need;

  return (
    <div className={active ? "pb-40 sm:pb-28" : ""}>
      {/* Indicateurs */}
      <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6" data-testid="seating-stats">
        {cards.map(({ label, value, hint, alert }) => (
          <li key={label} className="paper-card p-4">
            <p className="font-display text-3xl leading-none" style={{ color: alert ? "hsl(0 65% 40%)" : B1 }}>
              {value}
            </p>
            <p className="mt-1 text-xs" style={{ color: B1 }}>
              {label}
            </p>
            {hint && (
              <p className="text-xs" style={{ color: B2 }}>
                {hint}
              </p>
            )}
          </li>
        ))}
      </ul>

      {/* Suivi des billets : un billet part dès que les sièges d'un invité sont attribués */}
      <ul className="mt-3 flex flex-wrap items-center gap-2" aria-label="Suivi des billets" data-testid="ticket-stats">
        {STAGES.map((stage) => (
          <li key={stage} className="flex items-center gap-1.5">
            <TicketStageBadge stage={stage} />
            <span className="text-sm font-semibold" style={{ color: stage === "echec" && stageCounts[stage] > 0 ? "hsl(0 65% 40%)" : B1 }}>
              {stageCounts[stage]}
            </span>
          </li>
        ))}
      </ul>

      {/* Légende et création de table */}
      <div className="paper-card mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs" style={{ color: B1 }} aria-label="Légende des sièges">
          {[
            { label: "Disponible", style: { background: "#fff", borderColor: "hsl(var(--bleu-4))" } },
            { label: "Occupé", style: { background: "#D5D9E0", borderColor: "#B8BEC9" } },
            { label: "Sélectionné", style: { background: GOLD, borderColor: "#B98A12" } },
            { label: "Place actuelle de l'invité choisi", style: { background: NIGHT, borderColor: NIGHT } },
          ].map((item) => (
            <li key={item.label} className="flex items-center gap-1.5">
              <span className="inline-block h-4 w-4 rounded-full border" style={item.style} aria-hidden="true" />
              {item.label}
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => setEditing("new")} disabled={remainingForNew <= 0} className={NIGHT_BTN} style={{ background: NIGHT }} title={remainingForNew <= 0 ? `Les ${CAPACITY} places sont déjà réparties` : undefined}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Ajouter une table
        </button>
      </div>

      {loadError && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </p>
      )}

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        {/* Invités */}
        <section className="paper-card p-4 lg:sticky lg:top-4" aria-label="Invités à placer">
          <h2 className="flex items-center gap-2 font-display text-xl italic" style={{ color: B1 }}>
            <Users className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" style={{ color: B2 }} /> Invités confirmés
          </h2>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden="true" style={{ color: B2 }} />
            <input type="search" aria-label="Rechercher un invité à placer" placeholder="Nom, prénom ou e-mail" className="field pl-10" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-full p-1 text-xs font-semibold" style={{ background: "hsl(var(--bleu-ciel))" }} role="group" aria-label="Filtrer les invités">
            {(
              [
                ["sans", `Sans siège (${stats.unplaced})`],
                ["places", "Placés"],
                ["tous", "Tous"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
                className="rounded-full px-2 py-1.5 transition"
                style={filter === value ? { background: NIGHT, color: "#fff" } : { color: B1 }}
              >
                {label}
              </button>
            ))}
          </div>

          {visibleGuests.length === 0 ? (
            <p className="mt-4 text-sm" style={{ color: B2 }}>
              {confirmed.length === 0
                ? "Aucune réservation confirmée pour le moment."
                : filter === "sans" && !query.trim()
                  ? "Tous les invités confirmés ont un siège."
                  : "Aucun invité ne correspond."}
            </p>
          ) : (
            <ul className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1 lg:max-h-[calc(100vh-18rem)]" data-testid="seating-guests">
              {visibleGuests.map((r) => {
                const placement = placements.get(r.id);
                const state = guestState(r);
                const table = placement ? tablesById.get(placement.tableId) : undefined;
                const selected = r.id === activeId;
                const info = infos.get(r.id);
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        selectGuest(r.id);
                        // sur téléphone, le plan est sous la liste : on y amène l'écran
                        if (!selected && window.matchMedia("(max-width: 1023px)").matches) {
                          setTimeout(() => planRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
                        }
                      }}
                      className="w-full rounded-xl border px-3 py-2 text-left transition hover:border-[hsl(var(--bleu-2))]"
                      style={
                        selected
                          ? { background: "hsl(var(--bleu-ciel))", borderColor: B1, boxShadow: `0 0 0 1px ${B1} inset` }
                          : { background: "#fff", borderColor: "hsl(var(--filet))" }
                      }
                    >
                      <span className="block break-words text-sm font-semibold" style={{ color: B1 }}>
                        {fullName(r)}
                      </span>
                      <span className="block break-all text-xs" style={{ color: B2 }}>
                        {r.email ?? "-"}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="rounded-full px-2 py-0.5 font-semibold" style={{ background: "hsl(var(--bleu-ciel))", color: B1 }}>
                          {seatsFor(r.status) === 2 ? "2 sièges" : "1 siège"}
                        </span>
                        {state === "sans" ? (
                          <span className="rounded-full px-2 py-0.5 font-semibold" style={{ background: "hsl(40 95% 90%)", color: "hsl(30 80% 28%)" }}>
                            Sans siège
                          </span>
                        ) : state === "incomplet" ? (
                          <span className="rounded-full px-2 py-0.5 font-semibold" style={{ background: "hsl(0 80% 94%)", color: "hsl(0 65% 38%)" }}>
                            Second siège à attribuer ({table?.name}, siège {placement?.seats[0]})
                          </span>
                        ) : (
                          <span className="rounded-full px-2 py-0.5 font-semibold" style={{ background: "hsl(150 55% 92%)", color: "hsl(150 60% 24%)" }}>
                            {table?.name} · {placement ? seatList(placement.seats) : ""}
                          </span>
                        )}
                        {info && info.stage !== "attente_attribution" && <TicketStageBadge stage={info.stage} short />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Plan de salle */}
        <div ref={planRef} className="scroll-mt-4">
          {tables.length === 0 ? (
            <div className="paper-card p-8 text-center">
              <Armchair className="mx-auto h-8 w-8" strokeWidth={1.4} aria-hidden="true" style={{ color: B2 }} />
              <p className="mt-3 font-display text-xl italic" style={{ color: B1 }}>
                Aucune table pour le moment
              </p>
              <p className="mx-auto mt-1 max-w-sm text-sm" style={{ color: B2 }}>
                Créez vos tables et indiquez leur nombre de sièges, dans la limite des {CAPACITY} places de la salle.
              </p>
              <button type="button" onClick={() => setEditing("new")} className={`${NIGHT_BTN} mt-4`} style={{ background: NIGHT }}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Créer la première table
              </button>
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3" data-testid="seating-tables">
              {tables.map((table) => (
                <TableCard
                  key={table.id}
                  table={table}
                  occupants={occupantsByTable.get(table.id) ?? new Map()}
                  guestsById={guestsById}
                  activeGuestId={activeId}
                  selection={selection?.tableId === table.id ? selection.seats : []}
                  onPickSeat={(seat) => pickSeat(table, seat)}
                  onSelectGuest={selectGuest}
                  onEdit={() => setEditing(table)}
                  onDelete={() => setToDelete(table)}
                />
              ))}
            </ul>
          )}

          {/* Historique */}
          <details className="paper-card mt-4 p-4">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold" style={{ color: B1 }}>
              <History className="h-4 w-4" aria-hidden="true" /> Historique des placements ({history.length})
            </summary>
            {history.length === 0 ? (
              <p className="mt-3 text-xs" style={{ color: B2 }}>
                Aucun changement enregistré.
              </p>
            ) : (
              <ul className="mt-3 max-h-80 space-y-1.5 overflow-y-auto text-xs" style={{ color: B1 }}>
                {history.map((h) => {
                  const from = h.from_table ? `${h.from_table}, ${seatList(h.from_seats ?? [])}` : "";
                  const to = h.to_table ? `${h.to_table}, ${seatList(h.to_seats ?? [])}` : "";
                  const text =
                    h.action === "attribution"
                      ? `placé(e) : ${to}`
                      : h.action === "deplacement"
                        ? `déplacé(e) de ${from} vers ${to}`
                        : h.action === "retrait"
                          ? `retiré(e) de ${from}${h.reason ? ` (${h.reason.toLowerCase()})` : ""}`
                          : `${from} libéré(s) automatiquement${h.reason ? ` (${h.reason.toLowerCase()})` : ""}`;
                  return (
                    <li key={h.id} className="rounded-xl px-3 py-2" style={{ background: "hsl(var(--bleu-brume))" }}>
                      <span className="font-semibold">{h.guest_name}</span> {text}
                      <span className="block" style={{ color: B2 }}>
                        {fmtDate(h.created_at)} · {h.actor === "systeme" ? "automatique" : "administration"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </details>
        </div>
      </div>

      {/* Barre d'action : invité sélectionné */}
      {active && (
        <div className="fixed inset-x-0 bottom-0 z-40 px-3 pb-3" role="region" aria-label="Attribution en cours" data-testid="seating-bar">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl p-3 text-white shadow-[0_18px_40px_-12px_hsl(var(--bleu-nuit)_/_0.7)] sm:px-5" style={{ background: NIGHT }}>
            <div className="min-w-0 flex-1 basis-56">
              <p className="break-words text-sm font-semibold">
                {fullName(active)} · {need === 2 ? "2 sièges côte à côte" : "1 siège"}
              </p>
              <p className="text-xs" style={{ color: "hsl(var(--bleu-5))" }} aria-live="polite">
                {selection && selectionTable
                  ? ready
                    ? `${selectionTable.name}, ${seatList(selection.seats)} : confirmez pour attribuer.`
                    : `${selectionTable.name}, siège ${selection.seats[0]} : choisissez le second siège à la même table.`
                  : tables.length === 0
                    ? "Créez d'abord une table."
                    : activePlacement
                      ? `Actuellement : ${tablesById.get(activePlacement.tableId)?.name}, ${seatList(activePlacement.seats)}. Touchez un siège disponible pour ${activePlacement.seats.length < need ? "compléter" : "déplacer"}.`
                      : "Touchez un siège disponible sur le plan."}
              </p>
              {activeInfo && (
                <p className="mt-1 text-xs" style={{ color: "hsl(var(--bleu-5))" }} data-testid="seating-ticket">
                  <span className="font-semibold text-white">{STAGE_LABEL[activeInfo.stage]}</span>
                  {activeInfo.assignedAt ? ` · attribué le ${fmtDate(activeInfo.assignedAt)}` : ""}
                  {activeInfo.sentAt ? ` · billet envoyé le ${fmtDate(activeInfo.sentAt)}` : ""}
                  {activeInfo.error ? ` · ${activeInfo.error}` : ""}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={confirmSelection} disabled={!ready || busy} className="inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50" style={{ background: GOLD, color: "#3A2A00" }}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                {activePlacement ? "Déplacer ici" : "Attribuer"}
              </button>
              {activeInfo && activeInfo.stage !== "attente_attribution" && (
                <button type="button" onClick={sendActiveTicket} disabled={busy || sending} className="inline-flex items-center justify-center gap-2 rounded-full border border-white/40 px-4 py-2 text-sm font-semibold transition hover:bg-white/10 disabled:opacity-50">
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
                  {activeInfo.stage === "envoye" ? "Renvoyer le billet" : "Envoyer le billet"}
                </button>
              )}
              {activePlacement && (
                <button type="button" onClick={removeActive} disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-full border border-white/40 px-4 py-2 text-sm font-semibold transition hover:bg-white/10 disabled:opacity-50">
                  <UserMinus className="h-4 w-4" aria-hidden="true" /> Retirer du plan
                </button>
              )}
              <button type="button" onClick={() => selectGuest(active.id)} disabled={busy} aria-label="Fermer l'attribution en cours" className="inline-flex items-center justify-center rounded-full border border-white/40 p-2 transition hover:bg-white/10 disabled:opacity-50">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {editing && (
        <TableDialog
          key={editedTable?.id ?? "new"}
          table={editedTable}
          remaining={remainingForNew + (editedTable?.capacity ?? 0)}
          minCapacity={editedTable ? Math.max(0, ...(occupantsByTable.get(editedTable.id)?.keys() ?? [])) : 0}
          suggestedName={`Table ${tables.length + 1}`}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load(true);
          }}
        />
      )}

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && !deleting && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer {toDelete?.name} ?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteGuests > 0
                ? `${deleteGuests} invité(s) sont placés à cette table. Si vous confirmez, ils seront retirés du plan et apparaîtront dans « Sans siège » : vous devrez les replacer à une autre table.`
                : "Cette table ne contient aucun siège attribué. Elle sera supprimée du plan de salle."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void confirmDelete();
              }}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {deleting ? "Suppression..." : deleteGuests > 0 ? "Retirer les invités et supprimer" : "Supprimer la table"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
