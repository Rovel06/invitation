import { BookHeart, CalendarDays, ClipboardCheck, Heart, MapPin, Sparkles, type LucideIcon } from "lucide-react";

/** Les écrans du billet, dans l'ordre de la visite. Chaque écran a sa propre adresse. */
export interface Screen {
  id: string;
  path: string;
  label: string;
  /** Titre complet : onglet du navigateur et boutons Retour / Suivant */
  title: string;
  icon: LucideIcon;
}

export const SCREENS: Screen[] = [
  { id: "accueil", path: "/", label: "Accueil", title: "Accueil", icon: Heart },
  { id: "histoire", path: "/histoire", label: "Histoire", title: "Notre histoire", icon: BookHeart },
  { id: "theme", path: "/theme", label: "Thème", title: "Thème et dress code", icon: Sparkles },
  { id: "programme", path: "/programme", label: "Programme", title: "Programme", icon: CalendarDays },
  { id: "rsvp", path: "/reponse", label: "Réponse", title: "Votre réponse", icon: ClipboardCheck },
  { id: "infos", path: "/infos", label: "Infos", title: "Informations pratiques", icon: MapPin },
];

export const SITE_TITLE = "Ariane Dora & Ghislain - Mariage 2027";

/** Index de l'écran correspondant au segment d'adresse, ou -1 s'il n'existe pas */
export function screenIndexFromSlug(slug: string | undefined): number {
  const path = slug ? `/${slug}` : "/";
  return SCREENS.findIndex((s) => s.path === path);
}
