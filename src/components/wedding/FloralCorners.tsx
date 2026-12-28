import type { CSSProperties } from "react";

/**
 * Bouquets de fleurs bleues dans deux angles opposés d'un écran :
 * en haut à gauche et en bas à droite, comme sur l'écran Thème.
 * Les paires 2 à 4 sont des variantes des deux bouquets d'origine.
 * Pour utiliser d'autres images, remplacer les fichiers dans public/images.
 */
const PAIRS = {
  1: { top: "/images/fleurs-haut-gauche.png", bottom: "/images/fleurs-bas-droite.png", topScale: 1, bottomScale: 1 },
  2: { top: "/images/fleurs-haut-gauche-2.png", bottom: "/images/fleurs-bas-droite-2.png", topScale: 1.15, bottomScale: 0.8 },
  3: { top: "/images/fleurs-haut-gauche-3.png", bottom: "/images/fleurs-bas-droite-3.png", topScale: 1.4, bottomScale: 1.05 },
  4: { top: "/images/fleurs-haut-gauche-4.png", bottom: "/images/fleurs-bas-droite-4.png", topScale: 1.15, bottomScale: 1.35 },
} as const;

export default function FloralCorners({
  variant = 1,
  opacity = 0.9,
}: {
  variant?: keyof typeof PAIRS;
  opacity?: number;
}) {
  const pair = PAIRS[variant];
  return (
    <>
      <img
        src={pair.top}
        alt=""
        aria-hidden="true"
        loading="lazy"
        className="fleurs-haut-gauche"
        style={{ "--fleurs": pair.topScale } as CSSProperties}
      />
      <img
        src={pair.bottom}
        alt=""
        aria-hidden="true"
        loading="lazy"
        className="fleurs-bas-droite"
        style={{ "--fleurs": pair.bottomScale, opacity } as CSSProperties}
      />
    </>
  );
}
