/**
 * Ornements romantiques du billet : roses, feuillages, alliances, cœurs, ruban,
 * arabesques et pétales. Dessinés en SVG avec la palette de bleus
 * (variables --bleu-1 à --bleu-5) et un effet argenté (blanc vers bleu pâle).
 * Exceptions voulues : les alliances sont en or, les cœurs en rouge.
 *
 * tone="light" : pour un fond clair (traits bleus).
 * tone="dark"  : pour un fond sombre (traits argentés).
 */
import { useId, type CSSProperties } from "react";

type Tone = "light" | "dark";

const useSvgId = (prefix: string) => `${prefix}-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

const stop = (offset: string, color: string, opacity = 1) => (
  <stop offset={offset} style={{ stopColor: color, stopOpacity: opacity }} />
);

const BLANC = "hsl(0 0% 100%)";
const B2 = "hsl(var(--bleu-2))";
const B3 = "hsl(var(--bleu-3))";
const B4 = "hsl(var(--bleu-4))";
const B5 = "hsl(var(--bleu-5))";

/** Or des alliances et rouge des cœurs, réutilisables ailleurs */
export const OR = "#C9A13B";
export const OR_FONCE = "#8C6A1C";
export const ROUGE = "#D7263D";
export const ROUGE_CLAIR = "#F4606F";
export const ROUGE_FONCE = "#9E1028";

/** Dégradé doré (reflets clairs et ombres chaudes) */
function GoldGradient({ id, angle = 135 }: { id: string; angle?: number }) {
  return (
    <linearGradient id={id} gradientTransform={`rotate(${angle - 90} .5 .5)`}>
      {stop("0%", "#FFF3C4")}
      {stop("22%", "#E9C25A")}
      {stop("48%", "#B8862A")}
      {stop("70%", "#F6D77A")}
      {stop("100%", "#9C7020")}
    </linearGradient>
  );
}

/** Dégradé argenté bleuté réutilisable */
function SilverGradient({ id, angle = 135 }: { id: string; angle?: number }) {
  return (
    <linearGradient id={id} gradientTransform={`rotate(${angle - 90} .5 .5)`}>
      {stop("0%", BLANC)}
      {stop("28%", B5)}
      {stop("50%", BLANC)}
      {stop("72%", B4)}
      {stop("100%", BLANC)}
    </linearGradient>
  );
}

/* ------------------------------------------------------------------ */
/* Cœur                                                                */
/* ------------------------------------------------------------------ */

export function Heart({
  size = 14,
  tone = "light",
  filled = true,
  className = "",
  style,
}: {
  size?: number;
  tone?: Tone;
  filled?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useSvgId("heart");
  const stroke = tone === "dark" ? "hsl(354 90% 82% / 0.8)" : ROUGE_FONCE;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          {stop("0%", tone === "dark" ? "#FF8A96" : ROUGE_CLAIR)}
          {stop("100%", tone === "dark" ? ROUGE : ROUGE_FONCE)}
        </linearGradient>
      </defs>
      <path
        d="M12 21s-8.5-5.4-8.5-11.4C3.5 6.6 5.8 4.5 8.4 4.5c1.7 0 3 .9 3.6 2.2.6-1.3 1.9-2.2 3.6-2.2 2.6 0 4.9 2.1 4.9 5.1C20.5 15.6 12 21 12 21z"
        style={{
          fill: filled ? `url(#${id})` : "none",
          stroke,
          strokeWidth: filled ? 0.6 : 1.4,
        }}
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Rose stylisée et feuille                                            */
/* ------------------------------------------------------------------ */

function Rose({
  x,
  y,
  scale = 1,
  rotate = 0,
  fillId,
  innerId,
  stroke,
}: {
  x: number;
  y: number;
  scale?: number;
  rotate?: number;
  fillId: string;
  innerId: string;
  stroke: string;
}) {
  const w = 0.9 / scale;
  const petal = "M0 -1C-9 -4 -12.5 -13.5 -5.5 -17C-2 -18.6 2 -18.6 5.5 -17C12.5 -13.5 9 -4 0 -1Z";
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      {/* pétales extérieurs */}
      {[0, 72, 144, 216, 288].map((r) => (
        <path key={`o${r}`} d={petal} transform={`rotate(${r})`} style={{ fill: `url(#${fillId})`, stroke, strokeWidth: w }} />
      ))}
      {/* pétales intérieurs, décalés */}
      {[36, 108, 180, 252, 324].map((r) => (
        <path
          key={`i${r}`}
          d={petal}
          transform={`rotate(${r}) scale(0.68)`}
          style={{ fill: `url(#${innerId})`, stroke, strokeWidth: w / 0.68 }}
        />
      ))}
      {/* cœur enroulé */}
      <circle r="5.2" style={{ fill: `url(#${fillId})`, stroke, strokeWidth: w }} />
      <path
        d="M0 -3.4C2.6 -3.4 3.6 -1 3 1C2.3 3 -0.6 3.4 -2 2C-3.2 0.8 -2.4 -1.2 -0.8 -1.2C0.6 -1.2 1 0.4 0 1"
        style={{ fill: "none", stroke, strokeWidth: w, strokeLinecap: "round" }}
      />
    </g>
  );
}

function Leaf({
  x,
  y,
  rotate,
  scale = 1,
  fillId,
  stroke,
}: {
  x: number;
  y: number;
  rotate: number;
  scale?: number;
  fillId: string;
  stroke: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      <path
        d="M0 0C6 -7 16 -7 22 0C16 7 6 7 0 0Z"
        style={{ fill: `url(#${fillId})`, stroke, strokeWidth: 0.8 / scale }}
      />
      <path d="M1 0L19 0" style={{ stroke, strokeWidth: 0.6 / scale, fill: "none" }} />
    </g>
  );
}

function Bud({ x, y, rotate, fillId, stroke }: { x: number; y: number; rotate: number; fillId: string; stroke: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <path d="M0 0C-5 -4 -5 -11 0 -15C5 -11 5 -4 0 0Z" style={{ fill: `url(#${fillId})`, stroke, strokeWidth: 0.8 }} />
      <path d="M0 0C-4 -2 -6 -5 -6 -8M0 0C4 -2 6 -5 6 -8" style={{ stroke, strokeWidth: 0.8, fill: "none" }} />
    </g>
  );
}

/**
 * Branche fleurie d'angle : roses, boutons et feuillage.
 * Pensée pour le coin inférieur gauche ; utilisez flip pour les autres coins.
 */
export function FloralSprig({
  tone = "light",
  flip = "none",
  className = "",
  style,
}: {
  /** "line" : contours seuls, pour les grandes illustrations discrètes */
  tone?: Tone | "line";
  flip?: "none" | "x" | "y" | "xy";
  className?: string;
  style?: CSSProperties;
}) {
  const rose = useSvgId("rose");
  const roseIn = useSvgId("rosein");
  const leaf = useSvgId("leaf");
  const stroke = tone === "dark" ? "hsl(var(--bleu-5) / 0.9)" : tone === "line" ? B3 : B2;
  const stem = tone === "dark" ? "hsl(var(--bleu-5) / 0.7)" : tone === "line" ? B4 : B3;
  const scale = { none: "", x: "scale(-1 1)", y: "scale(1 -1)", xy: "scale(-1 -1)" }[flip];

  return (
    <svg
      viewBox="0 0 220 160"
      aria-hidden="true"
      className={`pointer-events-none ${className}`}
      style={style}
    >
      <defs>
        {tone === "line" ? (
          <>
            <radialGradient id={rose} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="18">
              {stop("0%", BLANC, 0)}
              {stop("100%", B5, 0.25)}
            </radialGradient>
            <radialGradient id={roseIn} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="13">
              {stop("0%", BLANC, 0)}
              {stop("100%", BLANC, 0.4)}
            </radialGradient>
            <linearGradient id={leaf} x1="0" y1="0" x2="1" y2="0">
              {stop("0%", B5, 0.2)}
              {stop("100%", BLANC, 0)}
            </linearGradient>
          </>
        ) : tone === "dark" ? (
          <>
            <radialGradient id={rose} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="18">
              {stop("0%", BLANC, 0.95)}
              {stop("55%", B5, 0.8)}
              {stop("100%", B3, 0.7)}
            </radialGradient>
            <radialGradient id={roseIn} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="13">
              {stop("0%", B5, 0.9)}
              {stop("100%", BLANC, 0.95)}
            </radialGradient>
            <linearGradient id={leaf} x1="0" y1="0" x2="1" y2="0">
              {stop("0%", B5, 0.55)}
              {stop("100%", BLANC, 0.25)}
            </linearGradient>
          </>
        ) : (
          <>
            <radialGradient id={rose} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="18">
              {stop("0%", BLANC)}
              {stop("50%", B5)}
              {stop("100%", B3)}
            </radialGradient>
            <radialGradient id={roseIn} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="13">
              {stop("0%", B4)}
              {stop("100%", BLANC)}
            </radialGradient>
            <linearGradient id={leaf} x1="0" y1="0" x2="1" y2="0">
              {stop("0%", B4, 0.85)}
              {stop("100%", B5, 0.6)}
            </linearGradient>
          </>
        )}
      </defs>
      <g transform={scale ? `translate(${flip.includes("x") ? 220 : 0} ${flip.includes("y") ? 160 : 0}) ${scale}` : undefined}>
        {/* tiges */}
        <path
          d="M2 158C40 128 70 116 110 104C140 95 170 72 202 38"
          style={{ fill: "none", stroke: stem, strokeWidth: 1.4, strokeLinecap: "round" }}
        />
        <path
          d="M72 116C82 94 98 82 124 72"
          style={{ fill: "none", stroke: stem, strokeWidth: 1.1, strokeLinecap: "round" }}
        />
        <path
          d="M150 82C160 92 172 96 186 96"
          style={{ fill: "none", stroke: stem, strokeWidth: 1, strokeLinecap: "round" }}
        />
        {/* feuillage */}
        <Leaf x={22} y={142} rotate={-70} scale={1.1} fillId={leaf} stroke={stroke} />
        <Leaf x={58} y={124} rotate={20} scale={1.05} fillId={leaf} stroke={stroke} />
        <Leaf x={92} y={108} rotate={-115} fillId={leaf} stroke={stroke} />
        <Leaf x={100} y={84} rotate={-40} scale={0.9} fillId={leaf} stroke={stroke} />
        <Leaf x={142} y={92} rotate={30} scale={0.95} fillId={leaf} stroke={stroke} />
        <Leaf x={168} y={66} rotate={-120} scale={0.85} fillId={leaf} stroke={stroke} />
        <Leaf x={176} y={95} rotate={-10} scale={0.7} fillId={leaf} stroke={stroke} />
        <Leaf x={196} y={46} rotate={-60} scale={0.7} fillId={leaf} stroke={stroke} />
        {/* fleurs */}
        <Rose x={40} y={128} scale={1.25} rotate={-10} fillId={rose} innerId={roseIn} stroke={stroke} />
        <Rose x={118} y={100} scale={0.95} rotate={25} fillId={rose} innerId={roseIn} stroke={stroke} />
        <Rose x={128} y={68} scale={0.62} rotate={-30} fillId={rose} innerId={roseIn} stroke={stroke} />
        <Rose x={200} y={38} scale={0.55} rotate={10} fillId={rose} innerId={roseIn} stroke={stroke} />
        <Bud x={160} y={78} rotate={40} fillId={rose} stroke={stroke} />
        <Bud x={86} y={92} rotate={-25} fillId={rose} stroke={stroke} />
        <Bud x={188} y={96} rotate={95} fillId={rose} stroke={stroke} />
        {/* petites fleurs de gypsophile */}
        {[
          [70, 140],
          [76, 134],
          [150, 110],
          [156, 104],
          [182, 74],
          [62, 100],
        ].map(([cx, cy]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.2" style={{ fill: B5, stroke, strokeWidth: 0.5 }} />
        ))}
      </g>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Alliances entrelacées                                               */
/* ------------------------------------------------------------------ */

export function WeddingRings({
  width = 96,
  tone = "dark",
  className = "",
  style,
}: {
  width?: number;
  tone?: Tone;
  className?: string;
  style?: CSSProperties;
}) {
  const metal = useSvgId("metal");
  const metal2 = useSvgId("metal2");
  const gem = useSvgId("gem");
  const clip = useSvgId("clip");
  const edge = tone === "dark" ? "hsl(43 80% 75% / 0.55)" : OR_FONCE;

  return (
    <svg
      width={width}
      height={(width * 72) / 120}
      viewBox="0 0 120 72"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <defs>
        <GoldGradient id={metal} angle={120} />
        <GoldGradient id={metal2} angle={60} />
        <linearGradient id={gem} x1="0" y1="0" x2="1" y2="1">
          {stop("0%", BLANC)}
          {stop("45%", B5)}
          {stop("70%", BLANC)}
          {stop("100%", B3)}
        </linearGradient>
        <clipPath id={clip}>
          <rect x="58" y="0" width="30" height="44" />
        </clipPath>
      </defs>

      {/* anneau de gauche (avec diamant) */}
      <ellipse cx="46" cy="44" rx="24" ry="22" style={{ fill: "none", stroke: `url(#${metal})`, strokeWidth: 6 }} />
      <ellipse cx="46" cy="44" rx="27" ry="25" style={{ fill: "none", stroke: edge, strokeWidth: 0.6 }} />
      <ellipse cx="46" cy="44" rx="21" ry="19" style={{ fill: "none", stroke: edge, strokeWidth: 0.6 }} />

      {/* anneau de droite */}
      <ellipse cx="74" cy="44" rx="24" ry="22" style={{ fill: "none", stroke: `url(#${metal2})`, strokeWidth: 6 }} />
      <ellipse cx="74" cy="44" rx="27" ry="25" style={{ fill: "none", stroke: edge, strokeWidth: 0.6 }} />
      <ellipse cx="74" cy="44" rx="21" ry="19" style={{ fill: "none", stroke: edge, strokeWidth: 0.6 }} />

      {/* entrelacement : l'anneau de gauche repasse devant en haut */}
      <g clipPath={`url(#${clip})`}>
        <ellipse cx="46" cy="44" rx="24" ry="22" style={{ fill: "none", stroke: `url(#${metal})`, strokeWidth: 6 }} />
        <ellipse cx="46" cy="44" rx="27" ry="25" style={{ fill: "none", stroke: edge, strokeWidth: 0.6 }} />
        <ellipse cx="46" cy="44" rx="21" ry="19" style={{ fill: "none", stroke: edge, strokeWidth: 0.6 }} />
      </g>

      {/* diamant */}
      <g transform="translate(46 18)">
        <path d="M-9 0L-5 -6H5L9 0L0 10Z" style={{ fill: `url(#${gem})`, stroke: edge, strokeWidth: 0.7 }} />
        <path d="M-9 0H9M-5 -6L-2 0L0 10M5 -6L2 0L0 10M-2 0L0 -6L2 0" style={{ fill: "none", stroke: edge, strokeWidth: 0.5 }} />
      </g>

      {/* scintillements */}
      {[
        [22, 14, 1],
        [98, 20, 0.8],
        [104, 58, 0.6],
      ].map(([x, y, s]) => (
        <path
          key={`${x}-${y}`}
          d="M0 -5L1 -1L5 0L1 1L0 5L-1 1L-5 0L-1 -1Z"
          transform={`translate(${x} ${y}) scale(${s})`}
          style={{ fill: tone === "dark" ? "#FFE9A8" : OR }}
        />
      ))}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Ruban noué                                                          */
/* ------------------------------------------------------------------ */

export function Ribbon({
  width = 110,
  tone = "dark",
  className = "",
  style,
}: {
  width?: number;
  tone?: Tone;
  className?: string;
  style?: CSSProperties;
}) {
  const silk = useSvgId("silk");
  const edge = tone === "dark" ? "hsl(var(--bleu-5) / 0.7)" : B2;
  return (
    <svg width={width} height={(width * 60) / 120} viewBox="0 0 120 60" aria-hidden="true" className={className} style={style}>
      <defs>
        {tone === "dark" ? (
          <SilverGradient id={silk} angle={100} />
        ) : (
          <linearGradient id={silk} x1="0" y1="0" x2="1" y2="1">
            {stop("0%", B5)}
            {stop("50%", BLANC)}
            {stop("100%", B4)}
          </linearGradient>
        )}
      </defs>
      <path d="M60 26C64 38 70 48 80 56L74 57L70 52" style={{ fill: `url(#${silk})`, stroke: edge, strokeWidth: 0.8 }} />
      <path d="M60 26C56 38 50 48 40 56L46 57L50 52" style={{ fill: `url(#${silk})`, stroke: edge, strokeWidth: 0.8 }} />
      <path d="M60 26C48 8 24 6 22 20C20 34 44 36 60 26Z" style={{ fill: `url(#${silk})`, stroke: edge, strokeWidth: 0.8 }} />
      <path d="M60 26C72 8 96 6 98 20C100 34 76 36 60 26Z" style={{ fill: `url(#${silk})`, stroke: edge, strokeWidth: 0.8 }} />
      <path d="M58 24C46 14 32 14 30 20M62 24C74 14 88 14 90 20" style={{ fill: "none", stroke: edge, strokeWidth: 0.5 }} />
      <ellipse cx="60" cy="26" rx="6" ry="5" style={{ fill: `url(#${silk})`, stroke: edge, strokeWidth: 0.8 }} />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Arabesque (volute) pour les séparateurs                             */
/* ------------------------------------------------------------------ */

export function Flourish({
  color,
  mirrored = false,
  className = "",
}: {
  color: string;
  mirrored?: boolean;
  className?: string;
}) {
  return (
    <svg
      width="30"
      height="14"
      viewBox="0 0 30 14"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      style={mirrored ? { transform: "scaleX(-1)" } : undefined}
    >
      <path
        d="M0 7H12C17 7 19 2.5 23.5 2.5C27 2.5 28.5 5 27.5 7.2C26.5 9.4 23 9.4 22.4 7.2C21.9 5.6 23.6 4.6 24.8 5.6M12 7C15 7 16 10.5 19 11.2"
        style={{ fill: "none", stroke: color, strokeWidth: 1, strokeLinecap: "round" }}
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Pluie de pétales                                                    */
/* ------------------------------------------------------------------ */

const PETALS = [
  { left: 6, size: 14, duration: 19, delay: -2, drift: 40, opacity: 0.7 },
  { left: 16, size: 10, duration: 24, delay: -14, drift: -30, opacity: 0.5 },
  { left: 27, size: 16, duration: 21, delay: -8, drift: 50, opacity: 0.6 },
  { left: 38, size: 9, duration: 26, delay: -19, drift: -40, opacity: 0.45 },
  { left: 52, size: 13, duration: 20, delay: -5, drift: 30, opacity: 0.6 },
  { left: 63, size: 11, duration: 23, delay: -16, drift: -50, opacity: 0.5 },
  { left: 74, size: 15, duration: 18, delay: -11, drift: 40, opacity: 0.65 },
  { left: 84, size: 10, duration: 25, delay: -3, drift: -30, opacity: 0.5 },
  { left: 93, size: 12, duration: 22, delay: -9, drift: 35, opacity: 0.55 },
  { left: 45, size: 8, duration: 28, delay: -22, drift: 25, opacity: 0.4 },
  { left: 11, size: 8, duration: 27, delay: -12, drift: 30, opacity: 0.4 },
  { left: 69, size: 9, duration: 29, delay: -25, drift: -25, opacity: 0.4 },
];

type Petal = {
  left: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  opacity: number;
  spin?: number;
};

/* Pluie dense : pétales répartis sur toute la largeur (une colonne par pétale, légèrement décalée),
   avec taille, vitesse, dérive, rotation et opacité variées. Tirage fixe, identique à chaque rendu. */
function densePetals(total: number): Petal[] {
  let seed = 20270703;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const columns = Array.from({ length: total }, (_, i) => i);
  // colonnes mélangées : les pétales masqués sur petit écran restent répartis sur la largeur
  for (let i = total - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [columns[i], columns[j]] = [columns[j], columns[i]];
  }
  return columns.map((column) => {
    const duration = 11 + rand() * 12;
    return {
      left: Math.round(((column + 0.15 + rand() * 0.7) / total) * 1000) / 10,
      size: Math.round(7 + rand() * 10),
      duration: Math.round(duration * 10) / 10,
      // départ négatif étalé sur tout le cycle : la pluie est déjà installée et ne s'interrompt jamais
      delay: -Math.round(rand() * duration * 10) / 10,
      drift: Math.round((rand() < 0.5 ? -1 : 1) * (18 + rand() * 42)),
      opacity: Math.round((0.35 + rand() * 0.45) * 100) / 100,
      spin: Math.round((rand() < 0.5 ? -1 : 1) * (200 + rand() * 340)),
    };
  });
}

const DENSE_PETALS = densePetals(34);
/** Nombre de pétales conservés sur petit écran en pluie dense. */
const DENSE_MOBILE = 20;

export function PetalRain({
  count = 12,
  dense = false,
  className = "",
}: {
  count?: number;
  /** Pluie fournie qui suit l'écran pendant le défilement (section Réponse). */
  dense?: boolean;
  className?: string;
}) {
  const id = useSvgId("petal");
  const petals: Petal[] = dense ? DENSE_PETALS : PETALS.slice(0, count);
  const body = (
    <>
      <svg width="0" height="0" className="absolute">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            {stop("0%", BLANC)}
            {stop("50%", B5)}
            {stop("100%", B3)}
          </linearGradient>
        </defs>
      </svg>
      {petals.map((p, i) => (
        <span
          key={`${p.left}-${p.delay}`}
          className={dense ? `petal petal-dense${i >= DENSE_MOBILE ? " max-sm:!hidden" : ""}` : "petal"}
          style={
            {
              left: `${p.left}%`,
              width: p.size,
              height: p.size * 1.2,
              opacity: p.opacity,
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
              "--drift": `${p.drift}px`,
              ...(p.spin ? { "--spin": `${p.spin}deg` } : {}),
            } as CSSProperties
          }
        >
          <svg viewBox="0 0 20 24" width="100%" height="100%">
            <path d="M10 0C17 6 19 15 10 24C1 15 3 6 10 0Z" style={{ fill: `url(#${id})` }} />
            <path d="M10 3C10 10 10 16 10 21" style={{ stroke: "hsl(var(--bleu-2) / 0.35)", strokeWidth: 0.6, fill: "none" }} />
          </svg>
        </span>
      ))}
    </>
  );
  if (dense) {
    // Le cadre collant garde la pluie à la hauteur de l'écran tout au long d'une section plus haute que lui
    return (
      <div aria-hidden="true" className={`petal-rain no-print pointer-events-none absolute inset-0 ${className}`}>
        <div className="sticky top-0 h-[100dvh] overflow-hidden">{body}</div>
      </div>
    );
  }
  return (
    <div aria-hidden="true" className={`petal-rain no-print pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {body}
    </div>
  );
}
