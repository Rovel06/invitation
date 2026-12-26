/**
 * Arrière-plan décoratif des sections claires.
 * Occupe les espaces vides sans gêner la lecture :
 * - une composition fluide (formes organiques, rubans de courbes, orbites,
 *   verre dépoli, grain), visible sur les bords et adoucie au centre ;
 * - des halos translucides (dégradés de bleus) pour le relief ;
 * - de grandes illustrations au trait fin dans les marges (ordinateur et tablette).
 * Toujours placé sous le contenu (z-0) et invisible pour les lecteurs d'écran.
 */
import { useId, type CSSProperties } from "react";
import { FloralSprig, OR } from "./Ornaments";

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

/** Alliances au trait fin (or), grand format */
function LineRings({ style }: { style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 200 140" style={style} aria-hidden="true">
      <g style={{ fill: "none", stroke: OR, strokeWidth: 0.9 }}>
        <ellipse cx="78" cy="84" rx="46" ry="42" />
        <ellipse cx="78" cy="84" rx="40" ry="36" style={{ strokeWidth: 0.5 }} />
        <ellipse cx="122" cy="84" rx="46" ry="42" />
        <ellipse cx="122" cy="84" rx="40" ry="36" style={{ strokeWidth: 0.5 }} />
        <path d="M66 36L71 28H85L90 36L78 50Z" />
        <path d="M66 36H90M71 28L75 36L78 50M85 28L81 36L78 50" style={{ strokeWidth: 0.5 }} />
        <path d="M150 22l1.4 4 4 1.4-4 1.4-1.4 4-1.4-4-4-1.4 4-1.4z" style={{ fill: OR, stroke: "none" }} />
        <path d="M40 30l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" style={{ fill: OR, stroke: "none" }} />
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

/** Grain très léger (bruit SVG rasterisé une seule fois par le navigateur). */
const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.02 0 0 0 0 0.27 0 0 0 0 0.65 0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

/** Miroirs appliqués à la composition : chaque section garde la même écriture, sans répétition. */
const FLIPS = ["none", "scaleX(-1)", "scaleY(-1)", "scale(-1,-1)"] as const;

/** Rubans de lignes courbes parallèles (soie, ondes), coupés au centre par le masque. */
function ribbon(n: number, build: (i: number) => string) {
  return Array.from({ length: n }, (_, i) => build(i));
}

/**
 * Composition fluide : formes organiques translucides, rubans de lignes courbes
 * et reflets nacrés. Étirée sur toute la section, trait toujours fin.
 */
function FluidLayer({ uid }: { uid: string }) {
  const g = (name: string) => `${name}-${uid}`;
  const topRibbon = ribbon(7, (i) => {
    const o = i * 15;
    return `M-40 ${300 + o}C140 ${250 + o * 0.6} 250 ${110 + o * 0.9} 420 ${40 + o * 0.5}S700 ${-30 + o * 0.4} 820 ${-60 + o * 0.3}`;
  });
  const bottomRibbon = ribbon(8, (i) => {
    const o = i * 13;
    return `M520 ${1060 - o * 0.2}C760 ${930 - o} 980 ${990 - o * 0.6} 1180 ${880 - o}S1420 ${700 - o * 0.8} 1500 ${640 - o * 0.7}`;
  });

  return (
    <svg
      className="absolute inset-0 h-full w-full"
      viewBox="0 0 1440 1000"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={g("blobA")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "hsl(var(--bleu-5))", stopOpacity: 0.5 }} />
          <stop offset="0.55" style={{ stopColor: "hsl(var(--bleu-ciel))", stopOpacity: 0.55 }} />
          <stop offset="1" style={{ stopColor: "hsl(var(--bleu-ciel))", stopOpacity: 0 }} />
        </linearGradient>
        <linearGradient id={g("blobB")} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: "hsl(var(--bleu-4))", stopOpacity: 0.28 }} />
          <stop offset="1" style={{ stopColor: "hsl(var(--bleu-5))", stopOpacity: 0 }} />
        </linearGradient>
        <linearGradient id={g("sheen")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: "#fff", stopOpacity: 0 }} />
          <stop offset="0.5" style={{ stopColor: "#fff", stopOpacity: 0.9 }} />
          <stop offset="1" style={{ stopColor: "#fff", stopOpacity: 0 }} />
        </linearGradient>
        <linearGradient id={g("lineTop")} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: "hsl(var(--bleu-3))", stopOpacity: 0 }} />
          <stop offset="0.4" style={{ stopColor: "hsl(var(--bleu-3))", stopOpacity: 0.32 }} />
          <stop offset="1" style={{ stopColor: "hsl(var(--bleu-4))", stopOpacity: 0 }} />
        </linearGradient>
        <linearGradient id={g("lineBottom")} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: "hsl(var(--bleu-4))", stopOpacity: 0 }} />
          <stop offset="0.55" style={{ stopColor: "hsl(var(--bleu-2))", stopOpacity: 0.26 }} />
          <stop offset="1" style={{ stopColor: "hsl(var(--bleu-3))", stopOpacity: 0.05 }} />
        </linearGradient>
      </defs>

      {/* grande forme fluide, en haut à droite, avec son double décalé (superposition) */}
      <path
        d="M960 -60C1110 -50 1240 30 1370 20C1490 10 1530 130 1500 280C1470 440 1380 540 1240 520C1100 500 1060 400 980 350C880 290 820 170 860 70C880 10 910 -62 960 -60Z"
        style={{ fill: `url(#${g("blobA")})` }}
      />
      <path
        d="M1010 -40C1150 -20 1270 60 1390 60C1500 60 1520 170 1490 300C1460 430 1390 500 1280 490C1160 478 1110 400 1040 350C960 292 900 190 930 100"
        style={{ fill: "none", stroke: `url(#${g("sheen")})`, strokeWidth: 1.4 }}
        vectorEffect="non-scaling-stroke"
      />

      {/* forme fluide secondaire, en bas à gauche */}
      <path
        d="M-60 620C60 600 170 660 260 740C350 820 420 900 400 1060H-60Z"
        style={{ fill: `url(#${g("blobB")})` }}
      />
      <path
        d="M-60 700C40 690 130 740 210 810C280 870 330 950 320 1060H-60Z"
        style={{ fill: "hsl(var(--bleu-ciel) / 0.55)" }}
      />

      {/* rubans de lignes courbes */}
      <g style={{ fill: "none", stroke: `url(#${g("lineTop")})`, strokeWidth: 0.8 }}>
        {topRibbon.map((d) => (
          <path key={d} d={d} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
      <g style={{ fill: "none", stroke: `url(#${g("lineBottom")})`, strokeWidth: 0.8 }}>
        {bottomRibbon.map((d, i) => (
          <path
            key={d}
            d={d}
            vectorEffect="non-scaling-stroke"
            style={{ strokeDasharray: i === 3 ? "2 6" : undefined }}
          />
        ))}
      </g>
    </svg>
  );
}

/** Orbites fines (cercles concentriques partiels) : rappel discret des alliances. */
function Orbits({ uid, style }: { uid: string; style: CSSProperties }) {
  return (
    <svg viewBox="0 0 400 400" style={style} aria-hidden="true">
      <defs>
        <linearGradient id={`orb-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "hsl(var(--bleu-3))", stopOpacity: 0.4 }} />
          <stop offset="1" style={{ stopColor: "hsl(var(--bleu-4))", stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <g style={{ fill: "none", stroke: `url(#orb-${uid})` }}>
        <circle cx="200" cy="200" r="190" style={{ strokeWidth: 0.8 }} />
        <circle cx="200" cy="200" r="150" style={{ strokeWidth: 0.6, strokeDasharray: "1.5 6" }} />
        <circle cx="200" cy="200" r="112" style={{ strokeWidth: 0.6 }} />
      </g>
      <circle cx="334" cy="66" r="3.5" style={{ fill: "hsl(var(--bleu-4) / 0.6)" }} />
      <circle cx="94" cy="306" r="2" style={{ fill: "hsl(var(--bleu-3) / 0.45)" }} />
    </svg>
  );
}

export default function Backdrop({
  art = [],
  orbs = [],
  pattern = true,
  variant = 0,
  className = "",
}: {
  art?: BackdropArt[];
  orbs?: BackdropOrb[];
  /** composition fluide (formes, rubans, orbites, grain) */
  pattern?: boolean;
  /** 0 à 3 : miroir de la composition, pour varier d'une section à l'autre */
  variant?: 0 | 1 | 2 | 3;
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");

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

      {/* composition fluide, effacée au centre pour la lisibilité */}
      {pattern && (
        <>
          <div
            className="absolute inset-0"
            style={{
              transform: FLIPS[variant],
              WebkitMaskImage: "radial-gradient(ellipse 55% 50% at 50% 50%, rgba(0,0,0,.25) 30%, #000 85%)",
              maskImage: "radial-gradient(ellipse 55% 50% at 50% 50%, rgba(0,0,0,.25) 30%, #000 85%)",
            }}
          >
            <FluidLayer uid={uid} />
            <Orbits
              uid={uid}
              style={{ position: "absolute", left: -170, top: "58%", width: 380, opacity: 0.8 }}
            />
            {/* disque de verre dépoli : relief et transparence */}
            <div
              className="absolute hidden rounded-full md:block"
              style={{
                right: "7%",
                top: "14%",
                width: 150,
                height: 150,
                background:
                  "linear-gradient(145deg, rgba(255,255,255,.7), hsl(var(--bleu-5) / 0.14) 60%, rgba(255,255,255,.2))",
                border: "1px solid rgba(255,255,255,.85)",
                boxShadow:
                  "0 24px 50px -24px hsl(var(--bleu-2) / 0.35), inset 0 1px 0 rgba(255,255,255,.9)",
                backdropFilter: "blur(6px)",
                WebkitBackdropFilter: "blur(6px)",
              }}
            />
            <div
              className="absolute hidden rounded-full md:block"
              style={{
                right: "calc(7% + 118px)",
                top: "calc(14% + 108px)",
                width: 46,
                height: 46,
                background: "linear-gradient(145deg, hsl(var(--bleu-5) / 0.45), hsl(var(--bleu-4) / 0.15))",
                border: "1px solid rgba(255,255,255,.8)",
              }}
            />
          </div>
          {/* grain léger, texture papier */}
          <div
            className="absolute inset-0 opacity-[0.05] mix-blend-multiply"
            style={{ backgroundImage: GRAIN, backgroundSize: "160px 160px" }}
          />
        </>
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
