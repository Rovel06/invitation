import { useCountdown } from "@/hooks/useCountdown";
import SectionReveal from "./SectionReveal";

function Unit({ value, label }: { value: number; label: string }) {
  return (
    <div
      className="flex min-w-0 flex-col items-center justify-center rounded-xl px-1 py-3 backdrop-blur-md"
      style={{
        background: "hsl(var(--bleu-brume) / 0.07)",
        border: "1px solid hsl(var(--bleu-5) / 0.28)",
      }}
    >
      <span
        className="font-display text-[1.9rem] font-medium leading-none tabular-nums lining-nums"
        style={{ color: "hsl(var(--bleu-brume))" }}
      >
        {String(value).padStart(2, "0")}
      </span>
      <span
        className="mt-1.5 text-[0.55rem] font-semibold uppercase tracking-[0.12em] min-[360px]:tracking-[0.22em]"
        style={{ color: "hsl(var(--bleu-5))" }}
      >
        {label}
      </span>
    </div>
  );
}

export default function Countdown() {
  const { days, hours, minutes, seconds } = useCountdown();
  const isOver = days === 0 && hours === 0 && minutes === 0 && seconds === 0;

  return (
    <SectionReveal className="mx-auto w-full text-center" delay="460ms">
      <h2
        className="font-display text-lg italic leading-none"
        style={{ color: "hsl(var(--bleu-ciel) / 0.85)" }}
      >
        Plus que...
      </h2>

      {isOver ? (
        <p className="mt-4 font-display text-xl italic" style={{ color: "hsl(var(--bleu-brume))" }}>
          Le grand jour est arrivé !
        </p>
      ) : (
        <div className="mx-auto mt-4 grid max-w-[24rem] grid-cols-4 gap-2 sm:gap-3">
          <Unit value={days} label="Jours" />
          <Unit value={hours} label="Heures" />
          <Unit value={minutes} label="Minutes" />
          <Unit value={seconds} label="Secondes" />
        </div>
      )}
    </SectionReveal>
  );
}
