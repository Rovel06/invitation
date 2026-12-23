import { Flourish, Heart, WeddingRings } from "./Ornaments";

/** Séparateur romantique : filets, arabesques et, au centre, un cœur, des alliances ou un libellé */
export default function DecoDivider({
  label,
  tone = "light",
  center = "heart",
  className = "",
}: {
  label?: string;
  tone?: "light" | "dark";
  center?: "heart" | "rings";
  className?: string;
}) {
  const color = tone === "dark" ? "hsl(var(--bleu-5))" : "hsl(var(--bleu-3))";
  const labelColor = tone === "dark" ? "hsl(var(--bleu-5))" : "hsl(var(--bleu-2))";
  return (
    <div className={`blue-rule ${className}`} style={{ color, gap: "0.3rem" }}>
      <Flourish color={color} />
      {label ? (
        <span className="eyebrow mx-1 shrink-0" style={{ color: labelColor }}>
          {label}
        </span>
      ) : center === "rings" ? (
        <WeddingRings width={54} tone={tone} className="mx-1 shrink-0" />
      ) : (
        <Heart size={13} tone={tone} className="heart-beat mx-0.5 shrink-0" />
      )}
      <Flourish color={color} mirrored />
    </div>
  );
}
