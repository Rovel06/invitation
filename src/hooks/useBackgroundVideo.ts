import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/db/supabase";

/** Bucket et dossier Supabase Storage où vit la vidéo de fond (voir migration 00005). */
export const VIDEO_BUCKET = "media";
export const VIDEO_FOLDER = "rsvp";
/** Taille maximale acceptée par fichier (doit rester alignée avec file_size_limit du bucket). */
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
/** Au-delà, on prévient que le chargement risque d'être lent sur mobile. */
export const VIDEO_RECOMMENDED_BYTES = 15 * 1024 * 1024;

export type VideoFormat = "webm" | "mp4";

export interface VideoSource {
  src: string;
  type: `video/${VideoFormat}`;
}

const FORMATS: VideoFormat[] = ["webm", "mp4"];

export function videoFormatOf(file: File): VideoFormat | null {
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (file.type === "video/webm" || ext === "webm") return "webm";
  if (file.type === "video/mp4" || ext === "mp4" || ext === "m4v") return "mp4";
  return null;
}

interface StoredFile {
  name: string;
}

async function listStored(): Promise<StoredFile[]> {
  const { data, error } = await supabase.storage
    .from(VIDEO_BUCKET)
    .list(VIDEO_FOLDER, { limit: 100 });
  if (error) throw error;
  return ((data ?? []) as StoredFile[]).filter((f) =>
    /^background-\d+\.(webm|mp4)$/.test(f.name),
  );
}

/** Garde le lot le plus récent (même horodatage) : WebM d'abord, puis MP4 en secours. */
function latestSources(files: StoredFile[]): VideoSource[] {
  const stampOf = (name: string) => Number(name.match(/\d+/)?.[0] ?? 0);
  const latest = Math.max(0, ...files.map((f) => stampOf(f.name)));
  if (!latest) return [];
  return FORMATS.flatMap((format) => {
    const name = `background-${latest}.${format}`;
    if (!files.some((f) => f.name === name)) return [];
    const { data } = supabase.storage
      .from(VIDEO_BUCKET)
      .getPublicUrl(`${VIDEO_FOLDER}/${name}`);
    return data?.publicUrl
      ? [{ src: data.publicUrl as string, type: `video/${format}` as const }]
      : [];
  });
}

/**
 * Vidéo de fond de la section « Votre Réponse ».
 * En cas d'absence de vidéo, d'erreur réseau ou de Supabase non configuré,
 * `sources` reste vide et la section garde son fond bleu nuit.
 */
export function useBackgroundVideo() {
  const [sources, setSources] = useState<VideoSource[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setSources(latestSources(await listStored()));
    } catch {
      setSources([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** Envoie 1 ou 2 fichiers (un WebM et/ou un MP4), puis supprime l'ancienne vidéo. */
  const upload = useCallback(
    async (files: File[]) => {
      const previous = await listStored().catch(() => [] as StoredFile[]);
      const stamp = Date.now();
      for (const file of files) {
        const format = videoFormatOf(file);
        if (!format) continue;
        const { error } = await supabase.storage
          .from(VIDEO_BUCKET)
          .upload(`${VIDEO_FOLDER}/background-${stamp}.${format}`, file, {
            contentType: `video/${format}`,
            cacheControl: "31536000",
            upsert: false,
          });
        if (error) throw error;
      }
      if (previous.length) {
        await supabase.storage
          .from(VIDEO_BUCKET)
          .remove(previous.map((f) => `${VIDEO_FOLDER}/${f.name}`))
          .catch(() => undefined);
      }
      await refresh();
    },
    [refresh],
  );

  const remove = useCallback(async () => {
    const files = await listStored();
    if (files.length) {
      const { error } = await supabase.storage
        .from(VIDEO_BUCKET)
        .remove(files.map((f) => `${VIDEO_FOLDER}/${f.name}`));
      if (error) throw error;
    }
    await refresh();
  }, [refresh]);

  return { sources, loading, refresh, upload, remove };
}
