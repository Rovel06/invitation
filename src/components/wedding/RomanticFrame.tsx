import { ImagePlus } from "lucide-react";
import { Heart } from "./Ornaments";

/**
 * Cadre photo romantique pour fond bleu nuit.
 * - Forme d'arche asymétrique (haut arrondi, un angle bas plus doux que l'autre).
 * - Contour argenté décalé derrière la photo : effet de superposition et de relief.
 * - Passe-partout fin à l'intérieur, médaillon cœur posé sur l'angle intérieur.
 * `side` oriente l'asymétrie vers le centre du billet.
 */
export default function RomanticFrame({
  src,
  alt,
  side,
  className = "",
}: {
  src?: string;
  alt: string;
  side: "left" | "right";
  className?: string;
}) {
  const left = side === "left";
  // haut gauche, haut droit, bas droit, bas gauche
  const radius = left ? "999px 999px 1.25rem 3.75rem" : "999px 999px 3.75rem 1.25rem";
  const tilt = left ? -3 : 3;

  return (
    <div className={`relative ${className}`} style={{ transform: `rotate(${tilt}deg)` }}>
      {/* contour argenté décalé */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          borderRadius: radius,
          border: "1px solid hsl(var(--bleu-5) / 0.45)",
          transform: `translate(${left ? -10 : 10}px, 10px) rotate(${left ? -3 : 3}deg)`,
        }}
      />
      {/* halo discret */}
      <div
        aria-hidden="true"
        className="absolute -inset-6 rounded-full blur-2xl"
        style={{ background: "radial-gradient(circle, hsl(var(--bleu-3) / 0.22), transparent 70%)" }}
      />

      <div
        className="group relative h-full w-full overflow-hidden"
        style={{
          borderRadius: radius,
          boxShadow:
            "0 28px 50px -24px rgba(4, 10, 30, 0.75), 0 0 0 1px hsl(var(--bleu-5) / 0.35)",
        }}
      >
        {src ? (
          <img
            src={src}
            alt={alt}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div
            role="img"
            aria-label={`${alt} (emplacement photo)`}
            className="flex h-full w-full flex-col items-center justify-center gap-2 px-3 text-center"
            style={{
              background:
                "radial-gradient(120% 85% at 50% 0%, hsl(var(--bleu-2) / 0.55), hsl(var(--bleu-nuit)) 75%)",
            }}
          >
            <span
              className="flex h-10 w-10 items-center justify-center rounded-full"
              style={{ border: "1px solid hsl(var(--bleu-5) / 0.5)", color: "hsl(var(--bleu-5))" }}
            >
              <ImagePlus className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </span>
            <span
              className="eyebrow text-[0.5rem] leading-relaxed tracking-[0.18em] sm:text-[0.55rem]"
              style={{ color: "hsl(var(--bleu-5) / 0.85)" }}
            >
              Votre photo ici
            </span>
          </div>
        )}
        {/* reflet satiné + passe-partout fin */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            borderRadius: radius,
            background: "linear-gradient(160deg, rgba(255,255,255,.14), transparent 40%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[7px]"
          style={{ borderRadius: radius, border: "1px solid rgba(255,255,255,.35)" }}
        />
      </div>

      {/* médaillon cœur sur l'angle intérieur */}
      <span
        aria-hidden="true"
        className={`absolute -bottom-2.5 flex h-7 w-7 items-center justify-center rounded-full sm:h-8 sm:w-8 lg:h-9 lg:w-9 ${left ? "-right-3" : "-left-3"}`}
        style={{
          background: "linear-gradient(145deg, #fff, hsl(var(--bleu-5)))",
          boxShadow: "0 8px 18px -8px rgba(4, 10, 30, 0.7)",
        }}
      >
        <Heart size={12} className="heart-beat" />
      </span>
    </div>
  );
}
