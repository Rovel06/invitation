import { useBackgroundVideo } from "@/hooks/useBackgroundVideo";
import VideoBackground from "./VideoBackground";
import VideoBackgroundManager from "./VideoBackgroundManager";

const isAdmin = () =>
  typeof window !== "undefined" && new URLSearchParams(window.location.search).has("admin");

/**
 * Fond vidéo de la section « Votre Réponse » + panneau d'administration (?admin).
 * Se place en tout premier enfant de la section : les ornements, pétales et le
 * contenu, déclarés après, restent donc au premier plan.
 */
export default function RsvpVideoLayer() {
  const { sources, upload, remove } = useBackgroundVideo();
  return (
    <>
      <VideoBackground sources={sources} />
      {isAdmin() && (
        <VideoBackgroundManager sources={sources} upload={upload} remove={remove} />
      )}
    </>
  );
}
