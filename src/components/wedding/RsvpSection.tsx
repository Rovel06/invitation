import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { cancelRsvp, findRsvp, requestTicketEmail, submitRsvp } from "@/services/api";
import type { GuestRsvp, RsvpFormData } from "@/types/types";
import { Button } from "@/components/ui/button";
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
import { seatsFor } from "./eventData";
import SectionReveal from "./SectionReveal";
import RsvpVideoLayer from "./RsvpVideoLayer";
import { PetalRain, ROUGE, WeddingRings } from "./Ornaments";
import FloralCorners from "./FloralCorners";
import { Heart, X, CheckCircle2, Ticket, Pencil, Trash2, Search, Loader2, CalendarX2, RotateCcw, Save } from "lucide-react";

type Attending = "yes" | "no" | null;
/**
 * new       : première inscription (formulaire vide)
 * view      : inscription retrouvée, affichée en lecture seule
 * edit      : inscription retrouvée, modification activée par le crayon
 * cancelled : réservation annulée par l'invité
 */
type Mode = "new" | "view" | "edit" | "cancelled";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Boissons proposées telles quelles dans la liste (les autres passent par « Autre ») */
const LISTED_DRINKS = ["Eau", "Jus de fruits", "Coca-Cola", "Whisky", "Champagne"];
/** Adresse mémorisée sur cet appareil pour retrouver l'inscription à la prochaine visite */
const STORAGE_KEY = "rsvp-email";

const remember = (value: string | null) => {
  try {
    if (value) window.localStorage.setItem(STORAGE_KEY, value);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* stockage indisponible (navigation privée) : sans conséquence */
  }
};

const fmtDateTime = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "";

const OUTLINE_BTN =
  "inline-flex items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

export default function RsvpSection({ footer }: { footer?: ReactNode } = {}) {
  const [status, setStatus] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [drinkPreference, setDrinkPreference] = useState("");
  const [customDrink, setCustomDrink] = useState("");
  const [beerPreference, setBeerPreference] = useState("");
  const [relationship, setRelationship] = useState("");
  const [attending, setAttending] = useState<Attending>(null);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [statusError, setStatusError] = useState("");
  const [nameError, setNameError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [drinkError, setDrinkError] = useState("");
  const [relationshipError, setRelationshipError] = useState("");
  const [attendingError, setAttendingError] = useState("");
  const [ticketToken, setTicketToken] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [mode, setMode] = useState<Mode>("new");
  /** Dernières informations enregistrées dans la base pour cet invité */
  const [saved, setSaved] = useState<GuestRsvp | null>(null);
  const [lookupEmail, setLookupEmail] = useState("");
  const [lookupError, setLookupError] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  function clearErrors() {
    setStatusError("");
    setNameError("");
    setEmailError("");
    setPhoneError("");
    setDrinkError("");
    setRelationshipError("");
    setAttendingError("");
  }

  /** Remplit le formulaire avec une inscription enregistrée */
  function fill(g: GuestRsvp) {
    const drink = g.drink_preference ?? "";
    const listed = LISTED_DRINKS.includes(drink);
    setStatus(g.status ?? "");
    setName(g.guest_name);
    setEmail(g.email);
    setPhone(g.phone_number ?? "");
    setDrinkPreference(listed ? drink : drink ? "Autre" : "");
    setCustomDrink(listed ? "" : drink);
    setBeerPreference("");
    setRelationship(g.relationship ?? "");
    setAttending(g.attending ? "yes" : "no");
    setMessage(g.message ?? "");
    clearErrors();
  }

  /** Affiche une inscription retrouvée : lecture seule, ou écran d'annulation */
  function show(g: GuestRsvp) {
    setSaved(g);
    fill(g);
    setTicketToken(g.token);
    setMode(g.reservation_status === "annulee" ? "cancelled" : "view");
    remember(g.email);
  }

  function resetAll() {
    remember(null);
    setSaved(null);
    setMode("new");
    setSubmitted(false);
    setStatus("");
    setName("");
    setEmail("");
    setPhone("");
    setDrinkPreference("");
    setCustomDrink("");
    setBeerPreference("");
    setRelationship("");
    setAttending(null);
    setMessage("");
    setTicketToken("");
    setLookupEmail("");
    setLookupError("");
    clearErrors();
  }

  const scrollToCard = () => cardRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });

  // À la prochaine visite sur le même appareil, l'inscription est retrouvée automatiquement
  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      stored = null;
    }
    if (!stored || !EMAIL_RE.test(stored)) return;
    let alive = true;
    findRsvp(stored)
      .then((g) => {
        if (!alive) return;
        if (g) show(g);
        else remember(null);
      })
      .catch(() => {
        /* hors ligne : le formulaire vide reste disponible */
      });
    return () => {
      alive = false;
    };
  }, []);

  /** Identification par l'adresse e-mail */
  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    const value = lookupEmail.trim().toLowerCase();
    setLookupError("");
    if (!EMAIL_RE.test(value)) {
      setLookupError("Veuillez entrer une adresse e-mail valide.");
      return;
    }
    setLookingUp(true);
    try {
      const g = await findRsvp(value);
      if (g) {
        show(g);
        toast.success(
          g.reservation_status === "annulee"
            ? "Nous avons retrouvé votre inscription : elle est annulée."
            : "Nous avons retrouvé votre inscription.",
        );
      } else {
        setEmail(value);
        setEmailError("");
        toast.info("Aucune inscription avec cette adresse. Remplissez le formulaire pour vous inscrire.");
      }
    } catch {
      setLookupError("Recherche impossible pour le moment. Veuillez réessayer.");
    } finally {
      setLookingUp(false);
    }
  }

  /** Recharge depuis la base ce qui vient d'être enregistré */
  async function refresh(address: string): Promise<GuestRsvp | null> {
    try {
      const g = await findRsvp(address);
      if (g) {
        setSaved(g);
        fill(g);
        remember(g.email);
      }
      return g;
    } catch {
      return null;
    }
  }

  async function handleCancelReservation() {
    if (!saved) return;
    setCancelling(true);
    const result = await cancelRsvp(saved.email, saved.token);
    setCancelling(false);
    if (result.result === "error" || result.result === "not_found") {
      toast.error("L'annulation n'a pas pu être enregistrée. Veuillez réessayer.");
      return;
    }
    setConfirmCancel(false);
    const g = await refresh(saved.email);
    if (!g) setSaved({ ...saved, reservation_status: "annulee", cancelled_at: result.cancelled_at });
    setMode("cancelled");
    setSubmitted(false);
    toast.success("Votre réservation a bien été annulée. Un e-mail de confirmation vous est envoyé.", { duration: 7000 });
    // Envoi des notifications d'annulation (invité et organisateurs), une seule fois
    if (result.result === "cancelled") void requestTicketEmail(saved.token);
    scrollToCard();
  }

  /** Réactive une réservation annulée en réutilisant la même inscription */
  async function handleReactivate() {
    if (!saved) return;
    const complete = saved.status && saved.phone_number && saved.drink_preference && saved.relationship;
    if (!complete) {
      setMode("edit");
      toast.info("Complétez vos informations puis enregistrez pour réactiver votre réservation.");
      return;
    }
    await save(
      {
        status: saved.status ?? "",
        guest_name: saved.guest_name,
        email: saved.email,
        phone_number: saved.phone_number ?? "",
        drink_preference: saved.drink_preference ?? "",
        relationship: saved.relationship ?? "",
        attending: saved.attending,
        guest_count: seatsFor(saved.status),
        message: saved.message ?? undefined,
      },
      true,
    );
  }

  async function save(payload: RsvpFormData, update: boolean) {
    setSubmitting(true);
    const result = await submitRsvp(payload, update);

    if (result.result === "exists") {
      // Adresse déjà inscrite : rien n'est enregistré, l'inscription existante est affichée
      let g: GuestRsvp | null = null;
      try {
        g = await findRsvp(payload.email);
      } catch {
        g = null;
      }
      setSubmitting(false);
      if (!g) {
        toast.error("Une inscription existe déjà avec cette adresse, mais elle n'a pas pu être chargée. Veuillez réessayer.");
        return;
      }
      show(g);
      toast.info(
        g.reservation_status === "annulee"
          ? "Une inscription annulée existe déjà avec cette adresse. Vous pouvez la réactiver."
          : "Vous êtes déjà inscrit(e) avec cette adresse. Voici votre inscription : utilisez le crayon pour la modifier.",
        { duration: 7000 },
      );
      scrollToCard();
      return;
    }
    if (result.result === "error") {
      setSubmitting(false);
      const left = /(\d+) place\(s\) restante/.exec(result.error);
      toast.error(
        /places disponibles insuffisant/i.test(result.error)
          ? left && Number(left[1]) > 0
            ? `Le nombre de places disponibles est insuffisant : il ne reste que ${left[1]} place${Number(left[1]) > 1 ? "s" : ""}, alors que votre réponse en demande ${seatsFor(payload.status)}.`
            : "Le nombre de places disponibles est insuffisant : l'événement est complet. Votre réponse n'a pas pu être enregistrée."
          : /closes/i.test(result.error)
            ? "Les inscriptions sont closes : la réservation ne peut plus être réactivée."
            : "Une erreur est survenue. Veuillez réessayer.",
        { duration: 9000 },
      );
      return;
    }
    if (result.result === "unchanged") {
      setSubmitting(false);
      toast.info("Aucune modification détectée : votre inscription reste inchangée.");
      return;
    }

    setTicketToken(result.token);
    setSentTo(payload.email.toLowerCase());
    // Les données affichées sont relues dans la base après l'enregistrement
    const g = await refresh(payload.email);
    setSubmitting(false);

    if (result.result === "created") {
      setMode("view");
      setSubmitted(true);
      toast.success(
        payload.attending
          ? "Merci ! Nous avons hâte de vous voir !"
          : "Merci pour votre réponse. Vous serez présent dans nos pensées.",
      );
    } else {
      if (!g) setSaved(null);
      setMode(g ? "view" : "new");
      setSubmitted(!g);
      toast.success(
        result.result === "reactivated"
          ? "Votre réservation est réactivée. Un nouvel e-mail de confirmation vous est envoyé."
          : "Vos modifications ont bien été enregistrées. Un nouvel e-mail de confirmation vous est envoyé.",
        { duration: 7000 },
      );
      scrollToCard();
    }
    // Envoi du billet par e-mail : en cas d'échec, il est tracé côté serveur
    // et peut être renvoyé depuis l'administration.
    void requestTicketEmail(result.token);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Inscription existante : aucun enregistrement sans passer par le crayon
    if (mode === "view" || mode === "cancelled") return;
    let valid = true;
    clearErrors();

    if (!status.trim()) {
      setStatusError("Veuillez choisir votre statut.");
      valid = false;
    }

    if (!name.trim()) {
      setNameError("Veuillez indiquer votre prénom et nom.");
      valid = false;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setEmailError("Veuillez renseigner votre adresse e-mail.");
      valid = false;
    } else if (!EMAIL_RE.test(trimmedEmail)) {
      setEmailError("Veuillez entrer une adresse e-mail valide.");
      valid = false;
    }

    const trimmedPhone = phone.trim();
    if (!trimmedPhone) {
      setPhoneError("Veuillez renseigner votre numéro de téléphone.");
      valid = false;
    } else if (!/^[0-9+\s().-]{7,20}$/.test(trimmedPhone)) {
      setPhoneError("Veuillez entrer un numéro de téléphone valide.");
      valid = false;
    }

    const effectiveDrink =
      drinkPreference === "Autre"
        ? customDrink.trim()
        : drinkPreference === "Bières"
          ? beerPreference.trim()
          : drinkPreference.trim();

    if (!effectiveDrink) {
      setDrinkError(
        drinkPreference === "Autre"
          ? "Veuillez préciser votre boisson souhaitée."
          : drinkPreference === "Bières"
            ? "Veuillez préciser votre bière préférée."
            : "Veuillez choisir votre boisson souhaitée.",
      );
      valid = false;
    }

    if (!relationship.trim()) {
      setRelationshipError("Veuillez choisir votre relation avec le couple.");
      valid = false;
    }

    if (attending === null) {
      setAttendingError("Veuillez choisir votre réponse.");
      valid = false;
    }
    if (!valid) return;

    const payload: RsvpFormData = {
      status: status.trim(),
      guest_name: name.trim(),
      email: mode === "edit" && saved ? saved.email : trimmedEmail,
      phone_number: trimmedPhone,
      drink_preference: effectiveDrink,
      relationship: relationship.trim(),
      attending: attending === "yes",
      // indicatif : les places sont recalculées par la base selon le statut
      guest_count: seatsFor(status.trim()),
      message: message.trim() || undefined,
    };

    if (mode === "edit" && saved) {
      const unchanged =
        saved.reservation_status !== "annulee" &&
        payload.status === (saved.status ?? "") &&
        payload.guest_name === saved.guest_name &&
        payload.phone_number === (saved.phone_number ?? "") &&
        payload.drink_preference === (saved.drink_preference ?? "") &&
        payload.relationship === (saved.relationship ?? "") &&
        payload.attending === saved.attending &&
        (payload.message ?? "") === (saved.message ?? "");
      if (unchanged) {
        toast.info("Aucune modification détectée : votre inscription reste inchangée.");
        return;
      }
      await save(payload, true);
      return;
    }
    await save(payload, false);
  }

  function cancelEdit() {
    if (!saved) return;
    fill(saved);
    setMode(saved.reservation_status === "annulee" ? "cancelled" : "view");
    toast.info("Modifications annulées : vos informations enregistrées sont rétablies.");
  }

  const locked = mode === "view";
  const reservationClosed = saved !== null && !saved.open;

  const relationships = [
    { id: "relationship_groom", value: "Famille du marié" },
    { id: "relationship_bride", value: "Famille de la mariée" },
    { id: "relationship_groom_colleague", value: "Collègue du marié" },
    { id: "relationship_bride_colleague", value: "Collègue de la mariée" },
    { id: "relationship_groom_friend", value: "Ami (e) du marié" },
    { id: "relationship_bride_friend", value: "Ami (e) de la mariée" },
  ];

  const required = (
    <span className="text-[hsl(var(--bleu-2))]" aria-hidden="true">
      {" "}*
    </span>
  );

  const errorText = (msg: string) =>
    msg ? <p className="mt-1.5 text-xs text-destructive">{msg}</p> : null;

  return (
    <section
      id="rsvp"
      className="no-print relative overflow-hidden px-5 py-20 sm:px-8 sm:py-28"
      style={{
        background:
          "hsl(var(--bleu-nuit))",
      }}
    >
      <RsvpVideoLayer />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-72"
        style={{
          background:
            "radial-gradient(70% 100% at 50% 0%, hsl(var(--bleu-2) / 0.18), transparent 70%)",
        }}
      />
      <PetalRain count={6} />
      <FloralCorners variant={4} />
      <SectionReveal className="relative mx-auto max-w-sm text-center sm:max-w-2xl">
        <WeddingRings width={88} className="mx-auto mb-4" />
        <p className="eyebrow" style={{ color: "hsl(var(--bleu-5))" }}>
          RSVP
        </p>
        <h2
          className="mt-3 font-display text-[2.4rem] font-light italic leading-none sm:text-[3.2rem]"
          style={{ color: "hsl(var(--bleu-brume))" }}
        >
          Votre Réponse
        </h2>
        <p className="mt-4 text-sm" style={{ color: "hsl(var(--bleu-ciel) / 0.8)" }}>
          Merci de confirmer votre présence avant le
        </p>
        <p
          className="mt-2 inline-block rounded-full px-4 py-1.5 font-display text-lg font-medium"
          style={{
            color: "hsl(var(--bleu-1))",
            background: "linear-gradient(145deg, hsl(0 0% 100%), hsl(var(--bleu-5)))",
          }}
        >
          <strong className="font-medium">1er mai 2027</strong>
        </p>

        <div ref={cardRef} className="paper-card mt-8 scroll-mt-6 p-6 text-left sm:mt-10 sm:p-10">
          {submitted ? (
            <div className="flex flex-col items-center gap-4 py-8 text-center">
              <CheckCircle2
                className="h-12 w-12"
                style={{ color: "hsl(var(--bleu-2))" }}
                strokeWidth={1.3}
              />
              <p className="font-display text-2xl italic" style={{ color: "hsl(var(--bleu-1))" }}>
                {attending === "yes"
                  ? "Avec joie, à très bientôt !"
                  : "Merci pour votre réponse."}
              </p>
              <p className="max-w-sm text-sm leading-relaxed" style={{ color: "hsl(var(--bleu-1))" }}>
                {attending === "yes"
                  ? "Votre réponse est enregistrée. Votre billet d'invitation vous est envoyé par e-mail à "
                  : "Votre réponse est enregistrée. Un e-mail de confirmation vous est envoyé à "}
                <strong className="break-all font-semibold">{sentTo}</strong>.
              </p>
              {attending === "yes" && ticketToken && (
                <a
                  href={`/billet/${ticketToken}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white transition hover:brightness-110"
                  style={{
                    background: "linear-gradient(135deg, hsl(224 55% 30%), hsl(var(--bleu-nuit)) 70%)",
                    boxShadow: "0 12px 24px -12px hsl(var(--bleu-nuit) / 0.6)",
                  }}
                >
                  <Ticket className="h-4 w-4" aria-hidden="true" />
                  Voir mon billet
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  if (!saved) resetAll();
                }}
                className="text-xs text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
              >
                {saved ? "Voir ou modifier ma réponse" : "Modifier ma réponse"}
              </button>
            </div>
          ) : mode === "cancelled" && saved ? (
            <div className="flex flex-col items-center gap-4 py-6 text-center" data-testid="rsvp-cancelled">
              <CalendarX2 className="h-12 w-12" style={{ color: "hsl(0 65% 45%)" }} strokeWidth={1.3} aria-hidden="true" />
              <p className="font-display text-2xl italic" style={{ color: "hsl(var(--bleu-1))" }}>
                Votre réservation est annulée
              </p>
              <p className="max-w-sm text-sm leading-relaxed" style={{ color: "hsl(var(--bleu-1))" }}>
                {saved.status ? `${saved.status} ` : ""}
                <strong className="font-semibold">{saved.guest_name}</strong>, votre confirmation de présence a été annulée
                {saved.cancelled_at ? ` le ${fmtDateTime(saved.cancelled_at)}` : ""}. Votre billet n'est plus valable.
              </p>
              {reservationClosed ? (
                <p className="max-w-sm rounded-xl px-4 py-3 text-sm" style={{ background: "hsl(var(--bleu-ciel))", color: "hsl(var(--bleu-1))" }}>
                  Les inscriptions sont closes : la réservation ne peut plus être réactivée en ligne. Contactez les mariés si
                  vos plans ont changé.
                </p>
              ) : (
                <>
                  <p className="max-w-sm text-sm leading-relaxed" style={{ color: "hsl(var(--bleu-2))" }}>
                    Vos plans ont changé ? Vous pouvez réactiver votre réservation : vos informations ont été conservées.
                  </p>
                  <button
                    type="button"
                    onClick={handleReactivate}
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
                    style={{
                      background: "linear-gradient(135deg, hsl(224 55% 30%), hsl(var(--bleu-nuit)) 70%)",
                      boxShadow: "0 12px 24px -12px hsl(var(--bleu-nuit) / 0.6)",
                    }}
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RotateCcw className="h-4 w-4" aria-hidden="true" />}
                    {submitting ? "Réactivation..." : "Réactiver ma réservation"}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={resetAll}
                className="text-xs text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
              >
                Utiliser une autre adresse e-mail
              </button>
            </div>
          ) : (
            <>
            {mode === "new" ? (
              <form
                onSubmit={handleLookup}
                noValidate
                className="mb-6 rounded-2xl p-4"
                style={{ background: "hsl(var(--bleu-ciel) / 0.7)", border: "1px solid hsl(var(--filet))" }}
              >
                <label htmlFor="lookup_address" className="block text-sm font-semibold" style={{ color: "hsl(var(--bleu-1))" }}>
                  Déjà inscrit(e) ? Retrouvez votre réponse
                </label>
                <p className="mt-1 text-xs" style={{ color: "hsl(var(--bleu-2))" }}>
                  Saisissez l'adresse utilisée lors de votre inscription pour la consulter, la modifier ou l'annuler.
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    id="lookup_address"
                    type="email"
                    autoComplete="email"
                    value={lookupEmail}
                    onChange={(e) => {
                      setLookupEmail(e.target.value);
                      setLookupError("");
                    }}
                    placeholder="Votre adresse d'inscription"
                    className="field min-w-0 flex-1"
                  />
                  <button
                    type="submit"
                    disabled={lookingUp}
                    className={`${OUTLINE_BTN} shrink-0 bg-white`}
                    style={{ borderColor: "hsl(var(--bleu-1))", color: "hsl(var(--bleu-1))" }}
                  >
                    {lookingUp ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Search className="h-4 w-4" aria-hidden="true" />}
                    Retrouver
                  </button>
                </div>
                {errorText(lookupError)}
              </form>
            ) : (
              saved && (
                <div
                  className="mb-6 rounded-2xl p-4"
                  style={{ background: "hsl(var(--bleu-ciel) / 0.7)", border: "1px solid hsl(var(--filet))" }}
                  data-testid="rsvp-summary"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-display text-xl italic leading-tight" style={{ color: "hsl(var(--bleu-1))" }}>
                        {mode === "edit" ? "Modification de votre inscription" : "Votre inscription"}
                      </p>
                      <p className="mt-1 break-all text-xs" style={{ color: "hsl(var(--bleu-2))" }}>
                        {saved.email}
                        {saved.updated_at ? ` · enregistrée le ${fmtDateTime(saved.updated_at)}` : ""}
                      </p>
                    </div>
                    {mode === "view" && (
                      <button
                        type="button"
                        onClick={() => setMode("edit")}
                        aria-label="Modifier mes informations"
                        title="Modifier mes informations"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white transition hover:brightness-110"
                        style={{ background: "hsl(var(--bleu-nuit))" }}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <p className="mt-3 text-xs leading-relaxed" style={{ color: "hsl(var(--bleu-1))" }}>
                    {mode === "edit"
                      ? "Modifiez les champs souhaités, puis enregistrez. L'adresse e-mail identifie votre inscription et ne peut pas être changée."
                      : "Vos informations sont affichées en lecture seule. Touchez le crayon pour les modifier."}
                  </p>
                  {mode === "view" && (
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                      <button
                        type="button"
                        onClick={() => setMode("edit")}
                        className={`${OUTLINE_BTN} bg-white`}
                        style={{ borderColor: "hsl(var(--bleu-1))", color: "hsl(var(--bleu-1))" }}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" /> Modifier mes informations
                      </button>
                      {saved.attending && (
                        <a
                          href={`/billet/${saved.token}`}
                          target="_blank"
                          rel="noreferrer"
                          className={`${OUTLINE_BTN} bg-white`}
                          style={{ borderColor: "hsl(var(--bleu-1))", color: "hsl(var(--bleu-1))" }}
                        >
                          <Ticket className="h-4 w-4" aria-hidden="true" /> Voir mon billet
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmCancel(true)}
                        className={`${OUTLINE_BTN} bg-white hover:bg-red-50`}
                        style={{ borderColor: "hsl(0 65% 45%)", color: "hsl(0 65% 40%)" }}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" /> Annuler ma réservation
                      </button>
                    </div>
                  )}
                </div>
              )
            )}
            <form onSubmit={handleSubmit} noValidate>
              <fieldset disabled={locked} className="m-0 min-w-0 space-y-5 border-0 p-0">
              <div className="grid grid-cols-[7.5rem_1fr] gap-3 sm:grid-cols-[9rem_1fr]">
                <div>
                  <label htmlFor="guest_status" className="field-label">
                    Statut{required}
                  </label>
                  <select
                    id="guest_status"
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      setStatusError("");
                    }}
                    className="field"
                  >
                    <option value="">Choisir</option>
                    <option value="M.">M.</option>
                    <option value="Mlle">Mlle</option>
                    <option value="M. & Mme">M. & Mme</option>
                  </select>
                </div>
                <div className="min-w-0">
                  <label htmlFor="guest_name" className="field-label">
                    Votre prénom et nom{required}
                  </label>
                  <input
                    id="guest_name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setNameError("");
                    }}
                    placeholder="Ex. Marie Dupont"
                    className="field"
                  />
                </div>
              </div>
              {(statusError || nameError) && (
                <div className="-mt-3">
                  {errorText(statusError)}
                  {errorText(nameError)}
                </div>
              )}

              <div className="grid gap-5 sm:grid-cols-2 sm:gap-4">
              <div>
                <label htmlFor="guest_email" className="field-label">
                  Email{required}
                </label>
                <input
                  id="guest_email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setEmailError("");
                  }}
                  placeholder="Ex. marie.dupont@email.com"
                  className="field"
                  disabled={mode !== "new"}
                  autoComplete="email"
                />
                {errorText(emailError)}
              </div>

              <div>
                <label htmlFor="guest_phone" className="field-label">
                  Numéro de téléphone{required}
                </label>
                <input
                  id="guest_phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setPhoneError("");
                  }}
                  placeholder="Ex. +237 6XX XXX XXX"
                  className="field"
                />
                {errorText(phoneError)}
              </div>

              </div>

              <div>
                <label htmlFor="drink_preference" className="field-label">
                  Boisson souhaitée{required}
                </label>
                <select
                  id="drink_preference"
                  value={drinkPreference}
                  onChange={(e) => {
                    const nextValue = e.target.value;
                    setDrinkPreference(nextValue);
                    if (nextValue !== "Autre") {
                      setCustomDrink("");
                    }
                    if (nextValue !== "Bières") {
                      setBeerPreference("");
                    }
                    setDrinkError("");
                  }}
                  className="field"
                >
                  <option value="">Choisir une boisson</option>
                  <option value="Eau">Eau</option>
                  <option value="Jus de fruits">Jus de fruits</option>
                  <option value="Coca-Cola">Coca-Cola</option>
                  <option value="Bières">Bières</option>
                  <option value="Whisky">Whisky</option>
                  <option value="Champagne">Champagne</option>
                  <option value="Autre">Autre</option>
                </select>

                {drinkPreference === "Autre" && (
                  <div className="pt-3">
                    <label htmlFor="custom_drink" className="field-label">
                      Précisez votre boisson{required}
                    </label>
                    <input
                      id="custom_drink"
                      value={customDrink}
                      onChange={(e) => {
                        setCustomDrink(e.target.value);
                        setDrinkError("");
                      }}
                      placeholder="Ex. Mojito, vin rouge..."
                      className="field"
                    />
                  </div>
                )}

                {drinkPreference === "Bières" && (
                  <div className="pt-3">
                    <label htmlFor="beer_preference" className="field-label">
                      Précisez votre bière préférée{required}
                    </label>
                    <input
                      id="beer_preference"
                      value={beerPreference}
                      onChange={(e) => {
                        setBeerPreference(e.target.value);
                        setDrinkError("");
                      }}
                      placeholder="Ex. Heineken, Primus..."
                      className="field"
                    />
                  </div>
                )}

                {errorText(drinkError)}
              </div>

              <fieldset>
                <legend className="field-label">
                  Relation avec le couple{required}
                </legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {relationships.map((r) => (
                    <div key={r.id}>
                      <input
                        id={r.id}
                        type="radio"
                        name="relationship"
                        value={r.value}
                        checked={relationship === r.value}
                        onChange={(e) => {
                          setRelationship(e.target.value);
                          setRelationshipError("");
                        }}
                        className="peer sr-only"
                      />
                      <label htmlFor={r.id} className="choice-chip h-full">
                        <span className="dot" aria-hidden="true" />
                        <span className="leading-tight">{r.value}</span>
                      </label>
                    </div>
                  ))}
                </div>
                {errorText(relationshipError)}
              </fieldset>

              <fieldset>
                <legend className="field-label">
                  Serez-vous présent(e) ?{required}
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={attending === "yes"}
                    onClick={() => {
                      setAttending("yes");
                      setAttendingError("");
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-3 text-[0.8rem] font-semibold transition-all disabled:cursor-default min-[400px]:gap-2 min-[400px]:text-sm ${attending === "yes" ? "" : "disabled:opacity-50"}`}
                    style={
                      attending === "yes"
                        ? {
                            background: "hsl(var(--bleu-nuit))",
                            color: "#fff",
                            borderColor: "hsl(var(--bleu-nuit))",
                          }
                        : {
                            background: "#fff",
                            color: "hsl(var(--bleu-1))",
                            borderColor: "hsl(var(--input))",
                          }
                    }
                  >
                    <Heart className="h-4 w-4" strokeWidth={1.6} fill={ROUGE} stroke={ROUGE} aria-hidden="true" />
                    Avec plaisir
                  </button>
                  <button
                    type="button"
                    aria-pressed={attending === "no"}
                    onClick={() => {
                      setAttending("no");
                      setAttendingError("");
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-3 text-[0.8rem] font-semibold transition-all disabled:cursor-default min-[400px]:gap-2 min-[400px]:text-sm ${attending === "no" ? "" : "disabled:opacity-50"}`}
                    style={
                      attending === "no"
                        ? {
                            background: "hsl(var(--bleu-nuit))",
                            color: "#fff",
                            borderColor: "hsl(var(--bleu-nuit))",
                          }
                        : {
                            background: "#fff",
                            color: "hsl(var(--bleu-1))",
                            borderColor: "hsl(var(--input))",
                          }
                    }
                  >
                    <X className="h-4 w-4" strokeWidth={1.6} />
                    Dans l'impossibilité
                  </button>
                </div>
                {errorText(attendingError)}
              </fieldset>

              {attending === "yes" && status && (
                <p
                  className="rounded-xl px-4 py-3 text-sm"
                  style={{ background: "hsl(var(--bleu-ciel))", color: "hsl(var(--bleu-1))" }}
                  data-testid="rsvp-seats"
                >
                  {seatsFor(status) === 2 ? (
                    <>
                      <strong className="font-semibold">2 places</strong> vous sont réservées (M. & Mme).
                    </>
                  ) : (
                    <>
                      <strong className="font-semibold">1 place</strong> vous est réservée.
                    </>
                  )}
                </p>
              )}

              <div>
                <label htmlFor="message" className="field-label">
                  Un mot pour les mariés{" "}
                  <span className="font-normal text-muted-foreground">(optionnel)</span>
                </label>
                <textarea
                  id="message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Vos vœux, un message..."
                  rows={3}
                  className="field resize-none"
                />
              </div>

              </fieldset>

              {mode === "new" && (
                <Button
                  type="submit"
                  disabled={submitting}
                  className="mt-5 h-12 w-full rounded-full text-sm font-semibold tracking-[0.08em] transition-all active:scale-[0.98]"
                  style={{
                    background: "linear-gradient(135deg, hsl(224 55% 30%), hsl(var(--bleu-nuit)) 70%)",
                    color: "#fff",
                    boxShadow: "0 12px 24px -12px hsl(var(--bleu-nuit) / 0.6)",
                  }}
                >
                  {submitting ? "Envoi en cours..." : "Envoyer ma réponse"}
                </Button>
              )}
              {mode === "edit" && (
                <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={cancelEdit}
                    disabled={submitting}
                    className={`${OUTLINE_BTN} h-12 bg-white sm:flex-1`}
                    style={{ borderColor: "hsl(var(--bleu-1))", color: "hsl(var(--bleu-1))" }}
                  >
                    <X className="h-4 w-4" aria-hidden="true" /> Annuler
                  </button>
                  <Button
                    type="submit"
                    disabled={submitting}
                    className="h-12 rounded-full text-sm font-semibold transition-all active:scale-[0.98] sm:flex-[2]"
                    style={{
                      background: "linear-gradient(135deg, hsl(224 55% 30%), hsl(var(--bleu-nuit)) 70%)",
                      color: "#fff",
                      boxShadow: "0 12px 24px -12px hsl(var(--bleu-nuit) / 0.6)",
                    }}
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
                    {submitting ? "Enregistrement..." : "Enregistrer les modifications"}
                  </Button>
                </div>
              )}
              {mode !== "new" && (
                <p className="mt-4 text-center">
                  <button
                    type="button"
                    onClick={resetAll}
                    className="text-xs text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
                  >
                    Ce n'est pas vous ? Utiliser une autre adresse e-mail
                  </button>
                </p>
              )}
            </form>
            </>
          )}
        </div>
      </SectionReveal>

      <AlertDialog open={confirmCancel} onOpenChange={(open) => !open && !cancelling && setConfirmCancel(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl" style={{ color: "hsl(var(--bleu-1))" }}>
              Annuler ma réservation
            </AlertDialogTitle>
            <AlertDialogDescription style={{ color: "hsl(var(--bleu-1))" }}>
              Souhaitez-vous réellement annuler votre réservation ? Cette action entraînera l'annulation de votre
              confirmation de présence à notre événement.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelling}>Non, conserver ma réservation</AlertDialogCancel>
            <AlertDialogAction
              disabled={cancelling}
              onClick={(e) => {
                e.preventDefault();
                void handleCancelReservation();
              }}
              style={{ background: "hsl(0 65% 42%)", color: "#fff" }}
            >
              {cancelling ? "Annulation..." : "Oui, annuler ma réservation"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {footer}
    </section>
  );
}
