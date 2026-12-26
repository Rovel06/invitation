/**
 * Silhouettes de tenues au trait (dress code), dans la palette de bleus.
 * Les tenues traditionnelles portent un motif textile stylisé et générique,
 * qui évoque le tissu de l'événement sans le représenter.
 */
import { useId } from "react";
import type { Outfit } from "./themeData";

const STROKE = "hsl(var(--bleu-2))";

function Defs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style={{ stopColor: "hsl(var(--bleu-5))", stopOpacity: 0.55 }} />
        <stop offset="1" style={{ stopColor: "hsl(var(--bleu-ciel))", stopOpacity: 0.9 }} />
      </linearGradient>
      <linearGradient id={`${id}-deep`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style={{ stopColor: "hsl(var(--bleu-3))", stopOpacity: 0.55 }} />
        <stop offset="1" style={{ stopColor: "hsl(var(--bleu-4))", stopOpacity: 0.3 }} />
      </linearGradient>
      <pattern id={`${id}-weave`} width="9" height="9" patternUnits="userSpaceOnUse">
        <path d="M4.5 0.8L8.2 4.5L4.5 8.2L0.8 4.5Z" style={{ fill: "none", stroke: "hsl(var(--bleu-2) / 0.45)", strokeWidth: 0.6 }} />
        <circle cx="4.5" cy="4.5" r="0.9" style={{ fill: "hsl(var(--bleu-1) / 0.4)" }} />
      </pattern>
    </defs>
  );
}

export default function Silhouette({ outfit, className = "" }: { outfit: Outfit; className?: string }) {
  const id = `sil-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const fill = `url(#${id}-fill)`;
  const deep = `url(#${id}-deep)`;
  const weave = `url(#${id}-weave)`;
  const line = { stroke: STROKE, strokeWidth: 1.1, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const skin = { fill: "hsl(var(--bleu-ciel))", ...line };

  return (
    <svg viewBox="0 0 80 160" className={className} aria-hidden="true">
      <Defs id={id} />
      {/* ombre au sol */}
      <ellipse cx="40" cy="154" rx="24" ry="3" style={{ fill: "hsl(var(--bleu-4) / 0.18)" }} />

      {outfit === "femme-traditionnelle" && (
        <g>
          <path d="M30 43L15 72L23 75L33 54Z" style={{ fill, ...line }} />
          <path d="M50 43L65 72L57 75L47 54Z" style={{ fill, ...line }} />
          <circle cx="40" cy="31" r="7.5" style={skin} />
          <path d="M37 37.5h6v4h-6z" style={skin} />
          <path d="M30 42Q40 39 50 42L54 60Q51 63 53 70L66 150Q40 156 14 150L27 70Q29 63 26 60Z" style={{ fill, ...line }} />
          <path d="M30 42Q40 39 50 42L54 60Q51 63 53 70L66 150Q40 156 14 150L27 70Q29 63 26 60Z" style={{ fill: weave }} />
          <path d="M27 70Q40 74 53 70" style={{ fill: "none", ...line }} />
          {/* foulard / coiffe */}
          <path d="M31.5 31C29 20 33 13.5 40 13C47.5 12.5 52 19 49.5 31C45 26.5 35.5 26.5 31.5 31Z" style={{ fill: deep, ...line }} />
          <path d="M48 19.5C53 12 61.5 14 59 21.5C57.5 25 52.5 25 48.5 23Z" style={{ fill: deep, ...line }} />
          <path d="M33 21Q40 17 48 20.5M32 26Q40 22 49.5 25" style={{ fill: "none", stroke: "hsl(var(--bleu-1) / 0.45)", strokeWidth: 0.7 }} />
        </g>
      )}

      {outfit === "homme-traditionnel" && (
        <g>
          <path d="M28 118L30 152H38L40 124L42 152H50L52 118Z" style={{ fill: deep, ...line }} />
          <circle cx="40" cy="31" r="7.5" style={skin} />
          <path d="M28 40Q40 37 52 40L68 66L60 71L54 59L56 119Q40 122 24 119L26 59L20 71L12 66Z" style={{ fill, ...line }} />
          <path d="M28 40Q40 37 52 40L68 66L60 71L54 59L56 119Q40 122 24 119L26 59L20 71L12 66Z" style={{ fill: weave }} />
          <path d="M35 40L40 54L45 40" style={{ fill: "none", ...line }} />
          {/* bonnet */}
          <path d="M32 26Q40 18 48 26L48.5 22Q40 14 31.5 22Z" style={{ fill: deep, ...line }} />
        </g>
      )}

      {outfit === "femme-soiree" && (
        <g>
          <path d="M33.5 43Q27 70 29.5 93" style={{ fill: "none", ...line }} />
          <path d="M46.5 43Q53 70 50.5 93" style={{ fill: "none", ...line }} />
          <circle cx="40" cy="19.5" r="4.5" style={{ fill: deep, ...line }} />
          <circle cx="40" cy="31" r="7.5" style={skin} />
          <path d="M37 37.5h6v4h-6z" style={skin} />
          <path d="M33 41Q40 39 47 41L49 70Q47 90 46 110Q52 135 61 150Q40 156 19 150Q28 135 34 110Q33 90 31 70Z" style={{ fill, ...line }} />
          <path d="M31.5 70Q40 73 48.5 70" style={{ fill: "none", ...line }} />
          <path d="M46 112Q49 132 55 148" style={{ fill: "none", stroke: "hsl(var(--bleu-2) / 0.4)", strokeWidth: 0.8 }} />
        </g>
      )}

      {outfit === "homme-soiree" && (
        <g>
          <path d="M24 97L26 152H37L40 106L43 152H54L56 97Z" style={{ fill: deep, ...line }} />
          <path d="M27 42L20 92L26 94L31 56Z" style={{ fill, ...line }} />
          <path d="M53 42L60 92L54 94L49 56Z" style={{ fill, ...line }} />
          <circle cx="40" cy="31" r="7.5" style={skin} />
          <path d="M27 41Q40 38 53 41L57 99H23Z" style={{ fill, ...line }} />
          <path d="M36 40.5L40 62L44 40.5Z" style={{ fill: "#fff", ...line }} />
          <path d="M39.3 44H40.7L41.6 57L40 60L38.4 57Z" style={{ fill: STROKE }} />
          <path d="M36 40.5L33 52L38 50M44 40.5L47 52L42 50" style={{ fill: "none", ...line }} />
          <path d="M33 24Q40 17 47 24Q46 21 40 21Q34 21 33 24Z" style={{ fill: deep, ...line }} />
        </g>
      )}
    </svg>
  );
}
