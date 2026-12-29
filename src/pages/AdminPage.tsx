import { useCallback, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { toast } from "sonner";
import {
  AlertTriangle,
  Armchair,
  Ban,
  History,
  RotateCcw,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  LogOut,
  Mail,
  MailCheck,
  Pencil,
  RefreshCw,
  Search,
  Send,
  Trash2,
  UserCheck,
  Users,
  UserX,
} from "lucide-react";
import { supabase } from "@/db/supabase";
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
import SeatingPlan from "@/components/admin/SeatingPlan";
import { STAGE_LABEL, STAGES, type TicketInfo, type TicketStage, TicketStageBadge, ticketInfos } from "@/components/admin/ticketStage";
import { WeddingRings } from "@/components/wedding/Ornaments";
import { CAPACITY, COUPLE, RELATIONSHIPS, STATUSES, seatsFor, THEME } from "@/components/wedding/eventData";
import {
  checkEmailSetup,
  deleteRsvp,
  isAdmin,
  listRsvpHistory,
  listRsvpNotifications,
  listRsvps,
  listSeatingAssignments,
  listSeatingTables,
  listTicketNotifications,
  resendTicket,
  updateRsvp,
  type RsvpPatch,
} from "@/services/api";
import type { EmailStatus, RsvpHistoryEntry, RsvpNotification, RsvpResponse, SeatingAssignment, SeatingTable, TicketNotification } from "@/types/types";

const B1 = "hsl(var(--bleu-1))";
const B2 = "hsl(var(--bleu-2))";
const NIGHT = "hsl(var(--bleu-nuit))";
const NIGHT_BTN =
  "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50";
const GHOST_BTN =
  "inline-flex items-center justify-center gap-2 rounded-full border border-[hsl(var(--bleu-4))] bg-white px-4 py-2 text-sm font-semibold text-[hsl(var(--bleu-1))] transition hover:bg-[hsl(var(--bleu-ciel))] disabled:cursor-not-allowed disabled:opacity-50";

const EMAIL_LABEL: Record<EmailStatus, string> = {
  en_attente: "En attente",
  envoi_en_cours: "Envoi en cours",
  envoye: "Envoyé",
  echec: "Échec",
  annule: "Annulé (placement modifié)",
};

const fmtDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "-";

function EmailBadge({ status }: { status: EmailStatus }) {
  const style =
    status === "envoye"
      ? { background: "hsl(150 55% 92%)", color: "hsl(150 60% 24%)" }
      : status === "echec"
        ? { background: "hsl(0 80% 95%)", color: "hsl(0 65% 40%)" }
        : { background: "hsl(var(--bleu-ciel))", color: B1 };
  const Icon = status === "envoye" ? CheckCircle2 : status === "echec" ? AlertTriangle : Clock;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold" style={style}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {EMAIL_LABEL[status]}
    </span>
  );
}

/** Étape du billet d'une réservation, avec la table et les sièges quand ils sont attribués */
function TicketCell({ info }: { info?: TicketInfo }) {
  if (!info) return <span className="text-xs">Sans billet</span>;
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <TicketStageBadge stage={info.stage} />
      {info.table && info.seats.length > 0 && (
        <span className="text-[0.7rem]" style={{ color: B2 }}>
          {info.table} · {info.seats.length > 1 ? `sièges ${info.seats.join(" et ")}` : `siège ${info.seats[0]}`}
        </span>
      )}
    </span>
  );
}

/** État d'une inscription : réservation confirmée, absence déclarée ou réservation annulée */
type RowState = "confirmee" | "absent" | "annulee";
const rowState = (r: Pick<RsvpResponse, "attending" | "reservation_status">): RowState =>
  r.reservation_status === "annulee" ? "annulee" : r.attending ? "confirmee" : "absent";
const STATE_LABEL: Record<RowState, string> = { confirmee: "Confirmée", absent: "Absent", annulee: "Annulée" };

function PresenceBadge({ row }: { row: Pick<RsvpResponse, "attending" | "reservation_status"> }) {
  const state = rowState(row);
  const style =
    state === "confirmee"
      ? { background: NIGHT, color: "#fff" }
      : state === "annulee"
        ? { background: "hsl(0 80% 95%)", color: "hsl(0 65% 40%)" }
        : { background: "hsl(var(--bleu-ciel))", color: B1 };
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold" style={style}>
      {state === "annulee" && <Ban className="h-3.5 w-3.5" aria-hidden="true" />}
      {STATE_LABEL[state]}
    </span>
  );
}

const HISTORY_ACTION: Record<RsvpHistoryEntry["action"], string> = {
  modification: "Modification",
  annulation: "Annulation",
  reactivation: "Réactivation",
};
const HISTORY_FIELDS: [keyof RsvpHistoryEntry["previous"], string][] = [
  ["status", "Statut"],
  ["guest_name", "Nom"],
  ["email", "E-mail"],
  ["phone_number", "Téléphone"],
  ["attending", "Présence"],
  ["guest_count", "Places"],
  ["relationship", "Relation"],
  ["drink_preference", "Boisson"],
  ["drink_preference_2", "Boisson (personne 2)"],
  ["message", "Message"],
];

const NOTIF_EVENT: Record<RsvpNotification["event"], string> = {
  inscription: "Inscription",
  modification: "Modification",
  annulation: "Annulation",
  reactivation: "Réactivation",
  renvoi: "Renvoi du billet",
  placement: "Billet (sièges attribués)",
  replacement: "Billet actualisé (placement modifié)",
};

/** E-mails liés à une inscription : destinataire, statut, date et erreur éventuelle */
function NotificationsPanel({ rsvpId, refreshKey }: { rsvpId: string; refreshKey: string }) {
  const [items, setItems] = useState<RsvpNotification[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    listRsvpNotifications(rsvpId)
      .then((list) => alive && setItems(list))
      .catch((err) => alive && setError(err instanceof Error ? err.message : "Lecture impossible."));
    return () => {
      alive = false;
    };
  }, [rsvpId, refreshKey]);

  return (
    <section className="rounded-2xl p-4" style={{ border: "1px solid hsl(var(--filet))" }} aria-label="Notifications par e-mail">
      <h3 className="flex items-center gap-2 text-sm font-semibold" style={{ color: B1 }}>
        <Mail className="h-4 w-4" aria-hidden="true" /> Notifications par e-mail
      </h3>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-red-700">
          Notifications indisponibles : {error}
        </p>
      ) : items === null ? (
        <p className="mt-2 text-xs" style={{ color: B2 }}>
          Chargement…
        </p>
      ) : items.length === 0 ? (
        <p className="mt-2 text-xs" style={{ color: B2 }}>
          Aucune notification enregistrée pour cette inscription.
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {items.map((n) => (
            <li key={n.id} className="rounded-xl px-3 py-2 text-xs" style={{ background: "hsl(var(--bleu-brume))", color: B1 }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  {NOTIF_EVENT[n.event]} · {n.audience === "organisateur" ? "aux organisateurs" : "à l'invité"}
                </span>
                <EmailBadge status={n.status} />
              </div>
              <p className="mt-1 break-words" style={{ color: B2 }}>
                {n.sent_at ? `Envoyé le ${fmtDate(n.sent_at)}` : `Créé le ${fmtDate(n.created_at)}`}
                {n.recipient ? ` · ${n.recipient}` : ""}
                {n.attempts > 1 ? ` · ${n.attempts} tentatives` : ""}
              </p>
              {n.subject && <p className="mt-0.5 break-words">{n.subject}</p>}
              {n.placement && (
                <p className="mt-0.5 break-words">
                  {n.placement.table} · {n.placement.seats.length > 1 ? `sièges ${n.placement.seats.join(" et ")}` : `siège ${n.placement.seats[0]}`}
                </p>
              )}
              {n.status === "echec" && n.error && (
                <p role="alert" className="mt-1 break-words rounded-lg bg-red-50 px-2 py-1 text-red-700">
                  {n.error}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Jauge de remplissage : places confirmées, libérées et disponibles sur la capacité totale */
function CapacityPanel({ confirmed, freed, reservations }: { confirmed: number; freed: number; reservations: number }) {
  const available = Math.max(CAPACITY - confirmed, 0);
  const rate = Math.min(Math.round((confirmed / CAPACITY) * 100), 100);
  const tone = rate >= 100 ? "hsl(0 65% 45%)" : rate >= 85 ? "hsl(32 85% 45%)" : NIGHT;
  const figures = [
    { label: "Capacité totale", value: CAPACITY },
    { label: "Places confirmées", value: confirmed },
    { label: "Places disponibles", value: available },
    { label: "Places annulées ou libérées", value: freed },
    { label: "Réservations enregistrées", value: reservations },
  ];
  return (
    <section className="paper-card mt-6 p-5" aria-label="Capacité de l'événement" data-testid="capacity">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl italic" style={{ color: B1 }}>
          Capacité de l'événement
        </h2>
        <p className="text-sm font-semibold" style={{ color: tone }}>
          {confirmed} / {CAPACITY} places · {rate} %{rate >= 100 ? " · complet" : ""}
        </p>
      </div>
      <div
        className="mt-3 h-3 w-full overflow-hidden rounded-full"
        style={{ background: "hsl(var(--bleu-ciel))" }}
        role="progressbar"
        aria-label="Taux de remplissage"
        aria-valuemin={0}
        aria-valuemax={CAPACITY}
        aria-valuenow={Math.min(confirmed, CAPACITY)}
        aria-valuetext={`${confirmed} places confirmées sur ${CAPACITY}`}
      >
        <div className="h-full rounded-full" style={{ width: `${rate}%`, background: tone }} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {figures.map((f) => (
          <div key={f.label}>
            <dd className="font-display text-2xl leading-none" style={{ color: B1 }}>
              {f.value}
            </dd>
            <dt className="mt-1 text-xs" style={{ color: B2 }}>
              {f.label}
            </dt>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Historique d'une inscription : chaque ligne montre les informations d'avant le changement */
function HistoryPanel({ rsvpId, refreshKey }: { rsvpId: string; refreshKey: string }) {
  const [entries, setEntries] = useState<RsvpHistoryEntry[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    listRsvpHistory(rsvpId)
      .then((list) => alive && setEntries(list))
      .catch((err) => alive && setError(err instanceof Error ? err.message : "Lecture impossible."));
    return () => {
      alive = false;
    };
  }, [rsvpId, refreshKey]);

  const show = (key: keyof RsvpHistoryEntry["previous"], v: unknown) =>
    key === "attending" ? (v ? "Présent" : "Absent") : v === null || v === undefined || v === "" ? "-" : String(v);

  return (
    <section className="rounded-2xl p-4" style={{ border: "1px solid hsl(var(--filet))" }} aria-label="Historique de l'inscription">
      <h3 className="flex items-center gap-2 text-sm font-semibold" style={{ color: B1 }}>
        <History className="h-4 w-4" aria-hidden="true" /> Historique
      </h3>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-red-700">
          Historique indisponible : {error}
        </p>
      ) : entries === null ? (
        <p className="mt-2 text-xs" style={{ color: B2 }}>
          Chargement…
        </p>
      ) : entries.length === 0 ? (
        <p className="mt-2 text-xs" style={{ color: B2 }}>
          Aucune modification ni annulation depuis l'inscription.
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {entries.map((h) => (
            <li key={h.id} className="rounded-xl px-3 py-2 text-xs" style={{ background: "hsl(var(--bleu-brume))", color: B1 }}>
              <details>
                <summary className="cursor-pointer font-semibold">
                  {HISTORY_ACTION[h.action]} par {h.actor === "admin" ? "l'administration" : "l'invité"} · {fmtDate(h.created_at)}
                </summary>
                <p className="mt-2" style={{ color: B2 }}>
                  Informations avant ce changement :
                </p>
                <dl className="mt-1 grid grid-cols-[7rem_1fr] gap-x-2 gap-y-0.5">
                  {HISTORY_FIELDS.map(([key, label]) => (
                    <div key={key} className="contents">
                      <dt style={{ color: B2 }}>{label}</dt>
                      <dd className="break-words">{show(key, h.previous[key])}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Connexion                                                           */
/* ------------------------------------------------------------------ */

function Login({ denied, onSignOut }: { denied: boolean; onSignOut: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (err) throw err;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(
        /invalid login/i.test(msg)
          ? "Email ou mot de passe incorrect."
          : /not configured/i.test(msg)
            ? "Supabase n'est pas configuré (fichier .env manquant)."
            : msg,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10" style={{ background: NIGHT }}>
      <div className="paper-card w-full max-w-sm p-7 sm:p-9">
        <WeddingRings width={72} tone="light" className="mx-auto" />
        <p className="eyebrow mt-4 text-center text-[0.6rem]" style={{ color: B2 }}>
          {THEME}
        </p>
        <h1 className="mt-2 text-center font-display text-3xl italic" style={{ color: B1 }}>
          Administration
        </h1>
        {denied ? (
          <div className="mt-6 space-y-4 text-center">
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              Ce compte n'est pas autorisé à accéder à l'administration.
            </p>
            <button type="button" onClick={onSignOut} className={GHOST_BTN}>
              <LogOut className="h-4 w-4" aria-hidden="true" /> Changer de compte
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="adm-email" className="field-label">
                Email
              </label>
              <input
                id="adm-email"
                type="email"
                autoComplete="username"
                required
                className="field"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="adm-password" className="field-label">
                Mot de passe
              </label>
              <input
                id="adm-password"
                type="password"
                autoComplete="current-password"
                required
                className="field"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {error && (
              <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className={`${NIGHT_BTN} h-11 w-full`} style={{ background: NIGHT }}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Se connecter
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Détail / modification                                               */
/* ------------------------------------------------------------------ */

function Detail({
  row,
  onClose,
  onSaved,
  onResend,
  onDelete,
  resending,
  ticket,
}: {
  /** Étape du billet et placement (réservations confirmées uniquement) */
  ticket?: TicketInfo;
  row: RsvpResponse;
  onClose: () => void;
  onSaved: (r: RsvpResponse) => void;
  onResend: (r: RsvpResponse) => void;
  onDelete: (r: RsvpResponse) => void;
  resending: boolean;
}) {
  const [form, setForm] = useState<RsvpPatch>({});
  const [saving, setSaving] = useState(false);
  const value = { ...row, ...form };
  const dirty = Object.keys(form).length > 0;
  const cancelled = row.reservation_status === "annulee";
  const [toggling, setToggling] = useState(false);

  /** Annulation ou réactivation par l'administration (la ligne est conservée) */
  async function toggleReservation() {
    setToggling(true);
    try {
      const savedRow = await updateRsvp(
        row.id,
        cancelled
          ? { reservation_status: "confirmee", cancelled_at: null, ticket_status: "genere" }
          : { reservation_status: "annulee", cancelled_at: new Date().toISOString(), ticket_status: "invalide" },
      );
      toast.success(cancelled ? "Réservation réactivée." : "Réservation annulée (inscription conservée).");
      onSaved(savedRow);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la mise à jour.");
    } finally {
      setToggling(false);
    }
  }
  const set = <K extends keyof RsvpPatch>(key: K, v: RsvpPatch[K]) => setForm((f) => ({ ...f, [key]: v }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const name = (value.guest_name ?? "").trim();
    const email = (value.email ?? "").trim();
    if (name.length < 2) return toast.error("Le nom est obligatoire.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast.error("Adresse e-mail invalide.");
    setSaving(true);
    try {
      const saved = await updateRsvp(row.id, { ...form, guest_name: name, email });
      toast.success("Inscription mise à jour.");
      setForm({});
      onSaved(saved);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la mise à jour.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto bg-white">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl" style={{ color: B1 }}>
            {row.status} {row.guest_name}
          </DialogTitle>
          <DialogDescription style={{ color: B2 }}>
            Inscrit le {fmtDate(row.created_at)} · modifié le {fmtDate(row.updated_at)}
          </DialogDescription>
        </DialogHeader>

        {/* État de la réservation */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
          style={cancelled ? { background: "hsl(0 80% 97%)", border: "1px solid hsl(0 70% 88%)" } : { border: "1px solid hsl(var(--filet))" }}
        >
          <div className="flex flex-wrap items-center gap-2 text-sm" style={{ color: B1 }}>
            <span className="font-semibold">Réservation</span>
            <PresenceBadge row={row} />
            {cancelled && <span className="text-xs">annulée le {fmtDate(row.cancelled_at)}</span>}
          </div>
          <button type="button" onClick={toggleReservation} disabled={toggling || dirty} className={GHOST_BTN}>
            {toggling ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : cancelled ? (
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Ban className="h-4 w-4" aria-hidden="true" />
            )}
            {cancelled ? "Réactiver la réservation" : "Annuler la réservation"}
          </button>
        </div>

        {/* Billet et e-mail */}
        <div className="rounded-2xl p-4" style={{ background: "hsl(var(--bleu-brume))", border: "1px solid hsl(var(--filet))" }}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold" style={{ color: B1 }}>
              Billet
            </span>
            <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold" style={{ color: B1 }}>
              {cancelled ? "Invalidé (réservation annulée)" : row.attending ? `Généré le ${fmtDate(row.ticket_generated_at)}` : "Sans billet (absent)"}
            </span>
            <span className="text-sm font-semibold" style={{ color: B1 }}>
              · E-mail
            </span>
            {ticket ? <TicketStageBadge stage={ticket.stage} /> : <EmailBadge status={row.email_status} />}
          </div>
          {ticket && (
            <dl className="mt-3 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-3" style={{ color: B1 }} data-testid="detail-placement">
              <div>
                <dt className="font-semibold">Placement</dt>
                <dd>
                  {ticket.table && ticket.seats.length
                    ? `${ticket.table} · ${ticket.seats.length > 1 ? `sièges ${ticket.seats.join(" et ")}` : `siège ${ticket.seats[0]}`}${ticket.stage === "attente_attribution" ? " (incomplet)" : ""}`
                    : "Aucun siège attribué"}
                </dd>
              </div>
              <div>
                <dt className="font-semibold">Date d'attribution</dt>
                <dd>{fmtDate(ticket.assignedAt)}</dd>
              </div>
              <div>
                <dt className="font-semibold">Date d'envoi du billet</dt>
                <dd>{fmtDate(ticket.sentAt)}</dd>
              </div>
            </dl>
          )}
          <p className="mt-2 text-xs" style={{ color: B1 }}>
            {row.email_attempts} tentative{row.email_attempts > 1 ? "s" : ""}
            {row.email_sent_at ? ` · dernier envoi réussi le ${fmtDate(row.email_sent_at)}` : ""}
          </p>
          {row.email_status === "echec" && row.email_error && (
            <p role="alert" className="mt-2 break-words rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              {row.email_error}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => onResend(row)} disabled={resending || dirty || cancelled || !ticket || ticket.stage === "attente_attribution"} className={NIGHT_BTN} style={{ background: NIGHT }}>
              {resending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
              {ticket?.stage === "envoye" ? "Renvoyer le billet" : "Envoyer le billet"}
            </button>
            {row.attending && !cancelled && (
              <a href={`/billet/${row.ticket_token}`} target="_blank" rel="noreferrer" className={GHOST_BTN}>
                <ExternalLink className="h-4 w-4" aria-hidden="true" /> Voir le billet
              </a>
            )}
          </div>
          {ticket?.stage === "attente_attribution" && (
            <p className="mt-2 text-xs" style={{ color: B2 }}>
              Le billet part automatiquement dès que {seatsFor(row.status) === 2 ? "les deux sièges sont attribués" : "le siège est attribué"} dans le plan de salle.
            </p>
          )}
          {dirty && (
            <p className="mt-2 text-xs" style={{ color: B2 }}>
              Enregistrez vos modifications avant de renvoyer le billet.
            </p>
          )}
          {cancelled && (
            <p className="mt-2 text-xs" style={{ color: B2 }}>
              Aucun billet n'est envoyé tant que la réservation est annulée.
            </p>
          )}
        </div>

        <NotificationsPanel rsvpId={row.id} refreshKey={`${row.updated_at}|${row.email_status}|${row.email_attempts}`} />
        <HistoryPanel rsvpId={row.id} refreshKey={row.updated_at} />

        <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="d-status" className="field-label">
              Statut
            </label>
            <select id="d-status" className="field" value={value.status ?? ""} onChange={(e) => set("status", e.target.value)}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="d-name" className="field-label">
              Prénom et nom
            </label>
            <input id="d-name" className="field" value={value.guest_name} onChange={(e) => set("guest_name", e.target.value)} />
          </div>
          <div>
            <label htmlFor="d-email" className="field-label">
              Adresse e-mail (identifiant unique)
            </label>
            <input id="d-email" type="email" className="field" value={value.email ?? ""} onChange={(e) => set("email", e.target.value)} />
          </div>
          <div>
            <label htmlFor="d-phone" className="field-label">
              Téléphone
            </label>
            <input id="d-phone" className="field" value={value.phone_number ?? ""} onChange={(e) => set("phone_number", e.target.value)} />
          </div>
          <div>
            <label htmlFor="d-attending" className="field-label">
              Présence
            </label>
            <select
              id="d-attending"
              className="field"
              value={value.attending ? "yes" : "no"}
              onChange={(e) => set("attending", e.target.value === "yes")}
            >
              <option value="yes">Présent</option>
              <option value="no">Absent</option>
            </select>
          </div>
          <div>
            <label htmlFor="d-count" className="field-label">
              Places <span className="font-normal text-muted-foreground">(selon le statut)</span>
            </label>
            <input id="d-count" className="field" value={value.attending ? seatsFor(value.status) : 0} disabled readOnly />
          </div>
          <div>
            <label htmlFor="d-relationship" className="field-label">
              Relation avec le couple
            </label>
            <select id="d-relationship" className="field" value={value.relationship ?? ""} onChange={(e) => set("relationship", e.target.value)}>
              {RELATIONSHIPS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="d-drink" className="field-label">
              {seatsFor(value.status) === 2 ? "Boisson souhaitée - Personne 1" : "Boisson souhaitée"}
            </label>
            <input id="d-drink" className="field" maxLength={80} value={value.drink_preference ?? ""} onChange={(e) => set("drink_preference", e.target.value)} />
          </div>
          {/* Couple : chaque personne a sa boisson. Pour une personne seule, la base ne garde que la première. */}
          {seatsFor(value.status) === 2 && (
            <div>
              <label htmlFor="d-drink-2" className="field-label">
                Boisson souhaitée - Personne 2
              </label>
              <input id="d-drink-2" className="field" maxLength={80} placeholder="Non précisée" value={value.drink_preference_2 ?? ""} onChange={(e) => set("drink_preference_2", e.target.value)} />
            </div>
          )}
          <div className="sm:col-span-2">
            <label htmlFor="d-message" className="field-label">
              Message aux mariés
            </label>
            <textarea id="d-message" rows={3} className="field resize-none" value={value.message ?? ""} onChange={(e) => set("message", e.target.value || null)} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="d-notes" className="field-label">
              Notes internes <span className="font-normal text-muted-foreground">(jamais visibles par l'invité)</span>
            </label>
            <textarea id="d-notes" rows={2} className="field resize-none" value={value.admin_notes ?? ""} onChange={(e) => set("admin_notes", e.target.value || null)} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
            <button
              type="button"
              onClick={() => onDelete(row)}
              className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Supprimer l'inscription
            </button>
            <button type="submit" disabled={!dirty || saving} className={NIGHT_BTN} style={{ background: NIGHT }}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Pencil className="h-4 w-4" aria-hidden="true" />}
              Enregistrer les modifications
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Tableau de bord                                                     */
/* ------------------------------------------------------------------ */

function Dashboard({ onSignOut }: { onSignOut: () => void }) {
  const [rows, setRows] = useState<RsvpResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [presence, setPresence] = useState<"all" | RowState>("all");
  const [relation, setRelation] = useState("all");
  const [mail, setMail] = useState<"all" | TicketStage>("all");
  // Plan de salle et e-mails de billet : servent à afficher l'étape du billet de chaque invité
  const [seating, setSeating] = useState<{ tables: SeatingTable[]; assignments: SeatingAssignment[]; tickets: TicketNotification[] }>({ tables: [], assignments: [], tickets: [] });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<RsvpResponse | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [checkingMail, setCheckingMail] = useState(false);
  // Onglet affiché : les réservations (écran d'origine) ou le plan de salle
  const [view, setView] = useState<"rsvp" | "plan">("rsvp");

  async function checkMail() {
    setCheckingMail(true);
    const report = await checkEmailSetup();
    setCheckingMail(false);
    if (report.ok) {
      const provider = report.provider === "brevo" ? "Brevo" : report.provider === "gmail" ? "Gmail" : "Resend";
      toast.success(`Envoi des e-mails prêt (${provider}) : ${report.senderName} <${report.sender}>`, { duration: 8000 });
    } else {
      toast.error(`Envoi des e-mails non prêt : ${report.problems.join(" · ")}`, { duration: 12000 });
    }
  }

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError("");
    try {
      const [list, tables, assignments, tickets] = await Promise.all([
        listRsvps(),
        // le suivi des billets ne doit jamais empêcher l'affichage des réservations
        listSeatingTables().catch(() => [] as SeatingTable[]),
        listSeatingAssignments().catch(() => [] as SeatingAssignment[]),
        listTicketNotifications().catch(() => [] as TicketNotification[]),
      ]);
      setRows(list);
      setSeating({ tables, assignments, tickets });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Chargement impossible.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Lien direct depuis l'e-mail des organisateurs : /admin?fiche=<identifiant>
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("fiche");
    if (wanted && rows.some((r) => r.id === wanted)) {
      setSelectedId(wanted);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [rows]);

  const infos = useMemo(() => ticketInfos(rows, seating.tables, seating.assignments, seating.tickets), [rows, seating]);

  const stats = useMemo(() => {
    const stage = (s: TicketStage) => [...infos.values()].filter((i) => i.stage === s).length;
    // Une réservation annulée libère ses places : elle ne compte ni comme présente ni dans le total des personnes
    const present = rows.filter((r) => rowState(r) === "confirmee");
    return {
      total: rows.length,
      present: present.length,
      absent: rows.filter((r) => rowState(r) === "absent").length,
      cancelled: rows.filter((r) => rowState(r) === "annulee").length,
      guests: present.reduce((sum, r) => sum + r.guest_count, 0),
      // places qu'occupaient les réservations annulées avant leur annulation
      freed: rows.filter((r) => rowState(r) === "annulee" && r.attending).reduce((sum, r) => sum + r.guest_count, 0),
      sent: stage("envoye"),
      failed: stage("echec"),
      unseated: stage("attente_attribution"),
      waiting: stage("attente_envoi") + stage("a_actualiser"),
    };
  }, [rows, infos]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (q && !`${r.guest_name} ${r.email ?? ""} ${r.phone_number ?? ""}`.toLowerCase().includes(q)) return false;
      if (presence !== "all" && rowState(r) !== presence) return false;
      if (relation !== "all" && r.relationship !== relation) return false;
      if (mail !== "all" && infos.get(r.id)?.stage !== mail) return false;
      return true;
    });
  }, [rows, query, presence, relation, mail, infos]);

  const selected = rows.find((r) => r.id === selectedId) ?? null;

  async function resend(row: RsvpResponse) {
    setResendingId(row.id);
    const res = await resendTicket(row.id);
    setResendingId(null);
    if (res.ok) toast.success(`Billet envoyé à ${row.email}.`);
    else toast.error(`Échec de l'envoi : ${res.error ?? "erreur inconnue"}`);
    void load(true);
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteRsvp(toDelete.id);
      setRows((list) => list.filter((r) => r.id !== toDelete.id));
      toast.success(`Inscription de ${toDelete.guest_name} supprimée.`);
      setSelectedId(null);
      setToDelete(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Suppression impossible.");
    } finally {
      setDeleting(false);
    }
  }

  /** Colonnes « billet » de l'export : étape, table, sièges, dates d'attribution et d'envoi */
  function ticketCells(r: RsvpResponse) {
    const info = infos.get(r.id);
    if (!info) return ["Sans billet", "", "", "", ""];
    return [STAGE_LABEL[info.stage], info.table ?? "", info.seats.join(" et "), info.assignedAt ? fmtDate(info.assignedAt) : "", info.sentAt ? fmtDate(info.sentAt) : ""];
  }
  const canSend = (r: RsvpResponse) => {
    const info = infos.get(r.id);
    return Boolean(info) && info?.stage !== "attente_attribution";
  };

  function exportCsv() {
    const head = ["Statut", "Nom", "E-mail", "Téléphone", "Réservation", "Participants", "Relation", "Boisson (personne 1)", "Boisson (personne 2)", "Message", "Billet", "Table", "Sièges", "Sièges attribués le", "Billet envoyé le", "Inscrit le", "Modifié le", "Annulée le"];
    const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = filtered.map((r) =>
      [r.status, r.guest_name, r.email, r.phone_number, STATE_LABEL[rowState(r)], rowState(r) === "confirmee" ? r.guest_count : 0, r.relationship, r.drink_preference, seatsFor(r.status) === 2 ? r.drink_preference_2 : "", r.message, ...ticketCells(r), fmtDate(r.created_at), fmtDate(r.updated_at), r.cancelled_at ? fmtDate(r.cancelled_at) : ""]
        .map(cell)
        .join(";"),
    );
    const blob = new Blob([`\uFEFF${head.map(cell).join(";")}\n${lines.join("\n")}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "rsvp-invites.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const cards = [
    { label: "Réponses reçues", value: stats.total, icon: Mail },
    { label: "Réservations confirmées", value: stats.present, icon: UserCheck },
    { label: "Absents", value: stats.absent, icon: UserX },
    { label: "Réservations annulées", value: stats.cancelled, icon: Ban },
    { label: "En attente d'attribution", value: stats.unseated, icon: Armchair },
    { label: "Billets envoyés", value: stats.sent, icon: CheckCircle2 },
    { label: "Envois en échec", value: stats.failed, icon: AlertTriangle, alert: stats.failed > 0 },
    { label: "Billets à envoyer", value: stats.waiting, icon: Clock },
  ];

  return (
    <div className="min-h-screen pb-16" style={{ background: "hsl(var(--bleu-brume))" }}>
      <header className="px-4 py-5 sm:px-8" style={{ background: NIGHT }}>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <WeddingRings width={54} />
            <div>
              <p className="eyebrow text-[0.55rem]" style={{ color: "hsl(var(--bleu-5))" }}>
                {THEME} · {COUPLE}
              </p>
              <h1 className="font-display text-2xl italic text-white">Gestion des RSVP</h1>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => load()} disabled={loading} className={GHOST_BTN}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" /> Actualiser
            </button>
            <button type="button" onClick={checkMail} disabled={checkingMail} className={GHOST_BTN}>
              {checkingMail ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <MailCheck className="h-4 w-4" aria-hidden="true" />}
              Tester l'envoi
            </button>
            <button type="button" onClick={exportCsv} disabled={!filtered.length} className={GHOST_BTN}>
              <Download className="h-4 w-4" aria-hidden="true" /> Export CSV
            </button>
            <button type="button" onClick={onSignOut} className={GHOST_BTN}>
              <LogOut className="h-4 w-4" aria-hidden="true" /> Déconnexion
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-8">
        <div className="mt-5 inline-flex max-w-full gap-1 rounded-full p-1" style={{ background: "hsl(var(--bleu-ciel))" }} role="tablist" aria-label="Rubriques de l'administration">
          {(
            [
              ["rsvp", "Réservations", Users],
              ["plan", "Plan de salle", Armchair],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={view === value}
              onClick={() => setView(value)}
              className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition"
              style={view === value ? { background: NIGHT, color: "#fff" } : { color: B1 }}
            >
              <Icon className="h-4 w-4" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>

        {view === "plan" && <SeatingPlan rows={rows} onRefreshRsvps={() => void load(true)} />}

        {view === "rsvp" && (
          <>
        <CapacityPanel confirmed={stats.guests} freed={stats.freed} reservations={stats.total} />

        {/* Statistiques */}
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
          {cards.map(({ label, value, icon: Icon, alert }) => (
            <li key={label} className="paper-card p-4">
              <Icon className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" style={{ color: alert ? "hsl(0 65% 45%)" : B2 }} />
              <p className="mt-2 font-display text-3xl leading-none" style={{ color: alert ? "hsl(0 65% 40%)" : B1 }}>
                {value}
              </p>
              <p className="mt-1 text-xs" style={{ color: B1 }}>
                {label}
              </p>
            </li>
          ))}
        </ul>

        {/* Recherche et filtres */}
        <div className="paper-card mt-5 grid gap-3 p-4 md:grid-cols-[1fr_auto_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden="true" style={{ color: B2 }} />
            <input
              type="search"
              aria-label="Rechercher un invité"
              placeholder="Rechercher par nom, e-mail ou téléphone"
              className="field pl-10"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select aria-label="Filtrer par état de la réservation" className="field md:w-44" value={presence} onChange={(e) => setPresence(e.target.value as typeof presence)}>
            <option value="all">Tous les états</option>
            <option value="confirmee">Confirmées</option>
            <option value="absent">Absents</option>
            <option value="annulee">Annulées</option>
          </select>
          <select aria-label="Filtrer par relation" className="field md:w-52" value={relation} onChange={(e) => setRelation(e.target.value)}>
            <option value="all">Toutes relations</option>
            {RELATIONSHIPS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <select aria-label="Filtrer par étape du billet" className="field md:w-56" value={mail} onChange={(e) => setMail(e.target.value as typeof mail)}>
            <option value="all">Tous les billets</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABEL[s]}
              </option>
            ))}
          </select>
        </div>

        <p className="mt-4 text-sm" style={{ color: B1 }} aria-live="polite">
          {filtered.length} inscription{filtered.length > 1 ? "s" : ""} affichée{filtered.length > 1 ? "s" : ""} sur {rows.length}
        </p>

        {loadError && (
          <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            Chargement impossible : {loadError}
          </p>
        )}

        {loading ? (
          <p className="mt-10 flex items-center justify-center gap-2 text-sm" style={{ color: B1 }}>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Chargement des inscriptions…
          </p>
        ) : filtered.length === 0 ? (
          <p className="paper-card mt-3 p-8 text-center text-sm" style={{ color: B1 }}>
            {rows.length === 0 ? "Aucune inscription pour le moment." : "Aucune inscription ne correspond à ces critères."}
          </p>
        ) : (
          <>
            {/* Tableau (tablette et ordinateur) */}
            <div className="paper-card mt-3 hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm" style={{ color: B1 }}>
                <thead>
                  <tr className="text-xs uppercase tracking-wider" style={{ color: B2, background: "hsl(var(--bleu-ciel) / 0.6)" }}>
                    <th className="px-4 py-3 font-semibold">Invité</th>
                    <th className="px-4 py-3 font-semibold">Téléphone</th>
                    <th className="px-4 py-3 font-semibold">Réservation</th>
                    <th className="px-4 py-3 text-center font-semibold">Pers.</th>
                    <th className="px-4 py-3 font-semibold">Relation</th>
                    <th className="px-4 py-3 font-semibold">Billet</th>
                    <th className="px-4 py-3 font-semibold">Inscrit le</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.id} className="border-t" style={{ borderColor: "hsl(var(--filet))" }}>
                      <td className="max-w-[16rem] px-4 py-3">
                        <button type="button" onClick={() => setSelectedId(r.id)} className="block max-w-full truncate text-left font-semibold underline-offset-4 hover:underline">
                          {r.status} {r.guest_name}
                        </button>
                        <span className="block truncate text-xs" style={{ color: B2 }}>
                          {r.email ?? "-"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">{r.phone_number ?? "-"}</td>
                      <td className="px-4 py-3">
                        <PresenceBadge row={r} />
                        {r.cancelled_at && rowState(r) === "annulee" && (
                          <span className="mt-1 block whitespace-nowrap text-[0.7rem]" style={{ color: B2 }}>
                            le {fmtDate(r.cancelled_at)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">{rowState(r) === "confirmee" ? r.guest_count : "-"}</td>
                      <td className="px-4 py-3">{r.relationship ?? "-"}</td>
                      <td className="max-w-[15rem] px-4 py-3">
                        <TicketCell info={infos.get(r.id)} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">{fmtDate(r.created_at)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <button type="button" onClick={() => setSelectedId(r.id)} aria-label={`Voir ou modifier ${r.guest_name}`} title="Voir / modifier" className="rounded-full p-2 transition hover:bg-[hsl(var(--bleu-ciel))]">
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button type="button" onClick={() => resend(r)} disabled={resendingId === r.id || !canSend(r)} aria-label={`Envoyer le billet à ${r.guest_name}`} title={canSend(r) ? "Envoyer ou renvoyer le billet" : "Le billet part après l'attribution des sièges"} className="rounded-full p-2 transition hover:bg-[hsl(var(--bleu-ciel))] disabled:opacity-50">
                            {resendingId === r.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
                          </button>
                          <button type="button" onClick={() => setToDelete(r)} aria-label={`Supprimer ${r.guest_name}`} title="Supprimer" className="rounded-full p-2 text-red-700 transition hover:bg-red-50">
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Cartes (mobile) */}
            <ul className="mt-3 space-y-3 md:hidden">
              {filtered.map((r) => (
                <li key={r.id} className="paper-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold" style={{ color: B1 }}>
                        {r.status} {r.guest_name}
                      </p>
                      <p className="truncate text-xs" style={{ color: B2 }}>
                        {r.email ?? "-"}
                      </p>
                      <p className="text-xs" style={{ color: B1 }}>
                        {r.phone_number ?? "-"}
                      </p>
                    </div>
                    <PresenceBadge row={r} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs" style={{ color: B1 }}>
                    {rowState(r) === "confirmee" && (
                      <span className="rounded-full px-2.5 py-1 font-semibold" style={{ background: "hsl(var(--bleu-ciel))" }}>
                        {r.guest_count} pers.
                      </span>
                    )}
                    {rowState(r) === "annulee" && r.cancelled_at && <span>annulée le {fmtDate(r.cancelled_at)}</span>}
                    <TicketCell info={infos.get(r.id)} />
                    <span>{fmtDate(r.created_at)}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => setSelectedId(r.id)} className={GHOST_BTN}>
                      <Pencil className="h-4 w-4" aria-hidden="true" /> Détails
                    </button>
                    <button type="button" onClick={() => resend(r)} disabled={resendingId === r.id || !canSend(r)} className={GHOST_BTN}>
                      {resendingId === r.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
                      Renvoyer
                    </button>
                    <button type="button" onClick={() => setToDelete(r)} aria-label={`Supprimer ${r.guest_name}`} className="inline-flex items-center rounded-full p-2 text-red-700 hover:bg-red-50">
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
          </>
        )}
      </main>

      {selected && (
        <Detail
          key={selected.id}
          row={selected}
          onClose={() => setSelectedId(null)}
          onSaved={(saved) => setRows((list) => list.map((r) => (r.id === saved.id ? saved : r)))}
          onResend={resend}
          onDelete={setToDelete}
          resending={resendingId === selected.id}
          ticket={infos.get(selected.id)}
        />
      )}

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette inscription ?</AlertDialogTitle>
            <AlertDialogDescription>
              L'inscription de <strong>{toDelete?.guest_name}</strong> ({toDelete?.email}) sera définitivement supprimée, et son
              billet ne sera plus valable. Cette action est irréversible.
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
              {deleting ? "Suppression..." : "Supprimer définitivement"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page : contrôle d'accès                                             */
/* ------------------------------------------------------------------ */

type Access = "checking" | "anonymous" | "denied" | "admin";

export default function AdminPage() {
  const [access, setAccess] = useState<Access>("checking");

  useEffect(() => {
    let alive = true;
    const evaluate = async (hasSession: boolean) => {
      if (!hasSession) return alive && setAccess("anonymous");
      const ok = await isAdmin().catch(() => false);
      if (alive) setAccess(ok ? "admin" : "denied");
    };
    supabase.auth
      .getSession()
      .then(({ data }: { data: { session: unknown } }) => evaluate(Boolean(data.session)))
      .catch(() => alive && setAccess("anonymous"));
    const { data: sub } = supabase.auth.onAuthStateChange((_event: string, session: unknown) => {
      // différé : pas d'appel Supabase dans le rappel d'authentification lui-même
      setTimeout(() => void evaluate(Boolean(session)), 0);
    });
    return () => {
      alive = false;
      sub?.subscription?.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut().catch(() => undefined);
    setAccess("anonymous");
  };

  return (
    <>
      <Helmet>
        <title>Administration RSVP - {COUPLE}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      {access === "checking" ? (
        <div className="flex min-h-screen items-center justify-center" style={{ background: NIGHT }}>
          <Loader2 className="h-6 w-6 animate-spin text-white" aria-label="Vérification de l'accès" />
        </div>
      ) : access === "admin" ? (
        <Dashboard onSignOut={signOut} />
      ) : (
        <Login denied={access === "denied"} onSignOut={signOut} />
      )}
    </>
  );
}
