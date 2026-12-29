#!/usr/bin/env node
// =====================================================================
// Exécution automatique des migrations Supabase.
//
// Ce script ne réinvente pas un système de migration : il pilote le CLI
// officiel Supabase (supabase db push / migration list / migration repair)
// et sa table de suivi supabase_migrations.schema_migrations. Il ajoute
// autour les vérifications, la sauvegarde et le rapport.
//
//   npm run db:migrate            applique toutes les migrations en attente
//   npm run db:migrate -- --dry-run   montre ce qui serait appliqué, sans rien modifier
//   npm run db:status             état de chaque migration
//   npm run db:baseline           (une seule fois) enregistre dans le suivi les
//                                 migrations déjà appliquées à la main
//
// Options : --local (base locale du CLI), --no-backup, --dry-run
//
// Accès à la base (variables d'environnement, jamais dans le code) :
//   SUPABASE_PROJECT_REF   référence du projet (sinon : projet lié par "supabase link")
//   SUPABASE_ACCESS_TOKEN  jeton d'accès (CI / production) ; en local, "supabase login" suffit
//   SUPABASE_DB_PASSWORD   facultatif : mot de passe de la base
//   SUPABASE_DB_URL        à la place du projet : URL Postgres complète (base auto-hébergée)
// Un fichier .env.migrations (ignoré par Git) peut contenir ces variables.
// =====================================================================
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIGRATIONS_DIR = path.join(ROOT, "supabase", "migrations");
const BASELINE_FILE = path.join(ROOT, "supabase", "migrations.baseline.json");
const BACKUP_DIR = path.join(ROOT, "backups");
/** Version majeure du CLI officiel utilisée (les sorties JSON lues ici en dépendent) */
const CLI_PACKAGE = "supabase@3";

class Stop extends Error {}
const stop = (message) => {
  throw new Stop(message);
};
const say = (line = "") => console.log(line);
const title = (text) => say(`\n== ${text}`);

/* ------------------------------------------------------------------ */
/* Configuration                                                       */
/* ------------------------------------------------------------------ */

/** Charge .env.migrations s'il existe, sans écraser l'environnement déjà défini */
function loadEnvFile() {
  const file = path.join(ROOT, ".env.migrations");
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim().replace(/^(['"])(.*)\1$/, "$2");
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

const args = process.argv.slice(2);
const command = args.find((a) => !a.startsWith("-")) ?? "up";
const flags = new Set(args.filter((a) => a.startsWith("-")));
const DRY_RUN = flags.has("--dry-run");
const LOCAL = flags.has("--local");
const NO_BACKUP = flags.has("--no-backup");

/** Cible : base locale du CLI, URL Postgres, ou projet Supabase hébergé */
function resolveTarget() {
  if (LOCAL) return { kind: "local", label: "base locale du CLI Supabase", cliArgs: [] };
  const url = process.env.SUPABASE_DB_URL?.trim();
  if (url) {
    let host = "base Postgres";
    try {
      const u = new URL(url);
      host = `${u.hostname}${u.port ? `:${u.port}` : ""}`;
    } catch {
      stop("SUPABASE_DB_URL n'est pas une URL Postgres valide (attendu : postgresql://utilisateur:motdepasse@hote:port/base).");
    }
    return { kind: "url", label: `base Postgres ${host}`, cliArgs: [`--remote=${url}`], secret: url };
  }
  let ref = process.env.SUPABASE_PROJECT_REF?.trim();
  if (!ref) {
    // projet lié sur ce poste par "supabase link" (fichier local, non versionné)
    try {
      ref = JSON.parse(fs.readFileSync(path.join(ROOT, "supabase", ".temp", "linked-project.json"), "utf8")).ref;
    } catch {
      /* pas de projet lié */
    }
  }
  if (!ref) {
    stop(
      "Aucune base cible. Définissez SUPABASE_PROJECT_REF (référence du projet Supabase) ou SUPABASE_DB_URL,\n" +
        "dans l'environnement ou dans un fichier .env.migrations, ou utilisez --local pour la base locale.",
    );
  }
  if (!/^[a-z0-9]{15,30}$/.test(ref)) stop(`SUPABASE_PROJECT_REF invalide : « ${ref} ».`);
  return { kind: "project", label: `projet Supabase ${ref}`, cliArgs: [`--remote=${ref}`] };
}

/* ------------------------------------------------------------------ */
/* Appel du CLI officiel                                               */
/* ------------------------------------------------------------------ */

/** Commande qui lance le CLI : SUPABASE_CLI si défini, sinon npx avec la version prévue */
function cliLauncher() {
  const custom = process.env.SUPABASE_CLI?.trim();
  if (custom) {
    const parts = custom.split(/\s+/);
    if (parts[0] === "node") return { file: process.execPath, prefix: parts.slice(1), shell: false };
    return { file: parts[0], prefix: parts.slice(1), shell: process.platform === "win32" && !/\.exe$/i.test(parts[0]) };
  }
  // npx sans passer par un interpréteur de commandes : les arguments (URL, SQL) ne sont jamais réinterprétés
  const nodeDir = path.dirname(process.execPath);
  const candidates = [
    path.join(nodeDir, "node_modules", "npm", "bin", "npx-cli.js"),
    path.join(nodeDir, "..", "lib", "node_modules", "npm", "bin", "npx-cli.js"),
  ];
  const npx = candidates.find((c) => fs.existsSync(c));
  if (npx) return { file: process.execPath, prefix: [npx, "--yes", CLI_PACKAGE], shell: false };
  return { file: "npx", prefix: ["--yes", CLI_PACKAGE], shell: process.platform === "win32" };
}

let launcher;
let target;
// Les confirmations sont données explicitement par ce script, commande par commande
const { SUPABASE_YES: _ignored, ...childEnv } = process.env;
/** Retire de tout texte affiché les valeurs sensibles (URL de connexion, jeton, mot de passe) */
function redact(text) {
  let out = String(text ?? "");
  for (const secret of [target?.secret, process.env.SUPABASE_ACCESS_TOKEN, process.env.SUPABASE_DB_PASSWORD]) {
    if (secret && secret.length > 3) out = out.split(secret).join("***");
  }
  return out.replace(/(postgres(?:ql)?:\/\/[^:\s/]+):[^@\s]+@/g, "$1:***@");
}

/** Dernier objet JSON présent dans une sortie du CLI */
function lastJson(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].startsWith("{")) continue;
    for (let j = lines.length; j > i; j--) {
      try {
        return JSON.parse(lines.slice(i, j).join("\n"));
      } catch {
        /* essai suivant */
      }
    }
  }
  // objet JSON sur plusieurs lignes commençant plus haut
  const start = String(text ?? "").indexOf("{");
  if (start >= 0) {
    try {
      return JSON.parse(String(text).slice(start));
    } catch {
      /* pas de JSON */
    }
  }
  return null;
}

/** Lance une commande du CLI et renvoie son résultat JSON ; lève une erreur lisible en cas d'échec */
function cli(cliCommand, { what, live = false } = {}) {
  launcher ??= cliLauncher();
  const full = [...launcher.prefix, ...cliCommand, ...target.cliArgs, "--output-format", "json"];
  const options = { cwd: ROOT, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, env: childEnv };
  const quote = (a) => (/[\s&|<>^"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
  const run = launcher.shell
    ? spawnSync([launcher.file, ...full].map(quote).join(" "), { ...options, shell: true })
    : spawnSync(launcher.file, full, options);
  if (run.error) {
    stop(`Impossible de lancer le CLI Supabase (${run.error.message}). Vérifiez que Node.js et npm sont installés, ou définissez SUPABASE_CLI.`);
  }
  if (live && run.stderr) {
    for (const line of redact(run.stderr).split(/\r?\n/)) if (/Applying migration|Skipping|Repaired/i.test(line)) say(`   ${line.trim()}`);
  }
  const json = lastJson(run.stdout) ?? lastJson(run.stderr);
  if (run.status !== 0 || json?._tag === "Error") {
    const detail = json?.error?.message ?? (run.stderr || run.stdout || "").trim().split(/\r?\n/).slice(-6).join("\n");
    const error = new Stop(`${what ?? "Commande Supabase"} : échec.\n${redact(shorten(detail))}${hint(detail)}`);
    error.cli = json?.error ?? null;
    throw error;
  }
  if (!json) stop(`${what ?? "Commande Supabase"} : réponse inattendue du CLI.\n${redact((run.stdout || run.stderr || "").slice(-600))}`);
  return json;
}

/** Garde l'erreur et le début de l'instruction SQL fautive (une instruction peut faire des centaines de lignes) */
function shorten(detail) {
  const lines = String(detail ?? "").split(/\r?\n/).filter((l) => l.trim() && !/^\s*--/.test(l));
  return lines.length > 10 ? `${lines.slice(0, 10).join("\n")}\n   [...] (${lines.length - 10} lignes de plus)` : lines.join("\n");
}

/** Conseil associé aux erreurs d'accès les plus courantes */
function hint(detail) {
  const d = String(detail ?? "");
  if (/access token|not logged in|Unauthorized|401|login/i.test(d)) {
    return "\n-> Connectez le CLI (npx supabase login) ou définissez SUPABASE_ACCESS_TOKEN.";
  }
  if (/password authentication failed|SASL/i.test(d)) return "\n-> Mot de passe de base incorrect : vérifiez SUPABASE_DB_PASSWORD ou SUPABASE_DB_URL.";
  if (/ECONNREFUSED|ENOTFOUND|timeout|failed to connect/i.test(d)) return "\n-> Base injoignable : vérifiez la connexion réseau et la cible.";
  if (/docker/i.test(d)) return "\n-> La base locale du CLI demande Docker (npx supabase start).";
  return "";
}

/** Requête en lecture seule (transaction read-only côté CLI) ; le SQL passe par un fichier temporaire */
function query(sql, what) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "migrate-")), "query.sql");
  fs.writeFileSync(file, sql, "utf8");
  try {
    return cli(["db", "query", "--read-only", "--file", file], { what }).rows ?? [];
  } finally {
    fs.rmSync(path.dirname(file), { recursive: true, force: true });
  }
}

/* ------------------------------------------------------------------ */
/* Lecture des migrations                                              */
/* ------------------------------------------------------------------ */

/** Fichiers de migration du projet, validés et triés dans l'ordre d'exécution */
function localMigrations() {
  if (!fs.existsSync(MIGRATIONS_DIR)) stop(`Dossier des migrations introuvable : ${path.relative(ROOT, MIGRATIONS_DIR)}`);
  const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => fs.statSync(path.join(MIGRATIONS_DIR, f)).isFile());
  const problems = [];
  const list = [];
  for (const file of files) {
    const m = /^(\d+)_([A-Za-z0-9_-]+)\.sql$/.exec(file);
    if (!m) {
      problems.push(`« ${file} » : nom invalide (attendu : <numéro>_<nom>.sql, par exemple 00012_ma_migration.sql). Le CLI l'ignorerait.`);
      continue;
    }
    if (!fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8").trim()) problems.push(`« ${file} » est vide.`);
    list.push({ version: m[1], name: m[2], file });
  }
  const seen = new Map();
  for (const mig of list) {
    if (seen.has(mig.version)) problems.push(`Numéro ${mig.version} utilisé deux fois : « ${seen.get(mig.version)} » et « ${mig.file} ».`);
    seen.set(mig.version, mig.file);
  }
  // L'ordre d'exécution du CLI suit le texte du numéro : tous les numéros doivent avoir la même longueur
  const widths = new Set(list.map((mig) => mig.version.length));
  if (widths.size > 1) problems.push(`Les numéros de migration n'ont pas tous la même longueur (${[...widths].join(", ")} chiffres) : l'ordre d'exécution serait ambigu.`);
  if (problems.length) stop(`Migrations locales incohérentes :\n - ${problems.join("\n - ")}`);
  return list.sort((a, b) => (a.version < b.version ? -1 : 1));
}

/** Contrôles de présence des migrations historiques (reprise d'une base existante) */
function baselineProbes() {
  if (!fs.existsSync(BASELINE_FILE)) return {};
  try {
    const all = JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8"));
    return Object.fromEntries(Object.entries(all).filter(([k, v]) => /^\d+$/.test(k) && typeof v === "string"));
  } catch (err) {
    stop(`Fichier ${path.relative(ROOT, BASELINE_FILE)} illisible : ${err.message}`);
  }
}

/** État de la base : migrations enregistrées dans le suivi, et migrations déjà présentes sans y figurer */
function inspect(local) {
  const listed = cli(["migration", "list"], { what: "Lecture du suivi des migrations" }).migrations ?? [];
  const applied = new Set(listed.filter((m) => m.remote).map((m) => m.remote));
  const unknown = [...applied].filter((v) => !local.some((m) => m.version === v)).sort();

  // Vérification de l'état réel avant toute modification (lecture seule)
  const probes = baselineProbes();
  const toProbe = local.filter((m) => probes[m.version]);
  const present = new Set();
  if (toProbe.length) {
    const sql = `select ${toProbe.map((m) => `(${probes[m.version]}) as "v${m.version}"`).join(",\n       ")};`;
    const row = query(sql, "Vérification de l'état de la base")[0] ?? {};
    for (const m of toProbe) if (row[`v${m.version}`] === true) present.add(m.version);
  }
  return { applied, unknown, present, probed: new Set(toProbe.map((m) => m.version)) };
}

const label = (m) => `${m.version}  ${m.name}`;

/* ------------------------------------------------------------------ */
/* Sauvegarde                                                          */
/* ------------------------------------------------------------------ */

/**
 * Copie des données du schéma public (un fichier JSON par table) avant d'appliquer des
 * migrations. Le schéma lui-même se reconstruit à partir des fichiers de migration.
 */
function backup(pending) {
  const tables = query(
    "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name;",
    "Sauvegarde : liste des tables",
  ).map((r) => r.table_name);
  if (tables.length === 0) {
    say("   Base vide : rien à sauvegarder.");
    return null;
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const dir = path.join(BACKUP_DIR, `${stamp}_avant_${pending[0].version}`);
  fs.mkdirSync(dir, { recursive: true });
  let total = 0;
  for (const table of tables) {
    const rows = query(`select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) as lignes from public."${table.replace(/"/g, '""')}" t;`, `Sauvegarde de la table ${table}`);
    const data = rows[0]?.lignes ?? [];
    const list = typeof data === "string" ? JSON.parse(data) : data;
    fs.writeFileSync(path.join(dir, `${table}.json`), JSON.stringify(list, null, 1), "utf8");
    total += list.length;
    say(`   ${table} : ${list.length} ligne(s)`);
  }
  fs.writeFileSync(
    path.join(dir, "LISEZMOI.txt"),
    `Sauvegarde des données du schéma public, prise le ${new Date().toISOString()} sur ${target.label},\n` +
      `avant d'appliquer : ${pending.map((m) => m.file).join(", ")}.\n` +
      "Un fichier JSON par table. Contient des données personnelles : ne pas partager ni versionner.\n",
    "utf8",
  );
  say(`   ${tables.length} table(s), ${total} ligne(s) -> ${path.relative(ROOT, dir)}`);
  return dir;
}

/* ------------------------------------------------------------------ */
/* Commandes                                                           */
/* ------------------------------------------------------------------ */

function report(local, state) {
  for (const m of local) {
    const mark = state.applied.has(m.version)
      ? "appliquée            "
      : state.present.has(m.version)
        ? "présente, non suivie "
        : "en attente           ";
    say(`   ${mark} ${label(m)}`);
  }
  for (const v of state.unknown) say(`   suivie, fichier absent  ${v}`);
}

/** Contrôles communs : arrêt si l'état de la base ne permet pas d'appliquer sans risque */
function checkConsistency(local, state) {
  if (state.unknown.length) {
    stop(
      `Le suivi de la base contient des migrations absentes du projet : ${state.unknown.join(", ")}.\n` +
        "Récupérez les fichiers manquants (git pull) avant de continuer. Rien n'a été modifié.",
    );
  }
  const pending = local.filter((m) => !state.applied.has(m.version));
  const untracked = pending.filter((m) => state.present.has(m.version));
  if (untracked.length) {
    stop(
      `Ces migrations sont déjà présentes dans la base mais absentes du suivi :\n${untracked.map((m) => `   ${label(m)}`).join("\n")}\n` +
        "Les rejouer pourrait échouer ou abîmer la base. Enregistrez-les d'abord dans le suivi avec : npm run db:baseline\n" +
        "Rien n'a été modifié.",
    );
  }
  const lastApplied = [...state.applied].sort().pop();
  const late = lastApplied ? pending.filter((m) => m.version < lastApplied) : [];
  if (late.length) {
    stop(
      `Migrations en attente plus anciennes que la dernière appliquée (${lastApplied}) :\n${late.map((m) => `   ${label(m)}`).join("\n")}\n` +
        "L'ordre des migrations ne serait pas respecté. Renumérotez ces fichiers après la dernière migration appliquée. Rien n'a été modifié.",
    );
  }
  return pending;
}

function summary(lines) {
  title("Résumé");
  for (const [name, value] of lines) say(`   ${name.padEnd(22)} ${value}`);
}

function cmdStatus() {
  const local = localMigrations();
  title(`État des migrations (${target.label})`);
  const state = inspect(local);
  report(local, state);
  const pending = local.filter((m) => !state.applied.has(m.version));
  summary([
    ["Migrations détectées", local.length],
    ["Déjà appliquées", local.filter((m) => state.applied.has(m.version)).length],
    ["Présentes, non suivies", pending.filter((m) => state.present.has(m.version)).length],
    ["En attente", pending.filter((m) => !state.present.has(m.version)).length],
  ]);
  if (pending.some((m) => state.present.has(m.version))) say("\n-> Lancez une fois : npm run db:baseline");
  else if (pending.length) say("\n-> Pour les appliquer : npm run db:migrate");
}

function cmdBaseline() {
  const local = localMigrations();
  title(`Reprise d'une base existante (${target.label})`);
  const state = inspect(local);
  if (state.unknown.length) checkConsistency(local, state);
  report(local, state);

  // Seul un début continu de migrations vérifiées présentes peut être enregistré
  const toMark = [];
  let gap = null;
  for (const m of local) {
    if (state.applied.has(m.version)) continue;
    if (state.present.has(m.version)) {
      if (gap) {
        stop(
          `Incohérence : ${label(m)} est présente dans la base alors que ${label(gap)} ne l'est pas.\n` +
            "Vérifiez la base à la main avant de continuer. Rien n'a été modifié.",
        );
      }
      toMark.push(m);
    } else gap ??= m;
  }
  if (toMark.length === 0) {
    say("\nRien à enregistrer : le suivi correspond déjà à la base.");
    return;
  }
  title(DRY_RUN ? "Migrations qui seraient enregistrées comme appliquées (simulation)" : "Enregistrement dans le suivi (aucune migration n'est exécutée)");
  for (const m of toMark) say(`   ${label(m)}`);
  if (DRY_RUN) return;
  cli(["migration", "repair", "--status", "applied", ...toMark.map((m) => m.version), "--yes"], { what: "Enregistrement dans le suivi" });
  const after = inspect(local);
  const missing = toMark.filter((m) => !after.applied.has(m.version));
  if (missing.length) stop(`Le suivi n'a pas été mis à jour pour : ${missing.map((m) => m.version).join(", ")}.`);
  const pending = local.filter((m) => !after.applied.has(m.version));
  summary([
    ["Enregistrées", toMark.length],
    ["En attente", pending.length],
  ]);
  if (pending.length) say("\n-> Pour appliquer les migrations en attente : npm run db:migrate");
}

function cmdUp() {
  const local = localMigrations();
  title(`Migrations détectées (${local.length})`);
  for (const m of local) say(`   ${label(m)}`);

  title(`Vérification de l'état de la base (${target.label})`);
  const state = inspect(local);
  report(local, state);
  const pending = checkConsistency(local, state);
  const already = local.length - pending.length;

  if (pending.length === 0) {
    summary([
      ["Migrations détectées", local.length],
      ["Déjà appliquées", already],
      ["Exécutées", 0],
      ["En échec", 0],
    ]);
    say("\nLa base est à jour : aucune migration à appliquer.");
    return;
  }

  // Le CLI officiel doit prévoir exactement les mêmes migrations, dans le même ordre
  const plan = cli(["db", "push", "--dry-run"], { what: "Préparation (simulation du CLI)" }).migrations ?? [];
  const expected = pending.map((m) => m.file);
  if (plan.join("|") !== expected.join("|")) {
    stop(`Le CLI prévoit d'appliquer [${plan.join(", ")}] alors que le script attend [${expected.join(", ")}]. Par prudence, rien n'a été modifié.`);
  }

  title(`Migrations en attente (${pending.length})`);
  for (const m of pending) say(`   ${label(m)}`);
  if (DRY_RUN) {
    say("\nSimulation (--dry-run) : rien n'a été modifié.");
    return;
  }

  let backupDir = null;
  if (NO_BACKUP) say("\nSauvegarde ignorée (--no-backup).");
  else {
    title("Sauvegarde des données avant modification");
    backupDir = backup(pending);
  }

  title("Exécution");
  let failure = null;
  try {
    cli(["db", "push", "--yes"], { what: "Application des migrations", live: true });
  } catch (err) {
    if (!(err instanceof Stop)) throw err;
    failure = err;
  }

  // Bilan d'après le suivi réel de la base, pas d'après ce que le script suppose
  let after = null;
  try {
    after = inspect(local);
  } catch {
    /* la base ne répond plus : le bilan se limite à l'erreur */
  }
  const done = after ? pending.filter((m) => after.applied.has(m.version)) : [];
  const failed = failure && after ? pending.find((m) => !after.applied.has(m.version)) : null;
  const skipped = failed ? pending.filter((m) => !after.applied.has(m.version) && m !== failed) : [];

  title("Rapport");
  for (const m of done) say(`   exécutée      ${label(m)}`);
  if (failed) say(`   EN ÉCHEC      ${label(failed)}`);
  for (const m of skipped) say(`   non exécutée  ${label(m)}`);
  summary([
    ["Migrations détectées", local.length],
    ["Déjà appliquées", already],
    ["Exécutées", done.length],
    ["En échec", failed ? 1 : 0],
    ["Non exécutées", skipped.length],
    ...(backupDir ? [["Sauvegarde", path.relative(ROOT, backupDir)]] : []),
  ]);

  if (failure) {
    say(`\n${failure.message}`);
    say(
      "\nLe processus est interrompu. La migration en échec a été annulée en entier (elle s'exécute dans une transaction) :\n" +
        "la base reste dans l'état de la dernière migration réussie. Corrigez le fichier puis relancez npm run db:migrate.",
    );
    process.exitCode = 1;
    return;
  }
  if (after && done.length !== pending.length) {
    stop("Le CLI n'a signalé aucune erreur, mais le suivi ne contient pas toutes les migrations attendues. Vérifiez avec : npm run db:status");
  }
  say("\nToutes les migrations en attente ont été appliquées.");
}

/* ------------------------------------------------------------------ */

try {
  loadEnvFile();
  if (flags.has("--help") || flags.has("-h") || command === "help") {
    say("Usage : node scripts/migrate.mjs [up|status|baseline] [--dry-run] [--no-backup] [--local]");
    say("  up        applique les migrations en attente (par défaut)");
    say("  status    affiche l'état de chaque migration");
    say("  baseline  enregistre dans le suivi les migrations déjà appliquées à la main (une seule fois)");
  } else {
    target = resolveTarget();
    if (command === "up") cmdUp();
    else if (command === "status") cmdStatus();
    else if (command === "baseline") cmdBaseline();
    else stop(`Commande inconnue : « ${command} ». Commandes : up, status, baseline.`);
  }
} catch (err) {
  if (err instanceof Stop) {
    console.error(`\nARRÊT : ${redact(err.message)}`);
    process.exitCode = 1;
  } else throw err;
}
