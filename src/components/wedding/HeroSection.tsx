import SectionReveal from "./SectionReveal";
import Countdown from "./Countdown";
import DecoDivider from "./DecoDivider";
import { FloralSprig, PetalRain } from "./Ornaments";
import { ArrowDown } from "lucide-react";

const HERO_IMAGE =
  "https://miaoda-site-img.s3cdn.medo.dev/images/KLing_eab9c6ac-6678-4b9e-9493-a6b525e8bc0d.jpg";

const CELEBRATIONS = [
  { date: "22 juin", city: "Dschang", detail: "Dot au village FOMOPEA" },
  { date: "26 juin", city: "Yaoundé", detail: "Civil et soirée à Yaoundé" },
];

export default function HeroSection() {
  return (
    <section
      id="accueil"
      className="print-page relative flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden"
      style={{ background: "hsl(225 55% 13%)" }}
    >
      {/* Voile bleu nuit sur la photo (fond sombre d'origine) */}
      <div className="absolute inset-0 z-0">
        <img
          src={HERO_IMAGE}
          alt="Décor floral bleu romantique de mariage"
          className="h-full w-full scale-105 object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, hsl(225 55% 13% / 0.72) 0%, hsl(225 55% 13% / 0.6) 40%, hsl(225 55% 10% / 0.92) 100%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(120% 70% at 50% 35%, transparent 30%, hsl(225 60% 8% / 0.55) 100%)",
          }}
        />
      </div>

      {/* Pétales qui tombent et bouquets de roses argentés dans les angles */}
      <PetalRain className="z-[15]" />
      <FloralSprig
        tone="dark"
        className="absolute bottom-0 left-0 z-[12] w-40 opacity-75 sm:w-64 lg:w-80"
      />
      <FloralSprig
        tone="dark"
        flip="x"
        className="absolute bottom-0 right-0 z-[12] w-40 opacity-75 sm:w-64 lg:w-80"
      />

      <div className="arch-frame pointer-events-none absolute inset-x-5 top-5 bottom-5 z-10 sm:inset-x-auto sm:left-1/2 sm:w-[36rem] sm:-translate-x-1/2" />
      <div className="arch-frame-inner pointer-events-none absolute inset-x-[1.6rem] top-[1.6rem] bottom-[1.6rem] z-10 sm:inset-x-auto sm:left-1/2 sm:w-[35.3rem] sm:-translate-x-1/2" />

      <div className="relative z-20 mx-auto flex w-full max-w-sm flex-col items-center px-8 pb-32 pt-24 text-center sm:pb-40 lg:pb-12 min-[360px]:px-10 sm:max-w-[30rem] sm:px-6 sm:pt-28">
        <SectionReveal delay="0ms">
          <span
            className="monogram h-14 w-14 text-xl"
            style={{ color: "hsl(var(--bleu-5))" }}
            aria-hidden="true"
          >
            A<span className="mx-[1px] text-sm not-italic opacity-70">&</span>G
          </span>
        </SectionReveal>

        <SectionReveal delay="120ms">
          <p
            className="eyebrow mt-7 max-w-[17rem] leading-[1.9] sm:max-w-none"
            style={{ color: "hsl(var(--bleu-ciel) / 0.85)" }}
          >
            Vous êtes cordialement invités au mariage de
          </p>
        </SectionReveal>

        <SectionReveal delay="240ms">
          <h1
            className="mt-5 font-display font-light italic leading-[0.95]"
            style={{ color: "hsl(var(--bleu-brume))" }}
          >
            <span className="block text-[clamp(2.6rem,13vw,3.4rem)] tracking-[-0.01em] sm:text-[4.4rem]">Ariane Dora</span>
            <span className="shine-text my-1 block text-[2.6rem] not-italic font-normal">&amp;</span>
            <span className="block text-[clamp(2.6rem,13vw,3.4rem)] tracking-[-0.01em] sm:text-[4.4rem]">Ghislain</span>
          </h1>
        </SectionReveal>

        <SectionReveal delay="360ms" className="w-full">
          <DecoDivider tone="dark" center="rings" className="mx-auto my-6 w-64 max-w-full" />
          <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-4">
            {CELEBRATIONS.map((c, i) => (
              <div key={c.date} className={i === 1 ? "col-start-3" : ""}>
                <p
                  className="font-display text-[1.7rem] font-medium leading-none"
                  style={{ color: "hsl(var(--bleu-brume))" }}
                >
                  {c.date}
                </p>
                <p className="eyebrow mt-2" style={{ color: "hsl(var(--bleu-5))" }}>
                  {c.city}
                </p>
                <p
                  className="mt-2 font-display text-[0.98rem] italic leading-snug"
                  style={{ color: "hsl(var(--bleu-ciel) / 0.8)" }}
                >
                  {c.detail}
                </p>
              </div>
            ))}
            <div
              className="col-start-2 row-start-1 h-full w-px"
              style={{
                background:
                  "linear-gradient(180deg, transparent, hsl(var(--bleu-5) / 0.6), transparent)",
              }}
            />
          </div>
          <p
            className="mt-6 font-display text-[1.05rem] tracking-[0.6em]"
            style={{ color: "hsl(var(--bleu-5))" }}
          >
            2027
          </p>
        </SectionReveal>

        <div className="no-print mt-8 w-full">
          <Countdown />
        </div>

        <SectionReveal delay="560ms" className="no-print">
          <button
            type="button"
            onClick={() => {
              document.getElementById("programme")?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            }}
            aria-label="Découvrir le programme"
            className="group mt-8 inline-flex flex-col items-center gap-2 focus-visible:outline-none"
          >
            <span className="eyebrow text-[0.6rem]" style={{ color: "hsl(var(--bleu-ciel) / 0.7)" }}>
              Le programme
            </span>
            <span
              className="inline-flex h-12 w-12 items-center justify-center rounded-full transition-transform duration-300 group-hover:translate-y-1 group-focus-visible:ring-2 group-focus-visible:ring-[hsl(var(--bleu-5))] group-active:scale-95"
              style={{
                background:
                  "linear-gradient(145deg, hsl(var(--bleu-5)), hsl(var(--bleu-3)))",
                color: "hsl(var(--bleu-1))",
                boxShadow:
                  "0 0 0 1px hsl(var(--bleu-5) / 0.5), 0 0 0 6px hsl(var(--bleu-5) / 0.08), 0 10px 24px hsl(var(--bleu-1) / 0.6)",
              }}
            >
              <ArrowDown className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </span>
          </button>
        </SectionReveal>
      </div>
    </section>
  );
}
