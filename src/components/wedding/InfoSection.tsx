import { useState } from "react";
import SectionReveal from "./SectionReveal";
import DecoDivider from "./DecoDivider";
import Backdrop from "./Backdrop";
import { FloralSprig } from "./Ornaments";
import { ChevronDown, Clock, MapPin, Navigation } from "lucide-react";

const LOCATIONS = [
  {
    title: "Dot au village FOMOPEA",
    address: "Village FOMOPEA, Dschang",
    time: "22 juin 2027 · à partir de 17h",
    query: "Village FOMOPEA Dschang Cameroon",
  },
  {
    title: "Cérémonie civile",
    address: "Mairie d'Efoulan, Yaoundé 6",
    time: "26 juin 2027 · à partir de 12h",
    query: "Mairie d'Efoulan Yaoundé 6 Cameroon",
  },
  {
    title: "Vin d'honneur",
    address: "Platinium Lounge, Tamtam",
    time: "26 juin 2027 · à partir de 17h",
    query: "Platinium Lounge Tamtam Yaoundé Cameroon",
  },
  {
    title: "Soirée",
    address: "Salle de fête de Kamthe Hôtel",
    time: "26 juin 2027 · à partir de 20h",
    query: "Salle de fête de Kamthe Hôtel Yaoundé Cameroon",
  },
];

const getMapEmbedUrl = (query: string) =>
  `https://www.google.com/maps?q=${encodeURIComponent(query)}&z=14&output=embed`;

function LocationCard({
  location,
  index,
}: {
  location: (typeof LOCATIONS)[number];
  index: number;
}) {
  const [open, setOpen] = useState(false);
  const mapId = `map-${index}`;

  return (
    <article className="paper-card avoid-break overflow-hidden">
      <div className="flex gap-4 p-5">
        <span
          className="font-display text-[2rem] font-light leading-none"
          style={{ color: "hsl(var(--bleu-2))" }}
          aria-hidden="true"
        >
          {String(index + 1).padStart(2, "0")}
        </span>
        <div className="min-w-0 flex-1">
          <h3
            className="font-display text-[1.3rem] font-semibold leading-tight"
            style={{ color: "hsl(var(--bleu-1))" }}
          >
            {location.title}
          </h3>
          <p className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[hsl(var(--bleu-2))]" strokeWidth={1.8} />
            {location.address}
          </p>
          <p className="mt-1 flex items-start gap-2 text-sm text-muted-foreground">
            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[hsl(var(--bleu-2))]" strokeWidth={1.8} />
            {location.time}
          </p>

          <div className="no-print mt-4 flex flex-wrap gap-2">
            <a
              href={`https://maps.google.com/?q=${encodeURIComponent(location.address)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-opacity hover:opacity-85"
              style={{ background: "hsl(var(--bleu-nuit))", color: "#fff" }}
            >
              <Navigation className="h-3 w-3" strokeWidth={2} />
              Ouvrir dans Google Maps
            </a>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls={mapId}
              className="inline-flex items-center gap-1 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors hover:bg-[hsl(var(--bleu-ciel))]"
              style={{ borderColor: "hsl(var(--input))", color: "hsl(var(--bleu-1))" }}
            >
              {open ? "Masquer la carte" : "Voir la carte"}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
                strokeWidth={2}
              />
            </button>
          </div>
        </div>
      </div>

      {open && (
        <div id={mapId} className="no-print aspect-[16/10] w-full border-t" style={{ borderColor: "hsl(var(--filet))" }}>
          <iframe
            width="100%"
            height="100%"
            style={{ border: 0 }}
            referrerPolicy="no-referrer-when-downgrade"
            src={getMapEmbedUrl(location.query)}
            allowFullScreen
            title={location.title}
            loading="lazy"
          />
        </div>
      )}
    </article>
  );
}

export default function InfoSection() {
  return (
    <section
      id="infos"
      className="paper-grain relative px-5 pb-28 pt-20 sm:px-8 sm:pb-36 sm:pt-28 print:break-before-page print:py-8"
      style={{ background: "hsl(var(--bleu-brume))" }}
    >
      <Backdrop
        variant={3}
        orbs={[
          { x: "10%", y: "20%", size: 420, opacity: 0.35 },
          { x: "90%", y: "50%", size: 440, tint: 4, opacity: 0.16 },
          { x: "30%", y: "90%", size: 420, opacity: 0.3 },
        ]}
        art={[
          { kind: "arches", side: "left", top: "40%", size: 240 },
          { kind: "rings", side: "right", top: "26%", size: 300, rotate: -6 },
        ]}
      />
      <FloralSprig className="absolute bottom-0 left-0 w-28 opacity-45 sm:w-36 xl:w-56" />
      <FloralSprig flip="x" className="absolute bottom-0 right-0 w-28 opacity-45 sm:w-36 xl:w-56" />
      <SectionReveal className="relative z-10 mx-auto max-w-sm sm:max-w-xl lg:max-w-5xl">
        <div className="text-center">
          <p className="eyebrow" style={{ color: "hsl(var(--bleu-2))" }}>
            Lieux &amp; horaires
          </p>
          <h2
            className="mt-3 font-display text-[2.3rem] font-normal leading-tight sm:text-[3rem]"
            style={{ color: "hsl(var(--bleu-1))" }}
          >
            Informations
            <br />
            <em className="font-light">pratiques</em>
          </h2>
          <DecoDivider className="mx-auto mt-6 w-56" />
        </div>

        <div className="mt-10 grid items-start gap-4 sm:mt-14 lg:grid-cols-2 lg:gap-6">
          {LOCATIONS.map((location, i) => (
            <LocationCard key={location.title} location={location} index={i} />
          ))}
        </div>
      </SectionReveal>
    </section>
  );
}
