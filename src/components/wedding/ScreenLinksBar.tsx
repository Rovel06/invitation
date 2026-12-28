import { Heart } from "lucide-react";
import { Link } from "react-router-dom";
import { SCREENS } from "./screens";

/**
 * Barre de navigation arrondie placée à la fin d'un écran : un lien vers chacun
 * des autres écrans du billet (l'écran en cours n'y figure pas).
 */
export default function ScreenLinksBar({
  current,
  outlined = false,
}: {
  /** Identifiant de l'écran affiché (voir SCREENS) */
  current: string;
  /** Liseré clair, pour détacher la barre d'un fond bleu nuit */
  outlined?: boolean;
}) {
  const links = SCREENS.filter((s) => s.id !== current);

  return (
    <nav
      aria-label="Navigation vers les autres écrans"
      className={`no-print relative z-10 mx-auto mt-10 grid w-full max-w-[26rem] grid-cols-5 gap-0.5 rounded-full p-1.5 shadow-[0_14px_30px_-14px_hsl(var(--bleu-nuit)_/_0.55)] max-[359px]:-mx-3 max-[359px]:w-[calc(100%+1.5rem)] sm:max-w-xl sm:gap-1 ${
        outlined ? "ring-1 ring-white/25" : ""
      }`}
      style={{ background: outlined ? "hsl(224 50% 26%)" : "hsl(var(--bleu-nuit))" }}
    >
      {links.map(({ id, path, label, title, icon: Icon }) => {
        // « Notre histoire » en entier quand la place le permet, « Histoire » sur téléphone
        const full = id === "histoire" ? title : label;
        return (
          <Link
            key={id}
            to={path}
            aria-label={full}
            className="flex min-w-0 flex-col items-center gap-0.5 rounded-full px-0.5 py-2 text-[0.56rem] font-medium tracking-normal transition-colors hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none min-[360px]:text-[0.6rem] sm:px-1 sm:text-[0.66rem] sm:tracking-wide"
            style={{ color: "hsl(var(--bleu-brume))" }}
          >
            <Icon
              className="h-4 w-4"
              strokeWidth={1.6}
              aria-hidden="true"
              style={{ color: Icon === Heart ? "#FF7A88" : "hsl(var(--bleu-5))" }}
              fill={Icon === Heart ? "#FF7A88" : "none"}
            />
            <span className="max-w-full truncate sm:hidden">{label}</span>
            <span className="hidden max-w-full truncate sm:inline">{full}</span>
          </Link>
        );
      })}
    </nav>
  );
}
