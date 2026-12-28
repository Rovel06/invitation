// Supabase Edge Function : envoi du billet d'invitation par e-mail.
//
// Appels acceptés (POST, JSON) :
//   { token: "<ticket_token>" }  -> appelé par le site juste après un RSVP
//   { id: "<rsvp id>" }          -> renvoi depuis l'administration (JWT admin requis)
//   { check: true }              -> diagnostic de la configuration (JWT admin requis)
//
// Secrets à définir (Edge Functions > Secrets) :
//   SITE_URL            adresse publique du site, ex. "https://votre-site.vercel.app"
//   Envoi par Brevo (prioritaire) :
//     BREVO_API_KEY       clé API Brevo (commence par "xkeysib-")
//     MAIL_FROM_EMAIL     adresse d'expédition validée dans Brevo (facultatif, voir DEFAULT_FROM_EMAIL)
//     MAIL_FROM_NAME      nom affiché (facultatif, voir DEFAULT_FROM_NAME)
//     MAIL_REPLY_TO       adresse de réponse (facultatif, par défaut l'adresse d'expédition)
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
/** Délai minimal entre deux envois déclenchés par le site public */
const PUBLIC_COOLDOWN_MS = 2 * 60 * 1000;
/** Nombre maximal d'envois déclenchés par le site public pour une inscription */
const PUBLIC_MAX_ATTEMPTS = 6;

// Informations de l'événement (identiques à celles du site : src/components/wedding/eventData.ts)
const COUPLE = "Ariane Dora & Ghislain";
const THEME = "Amour et Tradition";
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

type Row = {
  id: string;
  status: string | null;
  guest_name: string;
  email: string | null;
  attending: boolean;
  guest_count: number;
  ticket_token: string;
  email_status: string;
  email_attempts: number;
  email_last_attempt_at: string | null;
  reservation_status?: string | null;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

function reference(token: string) {
  return token.replace(/-/g, "").slice(0, 8).toUpperCase();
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

function buildEmail(row: Row, ticketUrl: string) {
  const name = esc(`${row.status ? `${row.status} ` : ""}${row.guest_name}`);
  const navy = "#18264E";
  const b1 = "#0644A7";
  const b2 = "#2375B1";
  const ciel = "#EAF5FC";
  const gold = "#C9A13B";
  const red = "#D7263D";

  const header = `
    <tr><td style="background:${navy};padding:36px 24px;text-align:center;border-radius:20px 20px 0 0">
      <div style="font:600 11px/1 Arial,sans-serif;letter-spacing:4px;color:#A0CFED;text-transform:uppercase">${THEME}</div>
      <div style="font:italic 34px/1.2 Georgia,'Times New Roman',serif;color:#ffffff;margin-top:14px">${COUPLE}</div>
      <div style="font:600 11px/1 Arial,sans-serif;letter-spacing:3px;color:${gold};margin-top:14px">26 JUIN &amp; 3 JUILLET 2027 · DSCHANG &amp; YAOUNDÉ</div>
    </td></tr>`;

  if (!row.attending) {
    const html = `<!doctype html><html lang="fr"><body style="margin:0;background:${ciel};padding:24px 12px">
      <table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#fff;border-radius:20px;border-collapse:separate">
        ${header}
        <tr><td style="padding:32px 28px;font:15px/1.6 Arial,sans-serif;color:${b1};text-align:center">
          <p style="margin:0 0 12px">Bonjour ${name},</p>
          <p style="margin:0 0 12px">Nous avons bien reçu votre réponse. Vous nous manquerez, et vous serez présent(e) dans nos pensées en ce jour si précieux.</p>
          <p style="margin:18px 0 0;font:italic 20px Georgia,serif;color:${b2}">Avec tout notre amour <span style="color:${red}">&#10084;</span></p>
        </td></tr>
      </table></body></html>`;
    return {
      subject: `Merci pour votre réponse - ${COUPLE}`,
      html,
      text: `Bonjour ${row.guest_name},\n\nNous avons bien reçu votre réponse. Vous serez présent(e) dans nos pensées.\n\nAvec tout notre amour,\n${COUPLE}`,
    };
  }

  const rows = EVENTS.map(
    (e) => `<tr>
      <td style="padding:10px 0;border-bottom:1px solid #D6ECFA;font:600 14px/1.4 Arial,sans-serif;color:${b1}">${e.title}
        <div style="font:13px/1.4 Arial,sans-serif;color:${b2}">${e.where}</div></td>
      <td style="padding:10px 0;border-bottom:1px solid #D6ECFA;font:13px/1.4 Arial,sans-serif;color:${b2};text-align:right;white-space:nowrap">${e.when}</td>
    </tr>`,
  ).join("");

  const html = `<!doctype html><html lang="fr"><body style="margin:0;background:${ciel};padding:24px 12px">
    <table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#fff;border-radius:20px;border-collapse:separate">
      ${header}
      <tr><td style="padding:30px 28px 8px;font:15px/1.6 Arial,sans-serif;color:${b1};text-align:center">
        <p style="margin:0 0 10px">Bonjour ${name},</p>
        <p style="margin:0">Merci d'avoir confirmé votre présence ! Voici votre billet d'invitation personnel.</p>
      </td></tr>
      <tr><td style="padding:18px 28px">
        <table role="presentation" width="100%" style="border:1px solid #A0CFED;border-radius:16px;border-collapse:separate;background:${ciel}">
          <tr><td style="padding:20px 22px;text-align:center">
            <div style="font:600 10px/1 Arial,sans-serif;letter-spacing:3px;color:${b2};text-transform:uppercase">Billet d'invitation</div>
            <div style="font:italic 26px/1.3 Georgia,serif;color:${b1};margin-top:10px">${name}</div>
            <div style="font:13px/1.5 Arial,sans-serif;color:${b2};margin-top:6px">${row.guest_count} personne${row.guest_count > 1 ? "s" : ""} · Réf. ${reference(row.ticket_token)}</div>
          </td></tr>
        </table>
      </td></tr>
      <tr><td style="padding:4px 28px 8px"><table role="presentation" width="100%" style="border-collapse:collapse">${rows}</table></td></tr>
      <tr><td style="padding:22px 28px 10px;text-align:center">
        <a href="${ticketUrl}" style="display:inline-block;background:${navy};color:#fff;text-decoration:none;font:600 14px Arial,sans-serif;padding:14px 26px;border-radius:999px">Voir et télécharger mon billet (PDF)</a>
        <p style="font:12px/1.5 Arial,sans-serif;color:${b2};margin:14px 0 0">Présentez ce billet (sur téléphone ou imprimé) à votre arrivée.<br>Ce lien vous est personnel : merci de ne pas le partager.</p>
      </td></tr>
      <tr><td style="padding:18px 28px 30px;text-align:center;font:italic 18px Georgia,serif;color:${b2}">Avec tout notre amour <span style="color:${red}">&#10084;</span></td></tr>
    </table></body></html>`;

  return {
    subject: `Votre billet d'invitation - ${COUPLE}`,
    html,
    text: `Bonjour ${row.guest_name},\n\nMerci d'avoir confirmé votre présence ! Votre billet d'invitation (${row.guest_count} personne(s), réf. ${reference(row.ticket_token)}) :\n${ticketUrl}\n\n${EVENTS.map((e) => `- ${e.title} : ${e.when}, ${e.where}`).join("\n")}\n\nAvec tout notre amour,\n${COUPLE}`,
  };
}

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
  const siteUrl = (Deno.env.get("SITE_URL") ?? "").replace(/\/+$/, "");
  if (!url || !serviceKey || !anonKey) return json({ error: "Configuration Supabase manquante" }, 500);

  let body: { token?: string; id?: string; check?: boolean };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Requête invalide" }, 400);
  }

  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const columns =
    "id,status,guest_name,email,attending,guest_count,ticket_token,email_status,email_attempts,email_last_attempt_at,reservation_status";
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
    // Renvoi depuis l'administration : l'appelant doit être un administrateur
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
  if (!row.email) return json({ error: "Aucune adresse e-mail pour cette inscription" }, 422);
  // Réservation annulée : aucun billet ne part tant qu'elle n'est pas réactivée
  if (row.reservation_status === "annulee") {
    return json({ status: row.email_status, skipped: "annulée", error: "Réservation annulée : aucun billet n'est envoyé tant qu'elle n'est pas réactivée" }, 409);
  }

  // Protection anti-abus pour les appels publics
  if (!fromAdmin) {
    // Déjà envoyé : seul un renvoi depuis l'administration peut le réexpédier
    // (une nouvelle réponse au formulaire remet le statut à "en_attente")
    if (row.email_status === "envoye") return json({ status: "envoye", skipped: "déjà envoyé" });
    const last = row.email_last_attempt_at ? Date.parse(row.email_last_attempt_at) : 0;
    if (Date.now() - last < PUBLIC_COOLDOWN_MS && row.email_status !== "en_attente") {
      return json({ status: row.email_status, skipped: "délai" });
    }
    if (row.email_attempts >= PUBLIC_MAX_ATTEMPTS) {
      return json({ error: "Nombre maximal d'envois atteint" }, 429);
    }
  }

  const fail = async (message: string, code = 502) => {
    await db
      .from("rsvp_responses")
      .update({ email_status: "echec", email_error: message.slice(0, 500) })
      .eq("id", row!.id);
    return json({ status: "echec", error: message }, code);
  };

  // Réservation atomique de l'envoi : si deux appels arrivent en même temps
  // (double clic, deux onglets), un seul passe et l'autre est ignoré.
  const { data: claimed } = await db
    .from("rsvp_responses")
    .update({
      email_status: "envoi_en_cours",
      email_attempts: row.email_attempts + 1,
      email_last_attempt_at: new Date().toISOString(),
    })
    .eq("id", row.id)
    .eq("email_attempts", row.email_attempts)
    .select("id");
  if (!claimed?.length) return json({ status: "envoi_en_cours", skipped: "envoi déjà en cours" });

  if (!siteUrl || !(useBrevo || useGmail || useResend)) {
    return fail("Service d'e-mail non configuré : secrets SITE_URL et BREVO_API_KEY requis", 500);
  }

  const mail = buildEmail(row, `${siteUrl}/billet/${row.ticket_token}`);
  try {
    if (useBrevo) {
      const res = await fetch(`${BREVO_API}/smtp/email`, {
        method: "POST",
        headers: { "api-key": brevoKey as string, accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          replyTo: { name: fromName, email: replyTo },
          to: [{ email: row.email, name: row.guest_name }],
          subject: mail.subject,
          htmlContent: mail.html,
          textContent: mail.text,
          tags: ["billet-mariage"],
        }),
      });
      if (!res.ok) return fail(brevoError(res.status, await res.text(), fromEmail));
    } else if (useGmail) {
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
        to: row.email,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      });
    } else {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [row.email], subject: mail.subject, html: mail.html, text: mail.text }),
      });
      if (!res.ok) {
        const detail = await res.text();
        return fail(`Envoi refusé (${res.status}) : ${detail}`);
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/Invalid login|Username and Password not accepted|\b535\b/i.test(message)) {
      return fail("Gmail a refusé la connexion : vérifiez GMAIL_USER et le mot de passe d'application");
    }
    return fail(`Erreur d'envoi : ${message}`);
  }

  await db
    .from("rsvp_responses")
    .update({ email_status: "envoye", email_sent_at: new Date().toISOString(), email_error: null })
    .eq("id", row.id);

  return json({ status: "envoye" });
});
