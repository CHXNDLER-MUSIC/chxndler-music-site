/** Covers replaced from a song's admin workspace live in this public Supabase bucket. `manifest.json` maps a cover's key to its file. */
export const COVER_ART_BUCKET = "covers";
export const COVER_ART_MANIFEST = "manifest.json";
export type CoverArtManifest = Record<string, string>;

export const coverArtPublicUrl = (path: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${COVER_ART_BUCKET}/${path}`;

/** The same song's art is requested under a few spellings (case, punctuation, .png or .webp), so compare only letters and numbers. */
export function coverArtKey(value: string) {
  return value.split("/").pop()!.replace(/\.(webp|png|jpe?g)$/i, "").normalize("NFD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

let cached: { manifest: CoverArtManifest; loadedAt: number } | null = null;
let loading: Promise<CoverArtManifest> | null = null;
const MAX_AGE_MS = 30_000;
const RETRY_MS = 3_000;

/** Replacement covers, remembered for 30 seconds so images don't each wait on a lookup. Falls back to the last known list. */
export async function loadCoverArtManifest(): Promise<CoverArtManifest> {
  if (cached && Date.now() - cached.loadedAt < MAX_AGE_MS) return cached.manifest;
  loading ??= (async () => {
    let manifest = cached?.manifest || {};
    let loadedAt = Date.now() - MAX_AGE_MS + RETRY_MS; // After a failure, look again soon.
    try {
      // The changing query skips any copy held by Supabase's CDN.
      const response = await fetch(`${coverArtPublicUrl(COVER_ART_MANIFEST)}?t=${Math.floor(Date.now() / MAX_AGE_MS)}`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
      if (response.ok) { manifest = await response.json(); loadedAt = Date.now(); }
    } catch {}
    cached = { manifest, loadedAt };
    loading = null;
    return manifest;
  })();
  return loading;
}
