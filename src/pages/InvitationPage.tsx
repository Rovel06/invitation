import HeroSection from "@/components/wedding/HeroSection";
import StorySection from "@/components/wedding/StorySection";
import BeforeProgramSection from "@/components/wedding/BeforeProgramSection";
import RsvpSection from "@/components/wedding/RsvpSection";
import ProgramSection from "@/components/wedding/ProgramSection";
import InfoSection from "@/components/wedding/InfoSection";
import DecoDivider from "@/components/wedding/DecoDivider";
import { FloralSprig, PetalRain, Ribbon } from "@/components/wedding/Ornaments";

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
        className="avoid-break relative overflow-hidden px-8 pb-28 pt-14 text-center sm:pb-36 lg:pb-14"
        style={{
          background: "hsl(var(--bleu-nuit))",
        }}
      >
        <PetalRain count={6} />
        <FloralSprig tone="dark" className="absolute bottom-0 left-0 w-28 opacity-45 sm:w-40 lg:w-56" />
        <FloralSprig tone="dark" flip="x" className="absolute bottom-0 right-0 w-28 opacity-45 sm:w-40 lg:w-56" />
        <div className="relative z-10">
          <Ribbon width={84} className="mx-auto mb-3" />
          <span
            className="monogram h-16 w-16 text-2xl"
            style={{ color: "hsl(var(--bleu-5))" }}
            aria-hidden="true"
          >
            A<span className="mx-[1px] text-base not-italic opacity-70">&</span>G
          </span>
          <p
            className="mt-6 font-display text-[1.9rem] font-light italic leading-none"
            style={{ color: "hsl(var(--bleu-brume))" }}
          >
            Ariane Dora &amp; Ghislain
          </p>
          <p className="eyebrow mt-4" style={{ color: "hsl(var(--bleu-5))" }}>
            22 &amp; 26 juin 2027 · Dschang &amp; Yaoundé
          </p>
          <DecoDivider tone="dark" className="mx-auto my-7 w-56" />
          <p
            className="mx-auto max-w-[16rem] font-display text-base italic leading-snug sm:max-w-sm sm:text-lg"
            style={{ color: "hsl(var(--bleu-ciel) / 0.8)" }}
          >
            Avec tout notre amour, nous espérons vous voir ce jour si précieux.
          </p>
        </div>
      </footer>
    </div>
  );
}
