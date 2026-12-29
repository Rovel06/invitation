// Supabase Edge Function : envoi de toutes les notifications RSVP par e-mail.
//
// La base crée les notifications (table rsvp_notifications) :
// - à chaque inscription, modification, annulation ou réactivation faite par un invité
//   (à l'inscription, seuls les organisateurs sont prévenus) ;
// - à chaque attribution ou changement de sièges par l'administration : c'est à ce
//   moment que le billet, avec la table et les sièges, est envoyé à l'invité.
// Cette fonction les envoie une seule fois et consigne le résultat. Le placement est
// relu dans la base au moment de l'envoi : le billet correspond aux sièges réels.
//
// Appels acceptés (POST, JSON) :
//   { token: "<ticket_token>" }  -> appelé par le site après une opération de l'invité :
//                                   envoie les notifications en attente de cette inscription
//   { id: "<rsvp id>", auto: true } -> administration, juste après l'attribution des sièges :
//                                   envoie ce qui est en attente, sans jamais créer d'envoi
//                                   (un clic répété n'envoie donc rien de plus)
//   { id: "<rsvp id>" }          -> administration (JWT admin requis) : relance les envois
//                                   en attente ou en échec, sinon renvoie le billet
//                                   (possible seulement si les sièges sont attribués)
//   { check: true }              -> diagnostic de la configuration (JWT admin requis)
//
// Secrets à définir (Edge Functions > Secrets) :
//   SITE_URL            adresse publique du site, ex. "https://votre-site.vercel.app"
//   Envoi par Brevo (prioritaire) :
//     BREVO_API_KEY       clé API Brevo (commence par "xkeysib-")
//     MAIL_FROM_EMAIL     adresse d'expédition validée dans Brevo (facultatif, voir DEFAULT_FROM_EMAIL)
//     MAIL_FROM_NAME      nom affiché (facultatif, voir DEFAULT_FROM_NAME)
//     MAIL_REPLY_TO       adresse de réponse (facultatif, par défaut l'adresse d'expédition)
//     ORGANIZER_EMAIL     destinataire des notifications aux organisateurs
//                         (facultatif, par défaut l'adresse d'expédition)
//   Ou envoi par Gmail :
//     GMAIL_USER          adresse Gmail expéditrice
//     GMAIL_APP_PASSWORD  mot de passe d'application Google (16 caractères)
//   Ou envoi par Resend (nécessite un nom de domaine vérifié) :
//     RESEND_API_KEY, MAIL_FROM
// Aucune de ces clés n'est lue par le site : elles restent côté serveur.
// Fournis automatiquement par Supabase : SUPABASE_URL, SUPABASE_ANON_KEY,
// SUPABASE_SERVICE_ROLE_KEY (jamais exposée au navigateur).

import { createClient } from "jsr:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Nombre maximal de notifications envoyées par heure pour une même inscription (appels publics) */
const HOURLY_LIMIT = 20;
/** Un envoi resté "en cours" plus longtemps que cela est considéré comme interrompu */
const STUCK_MS = 5 * 60 * 1000;

// Informations de l'événement (identiques à celles du site : src/components/wedding/eventData.ts)
const COUPLE = "Ariane Dora & Ghislain";
const THEME = "Amour et Tradition";
const CAPACITY = 150;
const RSVP_DEADLINE = "1er mai 2027";
/** Expéditeur par défaut (une adresse n'est pas un secret, la clé API si) */
const DEFAULT_FROM_EMAIL = "mariage.arianeghislain@gmail.com";
const DEFAULT_FROM_NAME = "Ariane & Ghislain";
const BREVO_API = "https://api.brevo.com/v3";
const EVENTS = [
  { title: "Dot au village FOMOPEA", when: "Samedi 26 juin 2027 · 17h", where: "Village FOMOPEA, Dschang" },
  { title: "Cérémonie civile", when: "Samedi 3 juillet 2027 · 12h", where: "Mairie d'Efoulan, Yaoundé 6" },
  { title: "Vin d'honneur", when: "Samedi 3 juillet 2027 · 17h", where: "Platinium Lounge, Tamtam" },
  { title: "Soirée", when: "Samedi 3 juillet 2027 · 20h", where: "Salle de fête de Kamthe Hôtel" },
];

type Guest = {
  status: string | null;
  guest_name: string;
  email: string | null;
  phone_number?: string | null;
  drink_preference?: string | null;
  /** Boisson de la seconde personne d'un couple « M. & Mme » */
  drink_preference_2?: string | null;
  relationship?: string | null;
  attending: boolean;
  guest_count: number;
  message?: string | null;
  reservation_status?: string | null;
};

type Row = Guest & {
  id: string;
  ticket_token: string;
  email_status: string;
  email_attempts: number;
};

type Change = { label: string; before: string | null; after: string | null };
type EventKind = "inscription" | "modification" | "annulation" | "reactivation" | "renvoi" | "placement" | "replacement";
/** Événements dont l'e-mail à l'invité est le billet (table et sièges) */
const TICKET_EVENTS: EventKind[] = ["inscription", "renvoi", "placement", "replacement"];
/** Placement complet d'un invité : la table et son ou ses sièges */
type Placement = { table: string; seats: number[] };

type Notification = {
  id: string;
  rsvp_id: string;
  event: EventKind;
  audience: "invite" | "organisateur";
  recipient: string | null;
  details: { guest?: Guest; changes?: Change[]; at?: string; placement?: Placement } | null;
  status: string;
  attempts: number;
  created_at: string;
  last_attempt_at: string | null;
};

type Mail = { subject: string; html: string; text: string };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

const reference = (token: string) => token.replace(/-/g, "").slice(0, 8).toUpperCase();
const fullName = (g: Guest) => `${g.status ? `${g.status} ` : ""}${g.guest_name}`;
const seats = (g: Guest) => (g.attending && g.reservation_status !== "annulee" ? g.guest_count : 0);
const places = (n: number) => `${n} place${n > 1 ? "s" : ""}`;
const seatsNeeded = (g: Guest) => (g.status === "M. & Mme" ? 2 : 1);
const seatsLabel = (p: Placement) => (p.seats.length > 1 ? `Sièges ${p.seats.join(" et ")}` : `Siège ${p.seats[0]}`);
const placementLabel = (p: Placement) => `${p.table} · ${seatsLabel(p)}`;
const dash = (v: string | null | undefined) => (v === null || v === undefined || v === "" ? "-" : v);

/** Date et heure au Cameroun, en français */
function fmtDate(iso?: string) {
  const d = iso ? new Date(iso) : new Date();
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Douala",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/** Traduit une réponse d'erreur de Brevo en message clair pour l'administration */
function brevoError(status: number, detail: string, sender: string) {
  let code = "";
  let message = detail;
  try {
    const parsed = JSON.parse(detail);
    code = String(parsed.code ?? "");
    message = String(parsed.message ?? detail);
  } catch {
    /* réponse non JSON */
  }
  if (status === 401) return "Brevo a refusé la clé API : vérifiez le secret BREVO_API_KEY";
  if (/not yet activated|not activated/i.test(message)) {
    return "Compte Brevo pas encore activé pour l'envoi : terminez l'activation dans Brevo";
  }
  if (/sender/i.test(message) && /valid|verif|authent/i.test(message)) {
    return `Adresse d'expédition ${sender} non validée dans Brevo (Expéditeurs, domaines et IP dédiées)`;
  }
  if (status === 402 || /credit|quota|limit/i.test(message)) {
    return "Quota d'envoi Brevo atteint pour aujourd'hui : réessayez demain";
  }
  return `Brevo a refusé l'envoi (${status}${code ? ` ${code}` : ""}) : ${message}`;
}

/* ------------------------------------------------------------------ */
/* Modèles d'e-mails                                                   */
/* ------------------------------------------------------------------ */

const NAVY = "#18264E";
const B1 = "#0644A7";
const B2 = "#2375B1";
const CIEL = "#EAF5FC";
const GOLD = "#C9A13B";
const RED = "#D7263D";

const P = `margin:0 0 12px`;
const signature = `<tr><td style="padding:18px 28px 30px;text-align:center;font:italic 18px Georgia,serif;color:${B2}">Avec tout notre amour <span style="color:${RED}">&#10084;</span></td></tr>`;

function layout(body: string) {
  return `<!doctype html><html lang="fr"><body style="margin:0;background:${CIEL};padding:24px 12px">
    <table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#fff;border-radius:20px;border-collapse:separate">
      <tr><td style="background:${NAVY};padding:36px 24px;text-align:center;border-radius:20px 20px 0 0">
        <div style="font:600 11px/1 Arial,sans-serif;letter-spacing:4px;color:#A0CFED;text-transform:uppercase">${THEME}</div>
        <div style="font:italic 34px/1.2 Georgia,'Times New Roman',serif;color:#ffffff;margin-top:14px">${COUPLE}</div>
        <div style="font:600 11px/1 Arial,sans-serif;letter-spacing:3px;color:${GOLD};margin-top:14px">26 JUIN &amp; 3 JUILLET 2027 · DSCHANG &amp; YAOUNDÉ</div>
      </td></tr>
      ${body}
    </table></body></html>`;
}

const intro = (html: string) =>
  `<tr><td style="padding:30px 28px 8px;font:15px/1.6 Arial,sans-serif;color:${B1};text-align:center">${html}</td></tr>`;

const button = (url: string, label: string) =>
  `<a href="${url}" style="display:inline-block;background:${NAVY};color:#fff;text-decoration:none;font:600 14px Arial,sans-serif;padding:14px 26px;border-radius:999px">${label}</a>`;

/** Tableau à deux colonnes (libellé, valeur) */
function table(rows: [string, string][]) {
  return `<table role="presentation" width="100%" style="border-collapse:collapse">${rows
    .map(
      ([k, v]) => `<tr>
      <td style="padding:8px 10px 8px 0;border-bottom:1px solid #D6ECFA;font:13px/1.4 Arial,sans-serif;color:${B2};vertical-align:top;width:42%">${esc(k)}</td>
      <td style="padding:8px 0;border-bottom:1px solid #D6ECFA;font:600 14px/1.4 Arial,sans-serif;color:${B1};word-break:break-word">${esc(v)}</td>
    </tr>`,
    )
    .join("")}</table>`;
}

function changesBlock(changes: Change[]) {
  if (!changes.length) return { html: "", text: "" };
  const html = `<tr><td style="padding:10px 28px 4px">
    <div style="font:600 11px/1 Arial,sans-serif;letter-spacing:2px;color:${B2};text-transform:uppercase;margin-bottom:6px">Changements effectués</div>
    ${table(changes.map((c) => [c.label, `${dash(c.before)}  →  ${dash(c.after)}`]))}
  </td></tr>`;
  const text = `Changements effectués :\n${changes.map((c) => `- ${c.label} : ${dash(c.before)} -> ${dash(c.after)}`).join("\n")}\n\n`;
  return { html, text };
}

function ticketBlock(g: Guest, token: string, ticketUrl: string, placement: Placement) {
  const name = esc(fullName(g));
  const programme = EVENTS.map(
    (e) => `<tr>
      <td style="padding:10px 0;border-bottom:1px solid #D6ECFA;font:600 14px/1.4 Arial,sans-serif;color:${B1}">${e.title}
        <div style="font:13px/1.4 Arial,sans-serif;color:${B2}">${e.where}</div></td>
      <td style="padding:10px 0;border-bottom:1px solid #D6ECFA;font:13px/1.4 Arial,sans-serif;color:${B2};text-align:right;white-space:nowrap">${e.when}</td>
    </tr>`,
  ).join("");
  return `<tr><td style="padding:18px 28px">
        <table role="presentation" width="100%" style="border:1px solid #A0CFED;border-radius:16px;border-collapse:separate;background:${CIEL}">
          <tr><td style="padding:20px 22px;text-align:center">
            <div style="font:600 10px/1 Arial,sans-serif;letter-spacing:3px;color:${B2};text-transform:uppercase">Billet d'invitation</div>
            <div style="font:italic 26px/1.3 Georgia,serif;color:${B1};margin-top:10px">${name}</div>
            <div style="font:13px/1.5 Arial,sans-serif;color:${B2};margin-top:6px">${places(g.guest_count)} · Réf. ${reference(token)}</div>
            <table role="presentation" align="center" style="margin:16px auto 0;border-collapse:separate;background:${NAVY};border-radius:14px">
              <tr><td style="padding:14px 26px;text-align:center">
                <div style="font:600 10px/1 Arial,sans-serif;letter-spacing:3px;color:#A0CFED;text-transform:uppercase">Votre place</div>
                <div style="font:italic 24px/1.3 Georgia,serif;color:#ffffff;margin-top:8px">${esc(placement.table)}</div>
                <div style="font:600 15px/1.4 Arial,sans-serif;color:${GOLD};margin-top:4px">${esc(seatsLabel(placement))}</div>
              </td></tr>
            </table>
          </td></tr>
        </table>
      </td></tr>
      <tr><td style="padding:4px 28px 8px"><table role="presentation" width="100%" style="border-collapse:collapse">${programme}</table></td></tr>
      <tr><td style="padding:22px 28px 10px;text-align:center">
        ${button(ticketUrl, "Voir et télécharger mon billet (PDF)")}
        <p style="font:12px/1.5 Arial,sans-serif;color:${B2};margin:14px 0 0">Présentez ce billet (sur téléphone ou imprimé) à votre arrivée.<br>Ce lien vous est personnel : merci de ne pas le partager.</p>
      </td></tr>`;
}

const programmeText = () => EVENTS.map((e) => `- ${e.title} : ${e.when}, ${e.where}`).join("\n");

/** E-mail destiné à l'invité */
function guestMail(event: EventKind, g: Guest, changes: Change[], token: string, siteUrl: string, placement: Placement | null): Mail {
  const name = esc(fullName(g));
  const ticketUrl = `${siteUrl}/billet/${token}`;
  const rsvpUrl = `${siteUrl}/reponse`;
  const ch = changesBlock(changes);

  if (event === "annulation") {
    return {
      subject: `Confirmation d'annulation de votre réservation - ${THEME}`,
      html: layout(`${intro(`
          <p style="${P}">Bonjour ${name},</p>
          <p style="${P}">Nous vous confirmons que votre réservation pour notre mariage, placé sous le thème « ${THEME} », a bien été annulée. Votre billet d'invitation n'est plus valable.</p>
          <p style="${P}">Nous comprenons parfaitement et vous remercions de nous avoir prévenus. Vous resterez présent(e) dans nos pensées en ce jour si précieux.</p>
          <p style="margin:0">Si vos plans venaient à changer, vous pouvez réactiver votre réservation jusqu'au ${RSVP_DEADLINE}, avec votre adresse e-mail :</p>`)}
        <tr><td style="padding:18px 28px 6px;text-align:center">${button(rsvpUrl, "Réactiver ma réservation")}</td></tr>
        ${signature}`),
      text: `Bonjour ${fullName(g)},\n\nNous vous confirmons que votre réservation pour notre mariage, placé sous le thème « ${THEME} », a bien été annulée. Votre billet d'invitation n'est plus valable.\n\nNous comprenons parfaitement et vous remercions de nous avoir prévenus. Vous resterez présent(e) dans nos pensées.\n\nSi vos plans venaient à changer, vous pouvez réactiver votre réservation jusqu'au ${RSVP_DEADLINE} : ${rsvpUrl}\n\nAvec tout notre amour,\n${COUPLE}`,
    };
  }

  if (!g.attending) {
    const updated = event === "modification";
    return {
      subject: updated ? `Votre réponse a été mise à jour - ${THEME}` : `Merci pour votre réponse - ${COUPLE}`,
      html: layout(`${intro(`
          <p style="${P}">Bonjour ${name},</p>
          <p style="${P}">${updated ? "Votre réponse a bien été mise à jour : nous avons noté que vous ne pourrez pas être présent(e)." : "Nous avons bien reçu votre réponse."} Vous nous manquerez, et vous serez présent(e) dans nos pensées en ce jour si précieux.</p>`)}
        ${ch.html}
        ${signature}`),
      text: `Bonjour ${fullName(g)},\n\n${updated ? "Votre réponse a bien été mise à jour : nous avons noté que vous ne pourrez pas être présent(e)." : "Nous avons bien reçu votre réponse."} Vous serez présent(e) dans nos pensées.\n\n${ch.text}Avec tout notre amour,\n${COUPLE}`,
    };
  }

  // Confirmation sans billet : le billet n'est envoyé qu'avec la table et les sièges
  if (event === "modification" || event === "reactivation" || !placement) {
    const lead =
      event === "reactivation"
        ? "Quelle joie de vous compter de nouveau parmi nous ! Votre réservation est réactivée."
        : "Vos modifications ont bien été enregistrées.";
    const next = placement
      ? `Votre place est réservée : ${esc(placementLabel(placement))}. Votre billet d'invitation reste disponible ci-dessous.`
      : "Votre billet d'invitation, avec votre table et votre place, vous sera envoyé par e-mail dès que nous aurons attribué les sièges.";
    return {
      subject: event === "reactivation" ? `Votre réservation est réactivée - ${THEME}` : `Votre réponse a été mise à jour - ${THEME}`,
      html: layout(`${intro(`<p style="margin:0 0 10px">Bonjour ${name},</p><p style="${P}">${lead}</p><p style="margin:0">${next}</p>`)}
        ${ch.html}
        ${placement ? `<tr><td style="padding:18px 28px 6px;text-align:center">${button(ticketUrl, "Voir mon billet")}</td></tr>` : ""}
        ${signature}`),
      text: `Bonjour ${fullName(g)},\n\n${lead}\n${placement ? `Votre place est réservée : ${placementLabel(placement)}. Votre billet : ${ticketUrl}` : "Votre billet d'invitation, avec votre table et votre place, vous sera envoyé par e-mail dès que nous aurons attribué les sièges."}\n\n${ch.text}Avec tout notre amour,\n${COUPLE}`,
    };
  }

  // Billet : envoyé après l'attribution des sièges (ou après un changement de placement)
  const couple = placement.seats.length > 1;
  const lead =
    event === "replacement"
      ? `Votre placement a été mis à jour. Voici votre billet d'invitation actualisé : merci de ne plus tenir compte du précédent.`
      : event === "renvoi"
        ? "Voici de nouveau votre billet d'invitation personnel."
        : `C'est avec une immense joie que nous vous attendons pour célébrer notre union. ${couple ? "Vos places vous sont réservées" : "Votre place vous est réservée"} : voici votre billet d'invitation personnel.`;
  const subject =
    event === "replacement" ? `Votre billet d'invitation actualisé - ${COUPLE}` : `Votre billet d'invitation - ${COUPLE}`;
  return {
    subject,
    html: layout(`${intro(`<p style="margin:0 0 10px">Bonjour ${name},</p><p style="${P}">${lead}</p><p style="margin:0">Entre amour et tradition, votre présence à nos côtés sera notre plus beau cadeau.</p>`)}
      ${ticketBlock(g, token, ticketUrl, placement)}
      ${signature}`),
    text: `Bonjour ${fullName(g)},\n\n${lead}\n\nVotre place : ${placementLabel(placement)}\nVotre billet (${places(g.guest_count)}, réf. ${reference(token)}) :\n${ticketUrl}\n\n${programmeText()}\n\nAvec tout notre amour,\n${COUPLE}`,
  };
}

/** E-mail destiné aux organisateurs */
function organizerMail(
  event: EventKind,
  g: Guest,
  changes: Change[],
  at: string | undefined,
  adminUrl: string,
  capacity: { confirmed: number; reservations: number } | null,
  placement: Placement | null,
): Mail {
  const who = fullName(g);
  const title =
    event === "modification"
      ? "Mise à jour RSVP"
      : event === "annulation"
        ? "Annulation RSVP"
        : event === "reactivation"
          ? "Réactivation RSVP"
          : "Nouvelle confirmation RSVP";
  const lead =
    event === "modification"
      ? "Un invité vient de modifier sa réponse."
      : event === "annulation"
        ? "Un invité vient d'annuler sa réservation. Ses places sont libérées."
        : event === "reactivation"
          ? "Un invité vient de réactiver sa réservation."
          : "Un invité vient de répondre à l'invitation.";
  // Réservation confirmée sans placement complet : les sièges restent à attribuer
  const present = g.attending && g.reservation_status !== "annulee";
  const awaiting = present && !placement;
  const need = seatsNeeded(g);
  const seating = !present
    ? "Aucun siège à attribuer"
    : placement
      ? placementLabel(placement)
      : `En attente d'attribution (${need} siège${need > 1 ? "s" : ""} à attribuer)`;
  const pending = awaiting
    ? "Cette réservation est en attente d'attribution de siège : le billet sera envoyé à l'invité dès que vous aurez attribué sa place dans le plan de salle."
    : "";
  const participation =
    g.reservation_status === "annulee" ? "Réservation annulée" : g.attending ? "Présent(e)" : "Absent(e)";
  const rows: [string, string][] = [
    ["Nom et prénom", who],
    ["Adresse e-mail", dash(g.email)],
    ["Numéro de téléphone", dash(g.phone_number)],
    ["Statut de participation", participation],
    ["Places demandées", String(seats(g))],
    ["Placement", seating],
    ["Relation avec le couple", dash(g.relationship)],
    // un couple choisit deux boissons, une par personne
    ...(seatsNeeded(g) === 2
      ? ([
          ["Boisson souhaitée - Personne 1", dash(g.drink_preference)],
          ["Boisson souhaitée - Personne 2", dash(g.drink_preference_2)],
        ] as [string, string][])
      : ([["Boisson souhaitée", dash(g.drink_preference)]] as [string, string][])),
    ["Message aux mariés", dash(g.message)],
    ["Date et heure", fmtDate(at)],
  ];
  const ch = changesBlock(changes);
  const cap = capacity
    ? `Places confirmées : ${capacity.confirmed} sur ${CAPACITY} · ${Math.max(CAPACITY - capacity.confirmed, 0)} disponibles · ${capacity.reservations} réservations enregistrées`
    : "";
  return {
    subject: `${title} - ${who}`,
    html: layout(`${intro(`<p style="margin:0 0 6px;font:600 17px/1.4 Arial,sans-serif">${esc(title)}</p><p style="margin:0">${lead}</p>${pending ? `<p style="margin:12px 0 0;padding:10px 14px;background:${CIEL};border-radius:12px;font:600 14px/1.5 Arial,sans-serif">${pending}</p>` : ""}`)}
      <tr><td style="padding:16px 28px 4px">${table(rows)}</td></tr>
      ${ch.html}
      ${cap ? `<tr><td style="padding:14px 28px 0;font:13px/1.5 Arial,sans-serif;color:${B2};text-align:center">${esc(cap)}</td></tr>` : ""}
      <tr><td style="padding:22px 28px 30px;text-align:center">${button(adminUrl, "Ouvrir la fiche dans l'administration")}</td></tr>`),
    text: `${title} - ${who}\n${lead}\n${pending ? `${pending}\n` : ""}\n${rows.map(([k, v]) => `${k} : ${v}`).join("\n")}\n\n${ch.text}${cap ? `${cap}\n\n` : ""}Fiche dans l'administration : ${adminUrl}`,
  };
}

/* ------------------------------------------------------------------ */
/* Traitement                                                          */
/* ------------------------------------------------------------------ */

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("MAIL_FROM");
  const gmailUser = Deno.env.get("GMAIL_USER")?.trim();
  // Google affiche le mot de passe d'application par blocs de 4 : les espaces sont retirés
  const gmailPassword = Deno.env.get("GMAIL_APP_PASSWORD")?.replace(/\s+/g, "");
  const brevoKey = Deno.env.get("BREVO_API_KEY")?.trim();
  const fromName = Deno.env.get("MAIL_FROM_NAME")?.trim() || DEFAULT_FROM_NAME;
  const fromEmail = (Deno.env.get("MAIL_FROM_EMAIL")?.trim() || DEFAULT_FROM_EMAIL).toLowerCase();
  const replyTo = Deno.env.get("MAIL_REPLY_TO")?.trim() || fromEmail;
  const organizerEmail = (Deno.env.get("ORGANIZER_EMAIL")?.trim() || fromEmail).toLowerCase();
  const siteUrl = (Deno.env.get("SITE_URL") ?? "").replace(/\/+$/, "");
  if (!url || !serviceKey || !anonKey) return json({ error: "Configuration Supabase manquante" }, 500);

  let body: { token?: string; id?: string; check?: boolean; auto?: boolean };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Requête invalide" }, 400);
  }

  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const columns =
    "id,status,guest_name,email,phone_number,drink_preference,drink_preference_2,relationship,attending,guest_count,message,ticket_token,email_status,email_attempts,reservation_status";
  let row: Row | null = null;
  let fromAdmin = false;

  /** Vérifie que l'appelant est un administrateur ; renvoie la réponse d'erreur sinon */
  const requireAdmin = async (): Promise<Response | null> => {
    const auth = req.headers.get("Authorization") ?? "";
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: auth } },
      auth: { persistSession: false },
    });
    const { data: userData } = await userClient.auth.getUser();
    const uid = userData?.user?.id;
    if (!uid) return json({ error: "Authentification requise" }, 401);
    const { data: adminRow } = await db.from("admin_users").select("user_id").eq("user_id", uid).maybeSingle();
    if (!adminRow) return json({ error: "Accès réservé aux administrateurs" }, 403);
    return null;
  };

  const useBrevo = Boolean(brevoKey);
  const useGmail = !useBrevo && Boolean(gmailUser && gmailPassword);
  const useResend = !useBrevo && !useGmail && Boolean(resendKey && from);

  if (body.check) {
    // Diagnostic réservé à l'administration : aucun e-mail n'est envoyé
    const denied = await requireAdmin();
    if (denied) return denied;
    const report: Record<string, unknown> = {
      provider: useBrevo ? "brevo" : useGmail ? "gmail" : useResend ? "resend" : null,
      siteUrl: siteUrl || null,
      sender: useBrevo ? fromEmail : useGmail ? gmailUser : useResend ? from : null,
      senderName: fromName,
      replyTo: useBrevo ? replyTo : null,
      organizer: organizerEmail,
    };
    const problems: string[] = [];
    if (!siteUrl) problems.push("Secret SITE_URL manquant");
    if (!report.provider) problems.push("Aucun service d'e-mail configuré : ajoutez le secret BREVO_API_KEY");
    if (useBrevo) {
      try {
        const res = await fetch(`${BREVO_API}/senders`, { headers: { "api-key": brevoKey as string, accept: "application/json" } });
        if (!res.ok) {
          problems.push(brevoError(res.status, await res.text(), fromEmail));
        } else {
          const list = ((await res.json()).senders ?? []) as { email: string; active: boolean }[];
          const sender = list.find((s) => s.email?.toLowerCase() === fromEmail);
          report.senderStatus = !sender ? "absent" : sender.active ? "valide" : "non_valide";
          if (!sender) problems.push(`L'adresse ${fromEmail} n'est pas enregistrée comme expéditeur dans Brevo`);
          else if (!sender.active) problems.push(`L'adresse ${fromEmail} est enregistrée dans Brevo mais pas encore validée`);
        }
      } catch (err) {
        problems.push(`Brevo injoignable : ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return json({ ok: problems.length === 0, ...report, problems });
  }

  if (body.id) {
    // Administration : l'appelant doit être un administrateur
    if (!UUID.test(body.id)) return json({ error: "Identifiant invalide" }, 400);
    const denied = await requireAdmin();
    if (denied) return denied;
    fromAdmin = true;
    const { data } = await db.from("rsvp_responses").select(columns).eq("id", body.id).maybeSingle();
    row = data as Row | null;
  } else if (body.token && UUID.test(body.token)) {
    const { data } = await db.from("rsvp_responses").select(columns).eq("ticket_token", body.token).maybeSingle();
    row = data as Row | null;
  } else {
    return json({ error: "Requête invalide" }, 400);
  }

  if (!row) return json({ error: "Inscription introuvable" }, 404);
  const current: Row = row;
  const cancelled = current.reservation_status === "annulee";

  // Placement réel de l'invité, lu au moment de l'envoi. Il n'est complet que si tous
  // ses sièges sont attribués (deux pour « M. & Mme », un sinon).
  const { data: seatRows } = await db
    .from("seating_assignments")
    .select("seat_number,table_id")
    .eq("rsvp_id", current.id)
    .order("seat_number", { ascending: true });
  const seatList = ((seatRows ?? []) as { seat_number: number; table_id: string }[]).sort((x, y) => x.seat_number - y.seat_number);
  const sameTable = seatList.every((r) => r.table_id === seatList[0].table_id);
  let tableName = "";
  if (seatList.length > 0 && sameTable) {
    const { data: tableRow } = await db.from("seating_tables").select("name").eq("id", seatList[0].table_id).maybeSingle();
    tableName = (tableRow as { name?: string } | null)?.name ?? "";
  }
  const placement: Placement | null =
    current.attending && !cancelled && tableName && seatList.length === seatsNeeded(current)
      ? { table: tableName, seats: seatList.map((r) => r.seat_number) }
      : null;

  // Notifications à traiter : en attente pour le site ; l'administration relance aussi les échecs
  const { data: listed } = await db
    .from("rsvp_notifications")
    .select("id,rsvp_id,event,audience,recipient,details,status,attempts,created_at,last_attempt_at")
    .eq("rsvp_id", current.id)
    .in("status", fromAdmin ? ["en_attente", "echec", "envoi_en_cours"] : ["en_attente"])
    .order("created_at", { ascending: true });
  let queue = ((listed ?? []) as Notification[]).filter(
    (n) => n.status !== "envoi_en_cours" || Date.now() - Date.parse(n.last_attempt_at ?? n.created_at) > STUCK_MS,
  );

  if (fromAdmin && queue.length === 0 && body.auto) {
    // Appel automatique après l'attribution des sièges : rien en attente, rien à envoyer
    return json({ status: current.email_status, skipped: "rien à envoyer" });
  }

  if (fromAdmin && queue.length === 0) {
    // Rien à relancer : l'administration demande un nouvel envoi du billet
    if (cancelled) {
      return json({ status: current.email_status, error: "Réservation annulée : aucun billet n'est envoyé tant qu'elle n'est pas réactivée" }, 409);
    }
    if (!current.email) return json({ error: "Aucune adresse e-mail pour cette inscription" }, 422);
    if (!current.attending) {
      return json({ status: current.email_status, error: "Cet invité a indiqué qu'il sera absent : aucun billet à envoyer" }, 409);
    }
    if (!placement) {
      return json({ status: current.email_status, error: "Sièges non attribués : attribuez d'abord la place de cet invité dans le plan de salle, le billet partira ensuite" }, 409);
    }
    // Premier billet de cet invité (placé avant la mise en place de l'envoi après attribution) ou renvoi
    const { data: earlier } = await db
      .from("rsvp_notifications")
      .select("id,details")
      .eq("rsvp_id", current.id)
      .eq("audience", "invite")
      .eq("status", "envoye")
      .in("event", ["placement", "replacement", "renvoi"]);
    const alreadySent = ((earlier ?? []) as { details: Notification["details"] }[]).some((e) => e.details?.placement);
    const { data: created } = await db
      .from("rsvp_notifications")
      .insert({ rsvp_id: current.id, event: alreadySent ? "renvoi" : "placement", audience: "invite", recipient: current.email, details: { guest: current, changes: [], at: new Date().toISOString(), placement } })
      .select("id,rsvp_id,event,audience,recipient,details,status,attempts,created_at,last_attempt_at")
      .single();
    if (!created) return json({ error: "Impossible d'enregistrer la demande d'envoi" }, 500);
    queue = [created as Notification];
  }

  if (queue.length === 0) return json({ status: current.email_status, skipped: "rien à envoyer" });

  const configError = !siteUrl
    ? "Service d'e-mail non configuré : secret SITE_URL manquant"
    : !(useBrevo || useGmail || useResend)
      ? "Service d'e-mail non configuré : secret BREVO_API_KEY manquant"
      : null;

  /** Envoi d'un e-mail par le service configuré ; lève une erreur lisible en cas d'échec */
  const send = async (to: string, toName: string, mail: Mail) => {
    if (useBrevo) {
      const res = await fetch(`${BREVO_API}/smtp/email`, {
        method: "POST",
        headers: { "api-key": brevoKey as string, accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          replyTo: { name: fromName, email: replyTo },
          to: [{ email: to, name: toName }],
          subject: mail.subject,
          htmlContent: mail.html,
          textContent: mail.text,
          tags: ["rsvp-mariage"],
        }),
      });
      if (!res.ok) throw new Error(brevoError(res.status, await res.text(), fromEmail));
      return;
    }
    if (useGmail) {
      try {
        const transport = nodemailer.createTransport({
          host: "smtp.gmail.com",
          port: 465,
          secure: true,
          auth: { user: gmailUser, pass: gmailPassword },
          connectionTimeout: 15000,
          socketTimeout: 20000,
        });
        await transport.sendMail({
          from: { name: fromName, address: gmailUser as string },
          to,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (/Invalid login|Username and Password not accepted|\b535\b/i.test(message)) {
          throw new Error("Gmail a refusé la connexion : vérifiez GMAIL_USER et le mot de passe d'application");
        }
        throw err;
      }
      return;
    }
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: mail.subject, html: mail.html, text: mail.text }),
    });
    if (!res.ok) throw new Error(`Envoi refusé (${res.status}) : ${await res.text()}`);
  };

  // Garde-fou contre les abus : nombre d'e-mails déjà partis pour cette inscription dans l'heure
  let sentLastHour = 0;
  if (!fromAdmin) {
    const { data: recent } = await db
      .from("rsvp_notifications")
      .select("id")
      .eq("rsvp_id", current.id)
      .eq("status", "envoye")
      .gte("sent_at", new Date(Date.now() - 3600 * 1000).toISOString());
    sentLastHour = (recent ?? []).length;
  }

  // État de la capacité, pour l'e-mail des organisateurs (une seule lecture)
  let capacity: { confirmed: number; reservations: number } | null = null;
  if (queue.some((n) => n.audience === "organisateur")) {
    const { data: all } = await db.from("rsvp_responses").select("attending,guest_count,reservation_status");
    if (all) {
      const list = all as { attending: boolean; guest_count: number; reservation_status: string | null }[];
      capacity = {
        confirmed: list.reduce((sum, r) => sum + (r.attending && r.reservation_status !== "annulee" ? r.guest_count : 0), 0),
        reservations: list.length,
      };
    }
  }

  const results: { event: string; audience: string; status: string; error?: string }[] = [];
  /** Résultat du dernier e-mail de billet ou de confirmation adressé à l'invité */
  let guestOutcome: { ok: boolean; error?: string } | null = null;

  for (const n of queue) {
    // Réservation atomique : si deux appels arrivent en même temps, un seul envoie
    const { data: claimed } = await db
      .from("rsvp_notifications")
      .update({ status: "envoi_en_cours", attempts: n.attempts + 1, last_attempt_at: new Date().toISOString() })
      .eq("id", n.id)
      .eq("attempts", n.attempts)
      // le statut n'a pas changé depuis la lecture (un billet annulé entre-temps ne part pas)
      .eq("status", n.status)
      .select("id");
    if (!claimed?.length) continue;

    const guest: Guest = { ...current, ...(n.details?.guest ?? {}) };
    const changes = n.details?.changes ?? [];
    const isTicketMail = n.audience === "invite" && TICKET_EVENTS.includes(n.event);
    let error: string | null = null;
    let subject: string | null = null;
    let recipient: string | null = n.audience === "organisateur" ? organizerEmail : (n.recipient ?? current.email);

    if (configError) error = configError;
    else if (!recipient) error = "Aucune adresse e-mail pour cette inscription";
    else if (isTicketMail && cancelled) error = "Réservation annulée entre-temps : e-mail non envoyé";
    else if (isTicketMail && !placement) error = "Sièges non attribués ou placement incomplet : billet non envoyé";
    else if (!fromAdmin && sentLastHour >= HOURLY_LIMIT) error = "Trop de notifications en peu de temps : envoi suspendu";
    else {
      try {
        const mail =
          n.audience === "organisateur"
            ? organizerMail(n.event, guest, changes, n.details?.at, `${siteUrl}/admin?fiche=${current.id}`, capacity, placement)
            : guestMail(n.event, guest, changes, current.ticket_token, siteUrl, placement);
        subject = mail.subject;
        await send(recipient, n.audience === "organisateur" ? fromName : guest.guest_name, mail);
        sentLastHour++;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        error = /^(Brevo|Gmail|Adresse|Compte|Quota|Envoi refusé)/.test(message) ? message : `Erreur d'envoi : ${message}`;
      }
    }
    recipient = recipient ?? null;

    await db
      .from("rsvp_notifications")
      .update(
        error
          ? { status: "echec", error: error.slice(0, 500), recipient, subject }
          : {
              status: "envoye",
              error: null,
              sent_at: new Date().toISOString(),
              recipient,
              subject,
              // l'historique garde le placement réellement indiqué sur le billet envoyé
              ...(isTicketMail && placement ? { details: { ...(n.details ?? {}), placement } } : {}),
            },
      )
      .eq("id", n.id);
    results.push({ event: n.event, audience: n.audience, status: error ? "echec" : "envoye", ...(error ? { error } : {}) });
    if (isTicketMail) guestOutcome = error ? { ok: false, error } : { ok: true };
  }

  // Le statut affiché dans l'administration suit le dernier e-mail adressé à l'invité
  if (guestOutcome) {
    await db
      .from("rsvp_responses")
      .update(
        guestOutcome.ok
          ? { email_status: "envoye", email_sent_at: new Date().toISOString(), email_error: null, email_attempts: current.email_attempts + 1, email_last_attempt_at: new Date().toISOString() }
          : { email_status: "echec", email_error: (guestOutcome.error ?? "").slice(0, 500), email_attempts: current.email_attempts + 1, email_last_attempt_at: new Date().toISOString() },
      )
      .eq("id", current.id);
  }

  if (results.length === 0) return json({ status: current.email_status, skipped: "envoi déjà en cours" });
  const failed = results.filter((r) => r.status === "echec");
  // ticket : résultat du billet adressé à l'invité pendant cet appel (null si aucun billet à envoyer)
  const ticket = guestOutcome ? ((guestOutcome as { ok: boolean }).ok ? "envoye" : "echec") : null;
  if (failed.length === 0) return json({ status: "envoye", ticket, results });
  return json({ status: "echec", ticket, error: failed[0].error, results }, configError ? 500 : 502);
});
