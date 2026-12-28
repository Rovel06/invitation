import SectionReveal from "./SectionReveal";
import DecoDivider from "./DecoDivider";
import Backdrop from "./Backdrop";
import ThemeBlock from "./ThemeBlock";
import ScreenLinksBar from "./ScreenLinksBar";

const DAYS = [
  { weekday: "Samedi", day: "26", month: "juin 2027", city: "Dschang", label: "La dot" },
  { weekday: "Samedi", day: "03", month: "juillet 2027", city: "Yaoundé", label: "Civil & soirée" },
];

export default function BeforeProgramSection() {
  return (
    <section
      id="avant-programme"
      aria-label="Deux célébrations, thème et dress code"
      className="paper-grain relative overflow-hidden px-6 pb-16 pt-28 sm:pb-24 sm:pt-36 print:min-h-[100vh]"
      style={{ background: "hsl(var(--bleu-brume))" }}
    >
      <Backdrop
        variant={1}
        orbs={[
          { x: "50%", y: "45%", size: 520, opacity: 0.3 },
          { x: "88%", y: "20%", size: 360, tint: 4, opacity: 0.16 },
          { x: "12%", y: "82%", size: 380, tint: 4, opacity: 0.16 },
        ]}
        art={[
          { kind: "rings", side: "right", top: "30%", size: 320, rotate: -6 },
          { kind: "arches", side: "left", top: "66%", size: 250 },
        ]}
      />
      <img
        src="/images/fleurs-haut-gauche.png"
        alt=""
        aria-hidden="true"
        className="fleurs-haut-gauche"
      />
      <img
        src="/images/fleurs-bas-droite.png"
        alt=""
        aria-hidden="true"
        className="fleurs-bas-droite opacity-90"
      />

      <SectionReveal className="relative z-10 mx-auto max-w-sm text-center sm:max-w-xl">
        <p className="eyebrow" style={{ color: "hsl(var(--bleu-2))" }}>
          Moment fort
        </p>
        <h2
          className="mt-3 font-display text-[2.1rem] font-normal italic leading-tight sm:text-[2.8rem]"
          style={{ color: "hsl(var(--bleu-1))" }}
        >
          Deux villes,
          <br />
          deux célébrations
        </h2>
        <p className="mx-auto mt-4 max-w-[18rem] text-sm leading-relaxed text-muted-foreground sm:max-w-sm sm:text-base">
          Deux célébrations inoubliables : un premier rendez-vous à Dschang puis
          une journée festive à Yaoundé.
        </p>

        <div className="mx-auto mt-8 grid max-w-md grid-cols-2 gap-3 sm:mt-10 sm:gap-5">
          {DAYS.map((d) => (
            <div key={d.day} className="paper-card avoid-break px-3 pb-5 pt-4">
              <p className="eyebrow text-[0.6rem]" style={{ color: "hsl(var(--bleu-2))" }}>
                {d.weekday}
              </p>
              <p
                className="mt-1 font-display text-[3.2rem] font-light leading-none"
                style={{ color: "hsl(var(--bleu-1))" }}
              >
                {d.day}
              </p>
              <p className="font-display text-base italic" style={{ color: "hsl(var(--bleu-1))" }}>
                {d.month}
              </p>
              <DecoDivider className="mx-auto my-3 w-[5.5rem]" />
              <p className="text-sm font-semibold" style={{ color: "hsl(var(--bleu-1))" }}>
                {d.city}
              </p>
              <p className="text-xs text-muted-foreground">{d.label}</p>
            </div>
          ))}
        </div>
      </SectionReveal>

      <ThemeBlock />

      <ScreenLinksBar current="theme" />
    </section>
  );
}
