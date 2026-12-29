import { useState } from "react";
import { Heart, ImagePlus, Palette, Scissors, Shirt, Sparkles, ZoomIn } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import SectionReveal from "./SectionReveal";
import Silhouette from "./Silhouettes";
import { ROUGE } from "./Ornaments";
import {
  DRESS_CODE,
  DRESS_TIPS,
  EVENT_COLORS,
  EVENT_FABRIC,
  EVENT_THEME,
} from "./themeData";

const B1 = "hsl(var(--bleu-1))";
const B2 = "hsl(var(--bleu-2))";

/** Frise « tissage » : losanges et chevrons, rappel discret de la tradition. */
function WovenBand({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 16" className={className} aria-hidden="true">
      <g style={{ fill: "none", stroke: "hsl(var(--bleu-3) / 0.7)", strokeWidth: 0.9 }}>
        <path d="M4 8H74" style={{ stroke: "hsl(var(--bleu-4) / 0.6)" }} />
        <path d="M146 8H216" style={{ stroke: "hsl(var(--bleu-4) / 0.6)" }} />
        {[78, 88, 98].map((x) => (
          <path key={x} d={`M${x} 8l4-4 4 4-4 4z`} />
        ))}
        {[114, 124, 134].map((x) => (
          <path key={x} d={`M${x} 8l4-4 4 4-4 4z`} />
        ))}
      </g>
      <path
        d="M110 12.5c-.3 0-4.6-2.9-4.6-5.9 0-1.5 1.2-2.6 2.5-2.6.9 0 1.6.5 2.1 1.2.5-.7 1.2-1.2 2.1-1.2 1.3 0 2.5 1.1 2.5 2.6 0 3-4.3 5.9-4.6 5.9z"
        style={{ fill: ROUGE }}
      />
    </svg>
  );
}

function CardTitle({
  icon: Icon,
  eyebrow,
  title,
}: {
  icon: typeof Palette;
  eyebrow: string;
  title: string;
}) {
  return (
    <div className="flex items-center gap-3 text-left">
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
        style={{
          background: "linear-gradient(145deg, #fff, hsl(var(--bleu-ciel)))",
          border: "1px solid hsl(var(--bleu-5))",
          color: B1,
        }}
      >
        <Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
      </span>
      <div>
        <p className="eyebrow text-[0.6rem]" style={{ color: B2 }}>
          {eyebrow}
        </p>
        <h3 className="font-display text-2xl font-normal leading-tight" style={{ color: B1 }}>
          {title}
        </h3>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Code couleur                                                        */
/* ------------------------------------------------------------------ */

function ColorCode() {
  const missing = EVENT_COLORS.some((c) => !c.hex);
  // Cinq couleurs : une rangée sur tablette et ordinateur, deux rangées centrées (3 + 2) sur mobile
  // pour que les libellés restent lisibles
  const five = EVENT_COLORS.length === 5;
  return (
    <div className="paper-card avoid-break flex flex-col p-5 sm:p-7">
      <CardTitle icon={Palette} eyebrow="Code couleur" title="Nos couleurs" />
      <ul
        className={`my-auto grid gap-3 py-6 sm:gap-4 ${five ? "grid-cols-6 sm:grid-cols-5" : ""}`}
        style={
          five
            ? undefined
            : { gridTemplateColumns: `repeat(${Math.min(EVENT_COLORS.length, 4)}, minmax(0, 1fr))` }
        }
      >
        {EVENT_COLORS.map((c, i) => {
          const label = c.name ?? `Couleur ${i + 1}`;
          return (
            <li
              key={`${label}-${i}`}
              className={`text-center ${
                five ? `col-span-2 sm:col-span-1 ${i === 3 ? "col-start-2 sm:col-start-auto" : ""}` : ""
              }`}
            >
              <div
                className="relative mx-auto aspect-[3/4] w-full max-w-[7rem] overflow-hidden rounded-t-full rounded-b-2xl"
                style={
                  c.hex
                    ? {
                        background: c.hex,
                        boxShadow:
                          "0 14px 26px -16px hsl(var(--bleu-1) / 0.55), inset 0 0 0 1px rgba(255,255,255,.35)",
                      }
                    : {
                        background:
                          "linear-gradient(160deg, hsl(0 0% 100%), hsl(var(--bleu-ciel)))",
                        border: "1.5px dashed hsl(var(--bleu-4))",
                      }
                }
              >
                {c.hex ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0"
                    style={{ background: "linear-gradient(150deg, rgba(255,255,255,.35), transparent 45%)" }}
                  />
                ) : (
                  <span className="absolute inset-0 flex flex-col items-center justify-center gap-1" style={{ color: B2 }}>
                    <Palette className="h-5 w-5" strokeWidth={1.4} aria-hidden="true" />
                    <span className="text-[0.6rem] font-semibold uppercase tracking-[0.14em]">À définir</span>
                  </span>
                )}
              </div>
              <p className="mt-2.5 truncate text-sm font-semibold" style={{ color: B1 }}>
                {label}
              </p>
              <p className="text-[0.7rem] uppercase tracking-[0.12em] text-muted-foreground">
                {c.hex ?? "Bientôt dévoilée"}
              </p>
            </li>
          );
        })}
      </ul>
      {missing && (
        <p className="text-center font-display text-base italic" style={{ color: B2 }}>
          Les couleurs officielles seront dévoilées très bientôt.
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tissu officiel                                                      */
/* ------------------------------------------------------------------ */

function FabricCard() {
  const [failed, setFailed] = useState(!EVENT_FABRIC.photo);
  const [zoom, setZoom] = useState(false);
  const hasPhoto = !failed;
  const radius = "1.75rem 4.5rem 1.75rem 1.75rem";

  return (
    <div className="paper-card avoid-break flex flex-col p-5 sm:p-7">
      <CardTitle icon={Scissors} eyebrow="Tissu officiel" title={EVENT_FABRIC.title} />

      <div className="relative mt-6 px-2 pb-2">
        {/* étoffe décalée en arrière-plan : effet de pli et de relief */}
        <div
          aria-hidden="true"
          className="absolute inset-x-4 inset-y-1 rotate-[2.5deg]"
          style={{
            borderRadius: radius,
            background: "linear-gradient(140deg, hsl(var(--bleu-5) / 0.45), hsl(var(--bleu-ciel)))",
          }}
        />
        <button
          type="button"
          onClick={() => hasPhoto && setZoom(true)}
          disabled={!hasPhoto}
          aria-label={hasPhoto ? "Agrandir la photo du tissu" : undefined}
          className="group relative block aspect-[4/3] w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--bleu-3))] disabled:cursor-default"
          style={{
            borderRadius: radius,
            boxShadow: "0 22px 40px -24px hsl(var(--bleu-1) / 0.5), 0 0 0 1px hsl(var(--bleu-5) / 0.6)",
          }}
        >
          {hasPhoto ? (
            <img
              src={EVENT_FABRIC.photo}
              alt="Tissu officiel du mariage"
              loading="lazy"
              onError={() => setFailed(true)}
              className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
            />
          ) : (
            <span
              role="img"
              aria-label="Photo du tissu officiel (bientôt disponible)"
              className="flex h-full w-full flex-col items-center justify-center gap-2.5"
              style={{
                background: "radial-gradient(120% 90% at 30% 0%, #fff, hsl(var(--bleu-ciel)) 70%)",
                color: B2,
              }}
            >
              <span
                className="flex h-12 w-12 items-center justify-center rounded-full"
                style={{ border: "1px solid hsl(var(--bleu-2) / 0.4)" }}
              >
                <ImagePlus className="h-5 w-5" strokeWidth={1.4} aria-hidden="true" />
              </span>
              <span className="eyebrow text-[0.6rem]" style={{ color: "hsl(var(--bleu-1) / 0.8)" }}>
                Photo du tissu à venir
              </span>
            </span>
          )}
          {/* passe-partout fin */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-2"
            style={{ borderRadius: radius, border: "1px solid rgba(255,255,255,.7)" }}
          />
          {/* étiquette */}
          <span
            className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-white shadow-md"
            style={{ background: "hsl(var(--bleu-nuit) / 0.85)" }}
          >
            <Heart className="h-3 w-3" fill={ROUGE} stroke={ROUGE} aria-hidden="true" /> Tissu officiel
          </span>
          {hasPhoto && (
            <span
              aria-hidden="true"
              className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-xs font-semibold shadow-md backdrop-blur transition group-hover:bg-white"
              style={{ color: B1 }}
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" /> Agrandir
            </span>
          )}
        </button>
      </div>

      <p className="mt-5 text-center text-sm leading-relaxed" style={{ color: B1 }}>
        {EVENT_FABRIC.note}
      </p>
      {EVENT_FABRIC.details && (
        <p className="mt-1 text-center text-xs leading-relaxed text-muted-foreground">
          {EVENT_FABRIC.details}
        </p>
      )}

      {hasPhoto && (
        <Dialog open={zoom} onOpenChange={setZoom}>
          <DialogContent className="max-w-4xl border-none bg-white p-3 sm:p-4">
            <DialogTitle className="sr-only">{EVENT_FABRIC.title}</DialogTitle>
            <DialogDescription className="sr-only">{EVENT_FABRIC.note}</DialogDescription>
            <img
              src={EVENT_FABRIC.photo}
              alt="Tissu officiel du mariage, vue agrandie"
              className="max-h-[80vh] w-full rounded-xl object-contain"
            />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dress code                                                          */
/* ------------------------------------------------------------------ */

const TIP_ICONS = { palette: Palette, fabric: Scissors, sparkles: Sparkles } as const;

function DressCode() {
  return (
    <div className="paper-card avoid-break p-5 sm:p-8">
      <CardTitle icon={Shirt} eyebrow="Dress code" title="Comment vous habiller" />

      <div className="mt-6 grid gap-4 md:grid-cols-2 md:gap-6">
        {DRESS_CODE.map((d) => (
          <article
            key={d.event}
            className="rounded-[1.5rem] p-5 text-center sm:p-6"
            style={{
              background: "linear-gradient(170deg, hsl(var(--bleu-brume)), hsl(var(--bleu-ciel) / 0.7))",
              border: "1px solid hsl(var(--filet))",
            }}
          >
            <p className="eyebrow text-[0.6rem]" style={{ color: B2 }}>
              {d.event}
            </p>
            <p className="mt-0.5 text-xs" style={{ color: B1 }}>
              {d.when}
            </p>
            <h4 className="mt-2 font-display text-[1.6rem] italic leading-tight" style={{ color: B1 }}>
              {d.title}
            </h4>
            <p className="mx-auto mt-1.5 max-w-xs text-sm leading-relaxed" style={{ color: B1 }}>
              {d.description}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3">
              {d.looks.map((l) => (
                <figure key={l.outfit} className="flex flex-col items-center">
                  <div
                    className="flex w-full max-w-[10rem] items-end justify-center rounded-t-full rounded-b-2xl bg-white/70 px-1 pt-4"
                    style={{ boxShadow: "inset 0 0 0 1px hsl(var(--bleu-5) / 0.5)" }}
                  >
                    <Silhouette outfit={l.outfit} className="h-40 w-auto sm:h-44" />
                  </div>
                  <figcaption className="mt-2.5">
                    <span className="block font-display text-lg italic leading-none" style={{ color: B1 }}>
                      {l.label}
                    </span>
                    <span className="mt-1 block text-xs leading-snug" style={{ color: B2 }}>
                      {l.hint}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </article>
        ))}
      </div>

      <ul className="mt-6 grid gap-2.5 sm:grid-cols-3 sm:gap-3">
        {DRESS_TIPS.map((t) => {
          const Icon = TIP_ICONS[t.icon];
          return (
            <li
              key={t.text}
              className="flex items-center gap-3 rounded-full px-4 py-2.5 text-left text-xs leading-snug sm:text-[0.8rem]"
              style={{ background: "hsl(var(--bleu-ciel) / 0.7)", color: B1 }}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" style={{ color: B2 }} />
              {t.text}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bloc complet                                                        */
/* ------------------------------------------------------------------ */

export default function ThemeBlock() {
  const [first, ...rest] = EVENT_THEME.title.split(" ");
  const last = rest.pop() ?? "";
  const middle = rest.join(" ");

  return (
    <div id="theme" className="relative z-10 mx-auto mt-16 scroll-mt-6 max-w-5xl sm:mt-24">
      {/* Thème */}
      <SectionReveal className="mx-auto max-w-2xl text-center">
        <div
          className="relative overflow-hidden rounded-[2rem] px-6 py-9 sm:px-12 sm:py-12"
          style={{
            background: "linear-gradient(160deg, rgba(255,255,255,.85), hsl(var(--bleu-ciel) / 0.55))",
            border: "1px solid rgba(255,255,255,.9)",
            boxShadow: "0 30px 60px -38px hsl(var(--bleu-1) / 0.45), inset 0 1px 0 #fff",
            backdropFilter: "blur(6px)",
            WebkitBackdropFilter: "blur(6px)",
          }}
        >
          {/* arche fine en filigrane */}
          <div
            aria-hidden="true"
            className="arch-frame pointer-events-none absolute inset-x-[18%] -bottom-6 top-5 opacity-70"
          />
          <p className="eyebrow relative" style={{ color: B2 }}>
            Thème de l'événement
          </p>
          <h3 className="relative mt-4 font-display" aria-label={EVENT_THEME.title}>
            <span
              className="block text-[3.1rem] font-light italic leading-none sm:text-[4.4rem]"
              style={{ color: B1 }}
            >
              {first}
            </span>
            <span className="eyebrow my-2 block text-[0.7rem] tracking-[0.5em]" style={{ color: B2 }}>
              {middle}
            </span>
            <span
              className="block text-[1.7rem] font-normal uppercase leading-none tracking-[0.24em] sm:text-[2.5rem]"
              style={{ color: B1 }}
            >
              {last}
            </span>
          </h3>
          <WovenBand className="relative mx-auto mt-5 w-52 sm:w-60" />
          <p
            className="relative mx-auto mt-4 max-w-sm font-display text-lg italic leading-snug sm:text-xl"
            style={{ color: B2 }}
          >
            {EVENT_THEME.tagline}
          </p>
        </div>
      </SectionReveal>

      {/* Couleurs + tissu */}
      <SectionReveal className="mt-8 grid gap-5 sm:mt-10 lg:grid-cols-2 lg:gap-6">
        <ColorCode />
        <FabricCard />
      </SectionReveal>

      {/* Dress code */}
      <SectionReveal className="mt-5 lg:mt-6">
        <DressCode />
      </SectionReveal>
    </div>
  );
}
