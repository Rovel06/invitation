import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ClipboardCheck,
  ImagePlus,
  MapPin,
} from "lucide-react";
import SectionReveal from "./SectionReveal";
import DecoDivider from "./DecoDivider";
import Backdrop from "./Backdrop";
import FloralCorners from "./FloralCorners";
import { FloralSprig, Heart, PetalRain, Ribbon } from "./Ornaments";
import {
  COUPLE_PHOTOS,
  STORY_CHAPTERS,
  STORY_INTRO,
  STORY_QUOTE,
  type StoryChapter,
} from "./storyData";

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

/** Emplacement photo : affiche l'image si elle existe, sinon un cadre d'attente soigné */
function PhotoSlot({
  src,
  alt,
  shape = "rounded",
  label = "Votre photo ici",
  position,
  className = "",
}: {
  src?: string;
  /** Cadrage de l'image dans le cadre (object-position) */
  position?: string;
  alt: string;
  shape?: "rounded" | "arch";
  label?: string;
  className?: string;
}) {
  const radius =
    shape === "arch" ? "rounded-t-full rounded-b-[1.25rem]" : "rounded-[1.25rem]";

  return (
    <div
      className={`group relative overflow-hidden ${radius} ${className}`}
      style={{
        boxShadow:
          "0 20px 40px -26px hsl(var(--bleu-1) / 0.45), 0 0 0 1px hsl(var(--bleu-5) / 0.35)",
      }}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          style={position ? { objectPosition: position } : undefined}
          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
        />
      ) : (
        <div
          role="img"
          aria-label={`${alt} (emplacement photo)`}
          className="flex h-full w-full flex-col items-center justify-center gap-2 text-center"
          style={{
            background:
              "radial-gradient(120% 90% at 50% 0%, hsl(0 0% 100%), hsl(var(--bleu-ciel)) 70%)",
          }}
        >
          <span
            className="flex h-11 w-11 items-center justify-center rounded-full transition-transform duration-500 group-hover:scale-110"
            style={{
              border: "1px solid hsl(var(--bleu-2) / 0.4)",
              color: "hsl(var(--bleu-2))",
            }}
          >
            <ImagePlus className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </span>
          <span
            className="eyebrow px-3 text-[0.55rem] leading-relaxed tracking-[0.2em]"
            style={{ color: "hsl(var(--bleu-1) / 0.75)" }}
          >
            {label}
          </span>
        </div>
      )}
      {/* filet clair intérieur */}
      <div
        className={`pointer-events-none absolute inset-2 ${radius}`}
        style={{ border: "1px solid hsl(var(--bleu-brume) / 0.55)" }}
      />
    </div>
  );
}

function Chapter({
  chapter,
  index,
  active,
}: {
  chapter: StoryChapter;
  index: number;
  active: boolean;
}) {
  const reversed = index % 2 === 1;
  const isLast = index === STORY_CHAPTERS.length - 1;

  return (
    <article
      id={`chapitre-${chapter.id}`}
      data-chapter={chapter.id}
      className="avoid-break relative scroll-mt-24 pb-14 pl-14 last:pb-0 @2xl:pl-0"
    >
      {/* Médaillon sur la ligne du temps */}
      <div
        className="absolute left-0 top-1 z-10 flex h-10 w-10 items-center justify-center rounded-full font-display text-sm font-semibold transition-all duration-500 @2xl:left-1/2 @2xl:-translate-x-1/2"
        style={{
          background: active || isLast ? "hsl(var(--bleu-nuit))" : "hsl(var(--bleu-brume))",
          color: active || isLast ? "hsl(var(--bleu-5))" : "hsl(var(--bleu-2))",
          border: "1px solid hsl(var(--bleu-5) / 0.7)",
          boxShadow: active ? "0 0 0 6px hsl(var(--bleu-5) / 0.15)" : "none",
        }}
        aria-hidden="true"
      >
        {isLast ? <Heart size={16} tone="dark" className="heart-beat" /> : ROMAN[index]}
      </div>

      <SectionReveal
        className={`grid gap-5 @2xl:grid-cols-2 @2xl:gap-16 ${
          reversed ? "@2xl:[&>*:first-child]:order-2" : ""
        }`}
      >
        <div className={`@2xl:pt-0 ${reversed ? "@2xl:pl-6" : "@2xl:pr-6 @2xl:text-right"}`}>
          <p className="eyebrow text-[0.6rem]" style={{ color: "hsl(var(--bleu-2))" }}>
            Chapitre {ROMAN[index]}
          </p>
          <p
            className="mt-1 font-display text-[2.8rem] font-light leading-none"
            style={{ color: "hsl(var(--bleu-2))" }}
          >
            {chapter.period}
          </p>
          <h3
            className="mt-2 font-display text-[1.65rem] font-semibold leading-tight"
            style={{ color: "hsl(var(--bleu-1))" }}
          >
            {chapter.title}
          </h3>
          <p className="font-display text-lg italic" style={{ color: "hsl(var(--bleu-1) / 0.75)" }}>
            {chapter.tagline}
          </p>
          <p className="mt-3 text-[0.9rem] leading-relaxed text-muted-foreground">
            {chapter.text}
          </p>
          {isLast && (
            <Link
              to="/programme"
              className="no-print mt-4 inline-flex items-center gap-1.5 text-xs font-semibold underline decoration-[hsl(var(--bleu-5))] decoration-2 underline-offset-4 transition-opacity hover:opacity-75"
              style={{ color: "hsl(var(--bleu-1))" }}
            >
              Voir le programme des célébrations
              <ArrowDown className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            </Link>
          )}
        </div>

        <PhotoSlot
          src={chapter.photo}
          position={chapter.photoPosition}
          alt={chapter.photoAlt}
          shape={index % 2 === 0 ? "rounded" : "arch"}
          className={
            index % 2 === 0
              ? "aspect-[4/3] w-full -rotate-[1.2deg] @2xl:aspect-[4/5] @2xl:rotate-0"
              : "mx-auto aspect-square w-4/5 rotate-[1.2deg] @2xl:aspect-[4/5] @2xl:w-full @2xl:rotate-0"
          }
        />
      </SectionReveal>
    </article>
  );
}

const NEXT_LINKS = [
  {
    href: "/programme",
    label: "Le programme",
    hint: "26 juin & 3 juillet 2027",
    icon: CalendarDays,
  },
  {
    href: "/reponse",
    label: "Confirmer ma présence",
    hint: "Avant le 1er mai 2027",
    icon: ClipboardCheck,
  },
  {
    href: "/infos",
    label: "Lieux & horaires",
    hint: "Dschang & Yaoundé",
    icon: MapPin,
  },
];

export default function StorySection() {
  const [active, setActive] = useState(STORY_CHAPTERS[0].id);
  const timelineRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const chipsRef = useRef<HTMLDivElement>(null);
  const stepsEndRef = useRef<HTMLDivElement>(null);
  const [pastSteps, setPastSteps] = useState(false);

  // Fin des étapes : dès que la fin de la chronologie est remontée dans le tiers haut de l'écran,
  // le sommaire s'efface ; il revient quand elle redescend sous cette ligne.
  useEffect(() => {
    const end = stepsEndRef.current;
    if (!end) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const line = entry.rootBounds?.top ?? 0;
        setPastSteps(!entry.isIntersecting && entry.boundingClientRect.top < line);
      },
      { root: end.closest<HTMLElement>("[data-screen]"), rootMargin: "-33% 0px 0px 0px" },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, []);

  // Chapitre en cours de lecture
  useEffect(() => {
    const items = document.querySelectorAll<HTMLElement>("[data-chapter]");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActive((entry.target as HTMLElement).dataset.chapter ?? "");
          }
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    for (const el of items) observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Ligne bleue qui se remplit au fil du défilement
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = timelineRef.current;
      const bar = progressRef.current;
      if (!el || !bar) return;
      const rect = el.getBoundingClientRect();
      const start = window.innerHeight * 0.55;
      const progress = Math.min(1, Math.max(0, (start - rect.top) / rect.height));
      bar.style.transform = `scaleY(${progress})`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    // capture : le défilement a lieu dans le conteneur de l'écran, pas dans la fenêtre
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // Garde la pastille active visible dans le sommaire horizontal
  useEffect(() => {
    const row = chipsRef.current;
    const chip = row?.querySelector<HTMLElement>(`[data-chip="${active}"]`);
    if (!row || !chip) return;
    const target = chip.offsetLeft - (row.clientWidth - chip.clientWidth) / 2;
    row.scrollTo({ left: target, behavior: "smooth" });
  }, [active]);

  const goToChapter = (id: string) => {
    document
      .getElementById(`chapitre-${id}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section
      id="histoire"
      aria-labelledby="histoire-titre"
      className="@container paper-grain relative print:break-before-page"
      style={{ background: "hsl(var(--bleu-brume))" }}
    >
      <Backdrop
        orbs={[
          { x: "6%", y: "5%", size: 420, opacity: 0.4 },
          { x: "94%", y: "16%", size: 380, tint: 4, opacity: 0.18 },
          { x: "8%", y: "42%", size: 460, opacity: 0.3 },
          { x: "92%", y: "62%", size: 420, tint: 4, opacity: 0.16 },
          { x: "50%", y: "97%", size: 560, opacity: 0.35 },
        ]}
        art={[
          { kind: "arches", side: "left", top: "14%", size: 250 },
          { kind: "rings", side: "right", top: "24%", size: 330, rotate: -8 },
          { kind: "rose", side: "left", top: "44%", size: 380 },
          { kind: "arches", side: "right", top: "58%", size: 240 },
          { kind: "rings", side: "left", top: "72%", size: 300, rotate: 6 },
          { kind: "rose", side: "right", top: "95%", size: 340 },
        ]}
      />
      <FloralCorners variant={2} />
      {/* En-tête */}
      <div className="relative z-10 px-6 pb-8 pt-28 text-center sm:pt-24">
        <SectionReveal className="relative mx-auto max-w-md">
          <p className="eyebrow" style={{ color: "hsl(var(--bleu-2))" }}>
            Il était une fois
          </p>
          <h2
            id="histoire-titre"
            className="mt-3 font-display text-[2.6rem] font-light italic leading-[1.05] @lg:text-[3.2rem]"
            style={{ color: "hsl(var(--bleu-1))" }}
          >
            Notre petite
            <br />
            <span className="font-normal not-italic">histoire</span>
          </h2>
          <DecoDivider className="mx-auto mt-6 w-56" />
          <p className="mx-auto mt-6 max-w-[20rem] font-display text-[1.15rem] italic leading-snug text-[hsl(var(--bleu-1)/0.8)]">
            {STORY_INTRO}
          </p>
        </SectionReveal>

        {/* Portraits des mariés */}
        <SectionReveal delay="150ms" className="relative mx-auto mt-12 max-w-[22rem] @2xl:max-w-lg">
          <div className="grid grid-cols-2 gap-4">
            {COUPLE_PHOTOS.map((p, i) => (
              <figure key={p.name} className={i === 1 ? "mt-10" : ""}>
                <PhotoSlot
                  src={p.photo}
                  alt={`Portrait de ${p.name}`}
                  shape="arch"
                  label="Photo à venir"
                  className="aspect-[3/4] w-full"
                />
                <figcaption className="mt-3">
                  <span
                    className="block font-display text-xl italic leading-tight"
                    style={{ color: "hsl(var(--bleu-1))" }}
                  >
                    {p.name}
                  </span>
                  <span className="eyebrow text-[0.55rem]" style={{ color: "hsl(var(--bleu-2))" }}>
                    {p.role}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
          <span
            className="monogram absolute left-1/2 top-[38%] h-12 w-12 -translate-x-1/2"
            style={{
              background: "hsl(var(--bleu-nuit))",
              color: "hsl(var(--bleu-5))",
              boxShadow: "0 0 0 5px hsl(var(--bleu-brume))",
            }}
            aria-hidden="true"
          >
            <Heart size={20} tone="dark" className="heart-beat" />
          </span>
        </SectionReveal>
      </div>

      {/* Sommaire des chapitres */}
      {/* Zone des étapes : le sommaire n'est collant qu'à l'intérieur de ce bloc. Il reste en haut
          de l'écran pendant la lecture des chapitres, puis sort de l'écran avec la fin du bloc. */}
      <div data-testid="story-steps">
      <nav
        aria-label="Chapitres de notre histoire"
        data-hidden={pastSteps}
        className={`no-print sticky top-0 z-20 mb-8 bg-transparent px-4 py-2 transition-[opacity,visibility] duration-300 ${
          pastSteps ? "pointer-events-none invisible opacity-0" : "opacity-100"
        }`}
      >
        <div
          ref={chipsRef}
          className="mx-auto max-w-3xl overflow-x-auto px-2 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div className="mx-auto flex w-max gap-2">
          {STORY_CHAPTERS.map((c, i) => {
            const isActive = c.id === active;
            return (
              <button
                key={c.id}
                type="button"
                data-chip={c.id}
                onClick={() => goToChapter(c.id)}
                aria-current={isActive ? "step" : undefined}
                className="flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--bleu-2))]"
                style={
                  isActive
                    ? {
                        background: "hsl(var(--bleu-nuit))",
                        color: "hsl(var(--bleu-brume))",
                        borderColor: "hsl(var(--bleu-nuit))",
                      }
                    : {
                        background: "hsl(0 0% 100%)",
                        color: "hsl(var(--bleu-1))",
                        borderColor: "hsl(var(--filet))",
                      }
                }
              >
                <span
                  className="font-display text-sm"
                  style={{ color: isActive ? "hsl(var(--bleu-5))" : "hsl(var(--bleu-2))" }}
                >
                  {ROMAN[i]}
                </span>
                {c.title}
              </button>
            );
          })}
          </div>
        </div>
      </nav>

      {/* Chronologie */}
      <div className="relative z-10 px-6 pb-20">
        <div ref={timelineRef} className="relative mx-auto max-w-sm @lg:max-w-xl @2xl:max-w-3xl">
          <div
            className="absolute bottom-0 left-5 top-2 w-px @2xl:left-1/2"
            style={{ background: "hsl(var(--filet))" }}
            aria-hidden="true"
          />
          <div
            ref={progressRef}
            className="absolute bottom-0 left-5 top-2 w-px origin-top @2xl:left-1/2"
            style={{
              background:
                "linear-gradient(180deg, hsl(var(--bleu-4)), hsl(var(--bleu-1)))",
              transform: "scaleY(0)",
            }}
            aria-hidden="true"
          />
          {STORY_CHAPTERS.map((chapter, i) => (
            <Chapter key={chapter.id} chapter={chapter} index={i} active={chapter.id === active} />
          ))}
          <div ref={stepsEndRef} aria-hidden="true" className="absolute inset-x-0 bottom-0 h-px" />
        </div>
      </div>

      </div>

      {/* Citation */}
      <div
        className="relative overflow-hidden px-8 pb-28 pt-16 text-center sm:pb-36 lg:pb-16"
        style={{
          background: "hsl(var(--bleu-nuit))",
        }}
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(70% 90% at 50% 0%, hsl(var(--bleu-2) / 0.18), transparent 70%)",
          }}
        />
        <PetalRain count={6} />
        <FloralSprig tone="dark" className="absolute bottom-0 left-0 w-28 opacity-50 sm:w-40 lg:w-52" />
        <FloralSprig tone="dark" flip="x" className="absolute bottom-0 right-0 w-28 opacity-50 sm:w-40 lg:w-52" />
        <SectionReveal className="relative mx-auto max-w-md">
          <Ribbon width={96} className="mx-auto" />
          <blockquote>
            <p
              className="mt-4 font-display text-[1.45rem] font-normal italic leading-snug @lg:text-[1.7rem]"
              style={{ color: "hsl(var(--bleu-brume))" }}
            >
              {STORY_QUOTE.text}
            </p>
            <footer className="eyebrow mt-5" style={{ color: "hsl(var(--bleu-5))" }}>
              {STORY_QUOTE.author}
            </footer>
          </blockquote>
        </SectionReveal>
      </div>

      {/* Suite de la découverte */}
      <div className="no-print relative z-10 px-6 py-16">
        <SectionReveal className="mx-auto max-w-sm text-center @2xl:max-w-2xl">
          <p className="eyebrow" style={{ color: "hsl(var(--bleu-2))" }}>
            La suite s'écrit avec vous
          </p>
          <h3
            className="mt-3 font-display text-[1.9rem] font-normal leading-tight"
            style={{ color: "hsl(var(--bleu-1))" }}
          >
            Poursuivez <em className="font-light">la découverte</em>
          </h3>

          <Link
            to="/theme"
            className="group mt-7 flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-semibold tracking-[0.06em] transition-all active:scale-[0.98]"
            style={{
              background: "linear-gradient(135deg, hsl(224 55% 30%), hsl(var(--bleu-nuit)) 70%)",
              color: "#fff",
              boxShadow: "0 14px 28px -14px hsl(var(--bleu-nuit) / 0.6)",
            }}
          >
            Continuer la visite
            <ArrowDown
              className="h-4 w-4 transition-transform duration-300 group-hover:translate-y-0.5"
              strokeWidth={2}
              aria-hidden="true"
            />
          </Link>

          <div className="mt-4 grid gap-3 @2xl:grid-cols-3">
            {NEXT_LINKS.map(({ href, label, hint, icon: Icon }) => (
              <Link
                key={href}
                to={href}
                className="paper-card group flex items-center gap-3 p-4 text-left transition-transform duration-300 hover:-translate-y-0.5"
              >
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                  style={{ background: "hsl(var(--bleu-ciel))", color: "hsl(var(--bleu-1))" }}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold" style={{ color: "hsl(var(--bleu-1))" }}>
                    {label}
                  </span>
                  <span className="block text-xs text-muted-foreground">{hint}</span>
                </span>
                <ArrowDown
                  className="h-4 w-4 shrink-0 -rotate-90 text-[hsl(var(--bleu-2))] transition-transform duration-300 group-hover:translate-x-0.5"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>

          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-[hsl(var(--bleu-1))]"
          >
            <ArrowUp className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            Retour à l'accueil
          </Link>
        </SectionReveal>
      </div>
    </section>
  );
}
