/**
 * Laybacks live in the private `tracks` bucket, copied there from Google Drive
 * by `npm run sync:laybacks`. The ".layback" part of the filename matters: it
 * keeps the song lookups that scan this bucket from mistaking one for a full song.
 * Expects a key already passed through slugify().
 */
export function laybackPath(key: string): string {
  return `laybacks/${key}.layback.mp3`;
}

/** Build the admin-only URL that plays a song's layback. */
export function laybackUrl(slug: string): string {
  return `/api/admin/layback?slug=${encodeURIComponent(slug)}`;
}
