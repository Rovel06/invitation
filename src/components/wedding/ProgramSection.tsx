import SectionReveal from "./SectionReveal";
import DecoDivider from "./DecoDivider";
import Backdrop from "./Backdrop";
import { FloralSprig, Heart, WeddingRings } from "./Ornaments";
import { Flower2, Music, Sparkles, Wine } from "lucide-react";

type Icon = React.ComponentType<{ className?: string; strokeWidth?: number }>;

interface ProgramDay {
  label: string;
  date: string;
  city: string;
  events: { hour: string; title: string; description: string; icon: Icon }[];
}

const PROGRAM: ProgramDay[] = [
  {
    label: "Jour I",
    date: "Mardi 22 juin 2027",
    city: "Dschang",
    events: [
      {
        hour: "17h",
        title: "Dot au village FOMOPEA",
        description:
          "Début de la célébration à partir de 17h dans le village FOMOPEA à Dschang.",
        icon: Flower2,
      },
    ],
  },
  {
    label: "Jour II",
    date: "Samedi 26 juin 2027",
    city: "Yaoundé",
    events: [
      {
        hour: "12h",
        title: "Cérémonie civile",
        description: "Mariage civil à la mairie d'Efoulan, Yaoundé 6.",
        icon: Sparkles,
      },
      {
        hour: "17h",
        title: "Vin d'honneur",
        description: "Célébration au Platinium Lounge à Tamtam.",
        icon: Wine,
      },
      {
        hour: "20h",
        title: "Soirée",
        description: "Soirée festive à la Salle de fête de Kamthe Hôtel.",
        icon: Music,
      },
    ],
  },
];

export default function ProgramSection() {
  return (
    <section
      id="programme"
      className="relative overflow-hidden px-6 py-20 sm:py-28 print:break-before-page print:py-8"
      style={{ background: "hsl(var(--bleu-ciel))" }}
    >
      <Backdrop
        variant={2}
        orbs={[
          { x: "15%", y: "30%", size: 460, opacity: 0.55 },
          { x: "85%", y: "70%", size: 460, opacity: 0.55 },
          { x: "50%", y: "100%", size: 520, tint: 4, opacity: 0.18 },
        ]}
        art={[
          { kind: "rose", side: "left", top: "62%", size: 340 },
          { kind: "rings", side: "right", top: "38%", size: 300, rotate: 8 },
        ]}
      />
      <FloralSprig flip="y" className="absolute left-0 top-0 w-28 opacity-45 sm:w-48" />
      <FloralSprig flip="xy" className="absolute right-0 top-0 w-28 opacity-45 sm:w-48" />
      <SectionReveal className="relative mx-auto max-w-sm sm:max-w-xl lg:max-w-5xl">
        <div className="text-center">
          <p className="eyebrow" style={{ color: "hsl(var(--bleu-1))" }}>
            22 &amp; 26 juin 2027
          </p>
          <h2
            className="mt-3 font-display text-[2.3rem] font-normal leading-tight sm:text-[3rem]"
            style={{ color: "hsl(var(--bleu-1))" }}
          >
            Programme des
            <br />
            <em className="font-light">célébrations</em>
          </h2>
          <DecoDivider className="mx-auto mt-6 w-56" />
        </div>

        <div className="mt-10 grid gap-10 sm:mt-14 lg:grid-cols-2 lg:gap-12">
          {PROGRAM.map((day) => (
            <div key={day.date} className="avoid-break">
              <div className="mb-4 flex items-baseline justify-between gap-3 border-b pb-3" style={{ borderColor: "hsl(var(--bleu-1) / 0.15)" }}>
                <div>
                  <p className="eyebrow text-[0.6rem]" style={{ color: "hsl(var(--bleu-1))" }}>
                    {day.label}
                  </p>
                  <p className="font-display text-xl font-medium" style={{ color: "hsl(var(--bleu-1))" }}>
                    {day.date}
                  </p>
                </div>
                <p className="font-display text-base italic" style={{ color: "hsl(var(--bleu-1))" }}>
                  {day.city}
                </p>
              </div>

              <ol className="space-y-3">
                {day.events.map((event, i) => {
                  const Icon = event.icon;
                  return (
                    <li key={event.title}>
                      <SectionReveal
                        delay={`${i * 90}ms`}
                        className="paper-card flex items-center gap-4 p-4"
                      >
                        <div className="w-14 shrink-0 text-center">
                          <p
                            className="font-display text-[1.75rem] font-medium leading-none"
                            style={{ color: "hsl(var(--bleu-1))" }}
                          >
                            {event.hour}
                          </p>
                          <Icon
                            className="mx-auto mt-2 h-4 w-4 text-[hsl(var(--bleu-2))]"
                            strokeWidth={1.5}
                          />
                        </div>
                        <div className="h-12 w-px shrink-0" style={{ background: "hsl(var(--filet))" }} />
                        <div className="min-w-0">
                          <h3
                            className="font-display text-[1.2rem] font-semibold leading-tight"
                            style={{ color: "hsl(var(--bleu-1))" }}
                          >
                            {event.title}
                          </h3>
                          <p className="mt-1 text-[0.82rem] leading-relaxed text-muted-foreground">
                            {event.description}
                          </p>
                        </div>
                      </SectionReveal>
                    </li>
                  );
                })}
              </ol>

              {/* Sur ordinateur, le Jour I n'a qu'un événement : un panneau décoratif équilibre la colonne */}
              {day.events.length === 1 && (
                <div
                  aria-hidden="true"
                  className="relative mt-3 hidden h-[15.5rem] flex-col items-center justify-center overflow-hidden rounded-[1.25rem] lg:flex"
                  style={{
                    background:
                      "linear-gradient(180deg, hsl(0 0% 100% / 0.85), hsl(var(--bleu-5) / 0.35))",
                    boxShadow:
                      "inset 0 0 0 1px hsl(var(--bleu-5) / 0.7), 0 18px 40px -26px hsl(var(--bleu-1) / 0.35)",
                  }}
                >
                  <div
                    className="pointer-events-none absolute inset-2 rounded-[1rem]"
                    style={{ border: "1px solid hsl(var(--bleu-5) / 0.8)" }}
                  />
                  {/* arche en filigrane */}
                  <div
                    className="pointer-events-none absolute bottom-2 left-1/2 top-5 w-56 -translate-x-1/2 rounded-t-full"
                    style={{
                      border: "1px dashed hsl(var(--bleu-4) / 0.55)",
                      borderBottom: "none",
                      background: "linear-gradient(180deg, hsl(0 0% 100% / 0.6), transparent)",
                    }}
                  />
                  <WeddingRings width={110} tone="light" className="relative" />
                  <p
                    className="relative mt-3 font-display text-2xl font-light tracking-[0.3em]"
                    style={{ color: "hsl(var(--bleu-1))" }}
                  >
                    22 · 06 · 2027
                  </p>
                  <div className="relative mt-2 flex items-center gap-2">
                    <Heart size={9} />
                    <span className="eyebrow text-[0.6rem]" style={{ color: "hsl(var(--bleu-1))" }}>
                      {day.city}
                    </span>
                    <Heart size={9} />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </SectionReveal>
    </section>
  );
}
