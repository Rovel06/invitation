import HeroSection from "@/components/wedding/HeroSection";
import StorySection from "@/components/wedding/StorySection";
import BeforeProgramSection from "@/components/wedding/BeforeProgramSection";
import RsvpSection from "@/components/wedding/RsvpSection";
import ProgramSection from "@/components/wedding/ProgramSection";
import InfoSection from "@/components/wedding/InfoSection";
import DecoDivider from "@/components/wedding/DecoDivider";
import { FloralSprig, PetalRain, Ribbon } from "@/components/wedding/Ornaments";
import RomanticFrame from "@/components/wedding/RomanticFrame";
import { FOOTER_PHOTOS } from "@/components/wedding/storyData";

export default function InvitationPage() {
  return (
    <div
      className="invitation-shell min-h-screen w-full overflow-x-hidden"
      style={{ background: "hsl(var(--bleu-brume))" }}
    >
      <HeroSection />
      <StorySection />
      <BeforeProgramSection />
      <ProgramSection />
      <RsvpSection />
      <InfoSection />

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
              22 &amp; 26 juin 2027 · Dschang &amp; Yaoundé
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
    </div>
  );
}
