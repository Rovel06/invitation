import { useEffect, useRef, useState } from "react";
import type { VideoSource } from "@/hooks/useBackgroundVideo";

interface VideoBackgroundProps {
  sources: VideoSource[];
  /** Voile bleu nuit posé sur la vidéo pour garder les textes lisibles (0 à 1). */
  overlay?: number;
  className?: string;
}

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function prefersSaveData() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } })
    .connection;
  return Boolean(connection?.saveData);
}

/**
 * Arrière-plan vidéo plein cadre (autoplay, boucle, muet).
 * - La vidéo n'est téléchargée qu'à l'approche de la section, et mise en pause hors écran.
 * - Tant qu'elle n'est pas prête (ou si elle échoue), le fond bleu du parent reste visible.
 * - Mode « mouvement réduit » : première image fixe, sans lecture automatique.
 * - Économiseur de données activé : pas de vidéo, fond bleu conservé.
 */
export default function VideoBackground({
  sources,
  overlay = 0.6,
  className = "",
}: VideoBackgroundProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const key = sources.map((s) => s.src).join("|");

  // Nouvelle vidéo : on repart de zéro.
  const [shownKey, setShownKey] = useState(key);
  if (shownKey !== key) {
    setShownKey(key);
    setReady(false);
    setFailed(false);
  }

  // Chargement différé puis lecture/pause selon la visibilité.
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || !sources.length) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setNear(true);
        const video = videoRef.current;
        if (!video || prefersReducedMotion()) return;
        if (entry.isIntersecting) video.play().catch(() => undefined);
        else video.pause();
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [sources.length]);

  if (!sources.length || failed || prefersSaveData()) return null;

  const reduced = prefersReducedMotion();

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {near && (
        <video
          key={key}
          ref={videoRef}
          className="absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ease-out motion-reduce:transition-none"
          style={{ opacity: ready ? 1 : 0 }}
          autoPlay={!reduced}
          muted
          loop
          playsInline
          disablePictureInPicture
          preload={reduced ? "metadata" : "auto"}
          onCanPlay={() => setReady(true)}
          onLoadedData={() => setReady(true)}
          onError={() => setFailed(true)}
        >
          {sources.map((s, i) => (
            <source
              key={s.src}
              src={s.src}
              type={s.type}
              // Le navigateur passe à la source suivante tout seul ; on ne bascule
              // sur le fond bleu que si la dernière échoue.
              onError={i === sources.length - 1 ? () => setFailed(true) : undefined}
            />
          ))}
        </video>
      )}
      {/* Voile bleu nuit : lisibilité des textes, ornements et formulaire. */}
      <div
        className="absolute inset-0 transition-opacity duration-1000"
        style={{
          opacity: ready ? 1 : 0,
          background: `linear-gradient(180deg, hsl(var(--bleu-nuit) / ${Math.min(1, overlay + 0.1)}) 0%, hsl(var(--bleu-nuit) / ${overlay}) 35%, hsl(var(--bleu-nuit) / ${overlay}) 65%, hsl(var(--bleu-nuit) / ${Math.min(1, overlay + 0.15)}) 100%)`,
        }}
      />
    </div>
  );
}
