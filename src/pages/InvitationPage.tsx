import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { Navigate, useNavigationType, useParams } from "react-router-dom";
import HeroSection from "@/components/wedding/HeroSection";
import StorySection from "@/components/wedding/StorySection";
import BeforeProgramSection from "@/components/wedding/BeforeProgramSection";
import RsvpSection from "@/components/wedding/RsvpSection";
import ProgramSection from "@/components/wedding/ProgramSection";
import InfoSection from "@/components/wedding/InfoSection";
import DecoDivider from "@/components/wedding/DecoDivider";
import { FloralSprig, PetalRain, Ribbon } from "@/components/wedding/Ornaments";
import RomanticFrame from "@/components/wedding/RomanticFrame";
import ScreenLinksBar from "@/components/wedding/ScreenLinksBar";
import { SCREENS, SITE_TITLE, screenIndexFromSlug } from "@/components/wedding/screens";
import { FOOTER_PHOTOS } from "@/components/wedding/storyData";

function SiteFooter() {
  return (
    <footer
      className="avoid-break relative overflow-hidden px-5 pb-12 pt-7 text-center sm:px-8 sm:py-8 lg:py-7"
      style={{
        background:
          "radial-gradient(60% 120% at 50% 0%, hsl(var(--bleu-2) / 0.16), transparent 70%), hsl(var(--bleu-nuit))",
      }}
    >
      <PetalRain count={5} />
      <FloralSprig tone="dark" className="absolute bottom-0 left-0 w-16 opacity-35 sm:w-24 md:hidden xl:block xl:w-32" />
      <FloralSprig tone="dark" flip="x" className="absolute bottom-0 right-0 w-16 opacity-35 sm:w-24 md:hidden xl:block xl:w-32" />

      {/* Mobile : photo · monogramme · photo, puis le texte.
          Dès 768 px : photo | texte | photo. */}
      <div className="relative z-10 mx-auto grid max-w-5xl grid-cols-[1fr_auto_1fr] items-center gap-x-3 gap-y-4 sm:gap-x-8 md:grid-cols-[auto_minmax(0,22rem)_auto] md:justify-center md:gap-x-8 md:gap-y-0 lg:grid-cols-[auto_minmax(0,28rem)_auto] lg:gap-x-12">
        <RomanticFrame
          side="left"
          src={FOOTER_PHOTOS[0]?.photo}
          alt={FOOTER_PHOTOS[0]?.alt ?? "Photo des mariés"}
          className="h-[7rem] w-[5.5rem] justify-self-end min-[360px]:h-[7.75rem] min-[360px]:w-[6rem] sm:h-36 sm:w-28 md:row-span-2 md:h-44 md:w-[8.5rem] md:justify-self-auto lg:h-48 lg:w-[9.5rem]"
        />

        <div className="md:self-end">
          <Ribbon width={48} className="mx-auto mb-1" />
          <span
            className="monogram h-11 w-11 text-lg"
            style={{ color: "hsl(var(--bleu-5))" }}
            aria-hidden="true"
          >
            A<span className="mx-[1px] text-xs not-italic opacity-70">&</span>G
          </span>
        </div>

        <RomanticFrame
          side="right"
          src={FOOTER_PHOTOS[1]?.photo}
          alt={FOOTER_PHOTOS[1]?.alt ?? "Photo des mariés"}
          className="h-[7rem] w-[5.5rem] justify-self-start min-[360px]:h-[7.75rem] min-[360px]:w-[6rem] sm:h-36 sm:w-28 md:col-start-3 md:row-span-2 md:row-start-1 md:h-44 md:w-[8.5rem] lg:h-48 lg:w-[9.5rem]"
        />

        <div className="col-span-3 md:col-span-1 md:col-start-2 md:row-start-2 md:self-start">
          <p
            className="font-display text-[1.7rem] font-light italic leading-none md:mt-2.5 lg:text-[2rem]"
            style={{ color: "hsl(var(--bleu-brume))" }}
          >
            Ariane Dora &amp; Ghislain
          </p>
          <p className="eyebrow mt-2" style={{ color: "hsl(var(--bleu-5))" }}>
            26 juin &amp; 3 juillet 2027 · Dschang &amp; Yaoundé
          </p>
          <DecoDivider tone="dark" className="mx-auto my-2.5 w-40" />
          <p
            className="mx-auto max-w-[16rem] font-display text-[0.95rem] italic leading-snug sm:max-w-xs lg:max-w-none lg:text-base"
            style={{ color: "hsl(var(--bleu-ciel) / 0.8)" }}
          >
            Avec tout notre amour, nous espérons vous voir ce jour si précieux.
          </p>
        </div>
      </div>
    </footer>
  );
}

/** Contenu de chaque écran (clés : identifiants de SCREENS) */
const SCREEN_CONTENT: Record<string, ReactNode> = {
  accueil: <HeroSection />,
  histoire: <StorySection />,
  theme: <BeforeProgramSection />,
  programme: <ProgramSection footer={<ScreenLinksBar current="programme" />} />,
  rsvp: <RsvpSection footer={<ScreenLinksBar current="rsvp" outlined />} />,
  infos: <InfoSection footer={<ScreenLinksBar current="infos" />} />,
};

/**
 * Billet organisé en écrans indépendants : à l'ouverture seul l'accueil est affiché,
 * les autres écrans s'ouvrent par les boutons de navigation.
 * Un seul écran est affiché à la fois (les autres sont en display: none, pas seulement
 * hors champ) et chacun défile dans son propre conteneur.
 * Les écrans restent montés : un formulaire commencé est conservé quand on change d'écran.
 */
export default function InvitationPage() {
  const { screen } = useParams();
  const found = screenIndexFromSlug(screen);
  const index = found < 0 ? 0 : found;
  const navigationType = useNavigationType();

  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const scrollPositions = useRef<number[]>(SCREENS.map(() => 0));
  const activeIndex = useRef(index);
  const previousIndex = useRef(index);
  const firstRender = useRef(true);

  const direction = index >= previousIndex.current ? "next" : "prev";

  useLayoutEffect(() => {
    activeIndex.current = index;
    const panel = panels.current[index];
    if (panel) {
      // Retour arrière du navigateur : on retrouve l'endroit quitté. Sinon l'écran s'ouvre en haut.
      const top = navigationType === "POP" ? scrollPositions.current[index] : 0;
      panel.scrollTo({ top, behavior: "instant" });
      if (!firstRender.current) panel.focus({ preventScroll: true });
    }
    previousIndex.current = index;
    firstRender.current = false;
  }, [index, navigationType]);

  useEffect(() => {
    document.title = index === 0 ? SITE_TITLE : `${SCREENS[index].title} - Ariane Dora & Ghislain`;
    return () => {
      document.title = SITE_TITLE;
    };
  }, [index]);

  if (found < 0) return <Navigate to="/" replace />;

  return (
    <div
      className="invitation-shell flex h-[100dvh] w-full flex-col overflow-hidden print:block print:h-auto print:overflow-visible"
      style={{ background: "hsl(var(--bleu-brume))" }}
    >
      <div className="relative min-h-0 flex-1 print:static">
        {SCREENS.map((s, i) => {
          const active = i === index;
          return (
            <div
              key={s.id}
              ref={(el) => {
                panels.current[i] = el;
              }}
              role="region"
              aria-label={s.title}
              tabIndex={-1}
              data-screen={s.id}
              data-direction={direction}
              onScroll={(e) => {
                if (activeIndex.current === i) scrollPositions.current[i] = e.currentTarget.scrollTop;
              }}
              className={`absolute inset-0 overflow-x-hidden overscroll-contain outline-none ${
                // L'accueil tient dans l'écran et ne défile pas ; les autres écrans défilent dans leur cadre
                i === 0 ? "overflow-y-hidden" : "overflow-y-auto"
              } print:static print:block print:overflow-visible ${
                active ? "screen-panel-active" : "hidden"
              }`}
            >
              <div
                className={`flex flex-col [&>section]:flex-1 print:block print:h-auto ${i === 0 ? "h-full" : "min-h-full"}`}
              >
                {SCREEN_CONTENT[s.id]}
                {i === SCREENS.length - 1 && <SiteFooter />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
