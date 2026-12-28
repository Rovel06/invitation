import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Armchair, CalendarDays, Download, Loader2, MapPin, Users } from "lucide-react";
import QRCodeDataUrl from "@/components/ui/qrcodedataurl";
import DecoDivider from "@/components/wedding/DecoDivider";
import { Heart, WeddingRings } from "@/components/wedding/Ornaments";
import { COUPLE, DATES_LABEL, EVENTS, THEME } from "@/components/wedding/eventData";
import { getTicket } from "@/services/api";
import type { TicketData } from "@/types/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const B1 = "hsl(var(--bleu-1))";
const B2 = "hsl(var(--bleu-2))";

type State =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error" }
  | { kind: "ready"; ticket: TicketData };

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="flex min-h-screen flex-col items-center px-4 py-8 sm:py-12 print:min-h-0 print:p-0"
      style={{ background: "hsl(var(--bleu-brume))" }}
    >
      <Helmet>
        <title>Billet d'invitation - {COUPLE}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      {children}
    </div>
  );
}

function Notice({ title, text }: { title: string; text: string }) {
  return (
    <div className="paper-card mt-16 max-w-md p-8 text-center">
      <WeddingRings width={72} tone="light" className="mx-auto mb-4" />
      <h1 className="font-display text-3xl italic" style={{ color: B1 }}>
        {title}
      </h1>
      <p className="mt-3 text-sm leading-relaxed" style={{ color: B1 }}>
        {text}
      </p>
      <a
        href="/"
        className="mt-6 inline-block rounded-full px-6 py-3 text-sm font-semibold text-white"
        style={{ background: "hsl(var(--bleu-nuit))" }}
      >
        Retour à l'invitation
      </a>
    </div>
  );
}

export default function TicketPage() {
  const { token = "" } = useParams();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let alive = true;
    if (!UUID.test(token)) {
      setState({ kind: "missing" });
      return;
    }
    getTicket(token)
      .then((ticket) => alive && setState(ticket ? { kind: "ready", ticket } : { kind: "missing" }))
      .catch(() => alive && setState({ kind: "error" }));
    return () => {
      alive = false;
    };
  }, [token]);

  if (state.kind === "loading") {
    return (
      <Shell>
        <p className="mt-24 flex items-center gap-2 text-sm" style={{ color: B1 }}>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Chargement de votre billet…
        </p>
      </Shell>
    );
  }
  if (state.kind === "missing") {
    return (
      <Shell>
        <Notice
          title="Billet introuvable"
          text="Ce lien de billet n'est pas valide ou n'existe plus. Vérifiez le lien reçu par e-mail, ou confirmez de nouveau votre présence depuis l'invitation."
        />
      </Shell>
    );
  }
  if (state.kind === "error") {
    return (
      <Shell>
        <Notice
          title="Billet indisponible"
          text="Impossible de charger votre billet pour le moment. Merci de réessayer dans quelques instants."
        />
      </Shell>
    );
  }

  const { ticket } = state;
  if (ticket.reservation_status === "annulee") {
    return (
      <Shell>
        <Notice
          title="Réservation annulée"
          text="Cette réservation a été annulée : ce billet n'est plus valable. Si vos plans ont changé, vous pouvez la réactiver depuis l'invitation, rubrique Réponse, avec votre adresse e-mail."
        />
      </Shell>
    );
  }
  if (!ticket.attending || ticket.ticket_status !== "genere") {
    return (
      <Shell>
        <Notice
          title="Pas de billet pour cette réponse"
          text="Vous avez indiqué ne pas pouvoir être présent(e). Si vos plans changent, vous pouvez modifier votre réponse depuis l'invitation : un billet vous sera alors envoyé."
        />
      </Shell>
    );
  }

  // Le billet n'existe qu'une fois la table et les sièges attribués par les mariés
  if (!ticket.placement) {
    return (
      <Shell>
        <Notice
          title="Votre billet est en préparation"
          text="Votre réponse est bien enregistrée. Nous attribuons les places avec soin : dès que votre table et votre siège seront choisis, votre billet d'invitation vous sera envoyé par e-mail et s'affichera ici."
        />
      </Shell>
    );
  }
  const { placement } = ticket;

  const fullName = `${ticket.status ? `${ticket.status} ` : ""}${ticket.guest_name}`;
  const ticketUrl = typeof window !== "undefined" ? window.location.href.split("#")[0] : "";

  return (
    <Shell>
      <article
        className="avoid-break w-full max-w-md overflow-hidden rounded-[1.75rem] bg-white print:max-w-none print:rounded-none"
        style={{ boxShadow: "0 40px 80px -40px hsl(var(--bleu-nuit) / 0.55), 0 0 0 1px hsl(var(--filet))" }}
        aria-label={`Billet d'invitation de ${fullName}`}
      >
        {/* En-tête */}
        <header
          className="relative px-6 pb-8 pt-9 text-center print:pb-5 print:pt-6"
          style={{
            background:
              "radial-gradient(80% 120% at 50% 0%, hsl(var(--bleu-2) / 0.28), transparent 70%), hsl(var(--bleu-nuit))",
          }}
        >
          <WeddingRings width={76} className="mx-auto" />
          <p className="eyebrow mt-4" style={{ color: "hsl(var(--bleu-5))" }}>
            {THEME}
          </p>
          <h1 className="mt-3 font-display text-[2.2rem] font-light italic leading-tight text-white">{COUPLE}</h1>
          <p className="eyebrow mt-3 text-[0.6rem]" style={{ color: "#E9C25A" }}>
            {DATES_LABEL}
          </p>
        </header>

        {/* Invité */}
        <section className="px-6 pb-2 pt-7 text-center print:pt-4">
          <p className="eyebrow text-[0.6rem]" style={{ color: B2 }}>
            Billet d'invitation
          </p>
          <p className="mt-2 break-words font-display text-[2rem] italic leading-tight" style={{ color: B1 }}>
            {fullName}
          </p>
          <p
            className="mt-3 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold"
            style={{ background: "hsl(var(--bleu-ciel))", color: B1 }}
          >
            <Users className="h-4 w-4" aria-hidden="true" style={{ color: B2 }} />
            {ticket.guest_count} {ticket.guest_count > 1 ? "personnes" : "personne"}
          </p>
          {/* Placement : table et siège(s) */}
          <div
            className="mx-auto mt-4 max-w-xs rounded-2xl px-5 py-4 text-white print:mt-3 print:py-3"
            style={{ background: "hsl(var(--bleu-nuit))" }}
            data-testid="ticket-placement"
          >
            <p className="eyebrow flex items-center justify-center gap-1.5 text-[0.55rem]" style={{ color: "hsl(var(--bleu-5))" }}>
              <Armchair className="h-3.5 w-3.5" aria-hidden="true" /> Votre place
            </p>
            <p className="mt-1.5 break-words font-display text-2xl italic leading-tight">{placement.table}</p>
            <p className="mt-1 text-sm font-semibold" style={{ color: "#E9C25A" }}>
              {placement.seats.length > 1 ? `Sièges ${placement.seats.join(" et ")}` : `Siège ${placement.seats[0]}`}
            </p>
          </div>
          <DecoDivider className="mx-auto mt-6 w-56 print:mt-3" />
        </section>

        {/* Programme */}
        <section className="px-6 pb-7 pt-3 print:pb-4 print:pt-2">
          <ul className="space-y-3 print:grid print:grid-cols-2 print:gap-2 print:space-y-0">
            {EVENTS.map((e) => (
              <li
                key={e.title}
                className="rounded-2xl px-4 py-3"
                style={{ background: "hsl(var(--bleu-brume))", border: "1px solid hsl(var(--filet))" }}
              >
                <p className="font-display text-lg leading-tight" style={{ color: B1 }}>
                  {e.title}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-xs" style={{ color: B1 }}>
                  <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" style={{ color: B2 }} />
                  {e.when}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs" style={{ color: B1 }}>
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" style={{ color: B2 }} />
                  {e.where}
                </p>
              </li>
            ))}
          </ul>
        </section>

        {/* Perforation */}
        <div className="relative" aria-hidden="true">
          <span
            className="absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full"
            style={{ background: "hsl(var(--bleu-brume))", boxShadow: "inset 0 0 0 1px hsl(var(--filet))" }}
          />
          <span
            className="absolute -right-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full"
            style={{ background: "hsl(var(--bleu-brume))", boxShadow: "inset 0 0 0 1px hsl(var(--filet))" }}
          />
          <div className="mx-6 border-t-2 border-dashed" style={{ borderColor: "hsl(var(--bleu-5))" }} />
        </div>

        {/* Talon : QR code et référence */}
        <footer className="flex items-center gap-5 px-6 py-6 print:py-4">
          <div className="shrink-0 rounded-xl bg-white p-1.5" style={{ boxShadow: "0 0 0 1px hsl(var(--filet))" }}>
            {ticketUrl && <QRCodeDataUrl text={ticketUrl} width={104} color="#18264E" />}
          </div>
          <div className="min-w-0 text-left">
            <p className="eyebrow text-[0.55rem]" style={{ color: B2 }}>
              Référence
            </p>
            <p className="font-display text-2xl tracking-[0.12em]" style={{ color: B1 }}>
              {ticket.reference}
            </p>
            <p className="mt-1.5 text-xs leading-snug" style={{ color: B1 }}>
              Présentez ce billet à votre arrivée, sur téléphone ou imprimé.
            </p>
            <p className="mt-2 flex items-center gap-1.5 font-display text-base italic" style={{ color: B2 }}>
              Avec tout notre amour <Heart size={12} />
            </p>
          </div>
        </footer>
      </article>

      <div className="no-print mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white transition hover:brightness-110"
          style={{ background: "linear-gradient(135deg, hsl(224 55% 30%), hsl(var(--bleu-nuit)) 70%)" }}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Enregistrer en PDF / imprimer
        </button>
        <a
          href="/"
          className="inline-flex items-center rounded-full border px-6 py-3 text-sm font-semibold transition hover:bg-white"
          style={{ borderColor: "hsl(var(--bleu-4))", color: B1 }}
        >
          Voir l'invitation
        </a>
      </div>
      <p className="no-print mt-4 max-w-sm text-center text-xs" style={{ color: B2 }}>
        Ce lien vous est personnel : merci de ne pas le partager.
      </p>
    </Shell>
  );
}
