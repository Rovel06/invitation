import { useEffect, useRef, useState } from "react";
import { Film, Loader2, LogOut, Trash2, Upload } from "lucide-react";
import { supabase } from "@/db/supabase";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  VIDEO_MAX_BYTES,
  VIDEO_RECOMMENDED_BYTES,
  type VideoSource,
  videoFormatOf,
} from "@/hooks/useBackgroundVideo";

interface Props {
  sources: VideoSource[];
  upload: (files: File[]) => Promise<void>;
  remove: () => Promise<void>;
}

interface Pending {
  files: File[];
  previewUrl: string;
  info: string;
  warning: string;
}

const NIGHT_BTN =
  "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-md transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50";
const NIGHT_BG = {
  background: "linear-gradient(135deg, hsl(224 55% 30%), hsl(var(--bleu-nuit)) 70%)",
};
const GHOST_BTN =
  "inline-flex items-center justify-center gap-2 rounded-full border border-[hsl(var(--bleu-4))] px-5 py-2.5 text-sm font-semibold text-[hsl(var(--bleu-1))] transition hover:bg-[hsl(var(--bleu-ciel))] disabled:cursor-not-allowed disabled:opacity-50";

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;

function errorText(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  if (/not configured/i.test(msg))
    return "Supabase n'est pas configuré (fichier .env manquant).";
  if (/row-level security|unauthorized|403/i.test(msg))
    return "Action refusée : connectez-vous avec le compte administrateur.";
  if (/bucket not found/i.test(msg))
    return "Le stockage « media » n'existe pas : exécutez la migration 00005 dans Supabase.";
  if (/exceeded|too large|413/i.test(msg)) return "Fichier trop volumineux (50 Mo maximum).";
  return msg;
}

/**
 * Panneau d'administration de la vidéo de fond « Votre Réponse ».
 * Visible uniquement avec ?admin dans l'adresse ; import et suppression
 * nécessitent d'être connecté à Supabase.
 */
export default function VideoBackgroundManager({ sources, upload, remove }: Props) {
  const [open, setOpen] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState<"" | "login" | "upload" | "delete">("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Session Supabase.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data }: { data: { session: unknown } }) => alive && setSignedIn(Boolean(data.session)))
      .catch(() => alive && setSignedIn(false));
    return () => {
      alive = false;
    };
  }, [open]);

  // Libère l'URL locale de l'aperçu.
  useEffect(() => {
    return () => {
      if (pending) URL.revokeObjectURL(pending.previewUrl);
    };
  }, [pending]);

  function reset() {
    setPending(null);
    setError("");
    if (inputRef.current) inputRef.current.value = "";
  }

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy("login");
    setError("");
    try {
      const { error: err } = await supabase.auth.signInWithPassword({ email, password });
      if (err) throw err;
      setSignedIn(true);
      setPassword("");
    } catch (err) {
      setError(
        /invalid login/i.test(String(err)) ? "Email ou mot de passe incorrect." : errorText(err),
      );
    } finally {
      setBusy("");
    }
  }

  async function signOut() {
    await supabase.auth.signOut().catch(() => undefined);
    setSignedIn(false);
  }

  function pick(list: FileList | null) {
    setError("");
    setDone("");
    const files = Array.from(list ?? []);
    if (!files.length) return;

    const byFormat = new Map<string, File>();
    for (const file of files) {
      const format = videoFormatOf(file);
      if (!format) {
        setError(`« ${file.name} » n'est pas une vidéo MP4 ou WebM.`);
        return;
      }
      if (file.size > VIDEO_MAX_BYTES) {
        setError(`« ${file.name} » pèse ${mb(file.size)} : 50 Mo maximum.`);
        return;
      }
      if (byFormat.has(format)) {
        setError("Choisissez au plus un fichier MP4 et un fichier WebM (la même vidéo).");
        return;
      }
      byFormat.set(format, file);
    }

    const kept = [...byFormat.values()];
    const total = kept.reduce((s, f) => s + f.size, 0);
    // Aperçu : on montre le fichier que le navigateur lira en priorité (WebM, sinon MP4).
    const shown = byFormat.get("webm") ?? kept[0];
    setPending({
      files: kept,
      previewUrl: URL.createObjectURL(shown),
      info: kept.map((f) => `${f.name} (${mb(f.size)})`).join(" + "),
      warning:
        Math.max(...kept.map((f) => f.size)) > VIDEO_RECOMMENDED_BYTES
          ? `Vidéo lourde (${mb(total)}) : pour un chargement rapide sur mobile, visez moins de 15 Mo (720p ou 1080p, 10 à 30 s, sans son).`
          : "",
    });
  }

  async function confirmUpload() {
    if (!pending) return;
    setBusy("upload");
    setError("");
    try {
      await upload(pending.files);
      reset();
      setDone("Vidéo enregistrée : elle est maintenant visible par tous les invités.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy("");
    }
  }

  async function confirmDelete() {
    if (!window.confirm("Supprimer la vidéo de fond ? La section reviendra au fond bleu."))
      return;
    setBusy("delete");
    setError("");
    try {
      await remove();
      setDone("Vidéo supprimée : la section affiche de nouveau le fond bleu.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy("");
    }
  }

  const current = sources[0]?.src;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="absolute right-4 top-4 z-30 inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
      >
        <Film className="h-4 w-4" aria-hidden="true" />
        Vidéo de fond
      </button>

      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) {
            reset();
            setDone("");
          }
        }}
      >
        <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto bg-white text-[hsl(var(--bleu-1))]">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              Vidéo de fond « Votre Réponse »
            </DialogTitle>
            <DialogDescription className="text-[hsl(var(--bleu-2))]">
              MP4 ou WebM, lue en boucle, sans son, derrière le formulaire. Sans vidéo, le fond
              bleu nuit est conservé.
            </DialogDescription>
          </DialogHeader>

          {signedIn === null && (
            <p className="flex items-center gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Vérification…
            </p>
          )}

          {signedIn === false && (
            <form onSubmit={signIn} className="space-y-3">
              <p className="text-sm">Connectez-vous avec le compte administrateur Supabase.</p>
              <div>
                <label htmlFor="admin-email" className="field-label">
                  Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="username"
                  required
                  className="field"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="admin-password" className="field-label">
                  Mot de passe
                </label>
                <input
                  id="admin-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  className="field"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <button type="submit" disabled={busy !== ""} className={NIGHT_BTN} style={NIGHT_BG}>
                {busy === "login" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Se connecter
              </button>
            </form>
          )}

          {signedIn && (
            <div className="space-y-5">
              {/* Aperçu : nouvelle vidéo choisie, sinon vidéo actuelle, sinon fond bleu. */}
              <div>
                <p className="field-label mb-2">
                  {pending ? "Aperçu avant validation" : current ? "Vidéo actuelle" : "Fond actuel"}
                </p>
                <div
                  className="relative flex aspect-video items-center justify-center overflow-hidden rounded-2xl"
                  style={{ background: "hsl(var(--bleu-nuit))" }}
                >
                  {(pending?.previewUrl || current) && (
                    <>
                      <video
                        key={pending?.previewUrl ?? current}
                        className="absolute inset-0 h-full w-full object-cover"
                        src={pending?.previewUrl ?? current}
                        autoPlay
                        muted
                        loop
                        playsInline
                        controls={false}
                      />
                      <div
                        className="absolute inset-0"
                        style={{ background: "hsl(var(--bleu-nuit) / 0.6)" }}
                      />
                    </>
                  )}
                  <div className="relative text-center text-white">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[hsl(var(--bleu-5))]">
                      RSVP
                    </p>
                    <p className="font-display text-3xl italic">Votre Réponse</p>
                    <p className="mt-1 text-xs text-white/80">avant le 1er mai 2027</p>
                  </div>
                </div>
                {pending && <p className="mt-2 text-xs text-[hsl(var(--bleu-2))]">{pending.info}</p>}
                {pending?.warning && (
                  <p className="mt-1 text-xs font-medium text-amber-700">{pending.warning}</p>
                )}
              </div>

              <input
                ref={inputRef}
                id="rsvp-video-file"
                type="file"
                accept="video/mp4,video/webm,.mp4,.webm,.m4v"
                multiple
                className="sr-only"
                onChange={(e) => pick(e.target.files)}
              />

              <div className="flex flex-wrap gap-3">
                {pending ? (
                  <>
                    <button
                      type="button"
                      onClick={confirmUpload}
                      disabled={busy !== ""}
                      className={NIGHT_BTN}
                      style={NIGHT_BG}
                    >
                      {busy === "upload" ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Upload className="h-4 w-4" aria-hidden="true" />
                      )}
                      {busy === "upload" ? "Envoi en cours…" : "Valider cette vidéo"}
                    </button>
                    <button type="button" onClick={reset} disabled={busy !== ""} className={GHOST_BTN}>
                      Annuler
                    </button>
                  </>
                ) : (
                  <label
                    htmlFor="rsvp-video-file"
                    className={`${NIGHT_BTN} cursor-pointer`}
                    style={NIGHT_BG}
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    {current ? "Remplacer la vidéo" : "Importer une vidéo"}
                  </label>
                )}
                {current && !pending && (
                  <button
                    type="button"
                    onClick={confirmDelete}
                    disabled={busy !== ""}
                    className={GHOST_BTN}
                  >
                    {busy === "delete" ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    )}
                    Supprimer
                  </button>
                )}
              </div>

              <p className="text-xs leading-relaxed text-[hsl(var(--bleu-2))]">
                Astuce : vous pouvez sélectionner la même vidéo en WebM et en MP4 ; le WebM, plus
                léger, sera lu en priorité et le MP4 servira de secours (iPhone notamment).
              </p>

              <button
                type="button"
                onClick={signOut}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[hsl(var(--bleu-1))] underline-offset-4 hover:underline"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Se déconnecter
              </button>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          )}
          {done && (
            <p role="status" className="rounded-xl bg-[hsl(var(--bleu-ciel))] px-4 py-3 text-sm">
              {done}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
