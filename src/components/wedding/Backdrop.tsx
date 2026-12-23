/**
 * Arrière-plan décoratif des sections claires.
 * Occupe les espaces vides sans gêner la lecture :
 * - un treillis géométrique fin, visible sur les bords et effacé au centre ;
 * - des halos translucides (dégradés de bleus) pour le relief ;
 * - de grandes illustrations au trait fin dans les marges (ordinateur et tablette).
 * Toujours placé sous le contenu (z-0) et invisible pour les lecteurs d'écran.
 */
import { useId, type CSSProperties } from "react";
import { FloralSprig } from "./Ornaments";

type Side = "left" | "right";

export interface BackdropArt {
  kind: "rings" | "arches" | "rose";
  side: Side;
  /** position verticale, en % de la hauteur de la section */
  top: string;
  /** largeur en px */
  size?: number;
  rotate?: number;
}

export interface BackdropOrb {
  x: string;
  y: string;
  size: number;
  /** 4 ou 5 : bleu de la palette utilisé */
  tint?: 4 | 5;
  opacity?: number;
}

const B3 = "hsl(var(--bleu-3))";
const B4 = "hsl(var(--bleu-4))";

/** Alliances au trait fin, grand format */
function LineRings({ style }: { style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 200 140" style={style} aria-hidden="true">
      <g style={{ fill: "none", stroke: B3, strokeWidth: 0.9 }}>
        <ellipse cx="78" cy="84" rx="46" ry="42" />
        <ellipse cx="78" cy="84" rx="40" ry="36" style={{ strokeWidth: 0.5 }} />
        <ellipse cx="122" cy="84" rx="46" ry="42" />
        <ellipse cx="122" cy="84" rx="40" ry="36" style={{ strokeWidth: 0.5 }} />
        <path d="M66 36L71 28H85L90 36L78 50Z" />
        <path d="M66 36H90M71 28L75 36L78 50M85 28L81 36L78 50" style={{ strokeWidth: 0.5 }} />
        <path d="M150 22l1.4 4 4 1.4-4 1.4-1.4 4-1.4-4-4-1.4 4-1.4z" style={{ fill: B4, stroke: "none" }} />
        <path d="M40 30l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" style={{ fill: B4, stroke: "none" }} />
      </g>
    </svg>
  );
}

/** Arches imbriquées : motif architectural très utilisé en 2027 */
function LineArches({ style }: { style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 160 220" style={style} aria-hidden="true">
      <g style={{ fill: "none", stroke: B3, strokeWidth: 0.9 }}>
        {[0, 14, 28, 42].map((d) => (
          <path
            key={d}
            d={`M${10 + d} 220V${90 + d * 0.4}A${70 - d} ${70 - d} 0 0 1 ${150 - d} ${90 + d * 0.4}V220`}
            style={{ strokeWidth: d === 0 ? 1 : 0.6, strokeDasharray: d === 28 ? "2 4" : undefined }}
          />
        ))}
        <circle cx="80" cy="64" r="3" style={{ fill: B4, stroke: "none" }} />
        <path d="M80 40v10M75 45h10" style={{ strokeWidth: 0.6 }} />
      </g>
    </svg>
  );
}

export default function Backdrop({
  art = [],
  orbs = [],
  pattern = true,
  className = "",
}: {
  art?: BackdropArt[];
  orbs?: BackdropOrb[];
  pattern?: boolean;
  className?: string;
}) {
  const patternId = `lattice-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 z-0 overflow-hidden ${className}`}>
      {/* halos translucides */}
      {orbs.map((o) => (
        <div
          key={`${o.x}-${o.y}`}
          className="absolute rounded-full blur-3xl"
          style={{
            left: o.x,
            top: o.y,
            width: o.size,
            height: o.size,
            transform: "translate(-50%, -50%)",
            background: `radial-gradient(circle, hsl(var(--bleu-${o.tint ?? 5}) / ${o.opacity ?? 0.35}), transparent 70%)`,
          }}
        />
      ))}

      {/* treillis géométrique, effacé au centre pour la lisibilité */}
      {pattern && (
        <svg
          className="absolute inset-0 h-full w-full"
          style={{
            WebkitMaskImage: "radial-gradient(ellipse 60% 55% at 50% 50%, transparent 35%, #000 100%)",
            maskImage: "radial-gradient(ellipse 60% 55% at 50% 50%, transparent 35%, #000 100%)",
          }}
        >
          <defs>
            <pattern id={patternId} width="44" height="44" patternUnits="userSpaceOnUse">
              <path
                d="M22 0L44 22L22 44L0 22Z"
                style={{ fill: "none", stroke: "hsl(var(--bleu-3) / 0.13)", strokeWidth: 0.7 }}
              />
              <circle cx="22" cy="22" r="1.3" style={{ fill: "hsl(var(--bleu-3) / 0.22)" }} />
              <circle cx="0" cy="0" r="0.9" style={{ fill: "hsl(var(--bleu-4) / 0.3)" }} />
            </pattern>
          </defs>
          <rect width="100%" height="100%" style={{ fill: `url(#${patternId})` }} />
        </svg>
      )}

      {/* illustrations au trait fin dans les marges (grands écrans, là où la marge est assez large) */}
      {art.map((a) => {
        const size = a.size ?? 300;
        const pos: CSSProperties = {
          position: "absolute",
          top: a.top,
          width: size,
          opacity: 0.55,
          transform: `translateY(-50%) rotate(${a.rotate ?? 0}deg)`,
          [a.side]: -size * 0.38,
        };
        const key = `${a.kind}-${a.side}-${a.top}`;
        if (a.kind === "rose") {
          return (
            <div key={key} className="hidden xl:block" style={pos}>
              <FloralSprig tone="line" flip={a.side === "right" ? "x" : "none"} className="w-full" />
            </div>
          );
        }
        return (
          <div key={key} className="hidden xl:block" style={pos}>
            {a.kind === "rings" ? <LineRings style={{ width: "100%" }} /> : <LineArches style={{ width: "100%" }} />}
          </div>
        );
      })}
    </div>
  );
}
