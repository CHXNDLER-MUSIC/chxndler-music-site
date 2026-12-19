/**
 * Supabase Storage public URL builder for card images.
 *
 * The bucket "cards" is public — no auth keys needed.
 * All card filenames are UPPERCASE .webp on Supabase Storage.
 */

export const SUPABASE_CARDS_BASE_URL =
  "https://hjpaiolhhugwzblarfix.supabase.co/storage/v1/object/public/cards";

/**
 * Safely encode a Supabase Storage object path.
 * Each path segment is percent-encoded individually so that
 * slashes are preserved while spaces, parentheses, and other
 * special characters are escaped.
 */
export function encodeSupabasePath(path: string): string {
  return path.split("/").map(s => encodeURIComponent(s).replace(/'/g, "%27")).join("/");
}

const FILENAME_OVERRIDES: Record<string, string> = {
  "HOUSE PARTY (ACOUSTIC)": "HOUSE PARTY (Acoustic)",
  "WE'RE JUST FRIENDS (MICKEY JAS REMIX)": "WE'RE JUST FRIENDS (mickey jas REMIX)",
  "WE'RE JUST FRIENDS (DMVRCO REMIX)": "were-just-friends-dmvcrco-remix",
  "WE'RE JUST FRIENDS (ACOUSTIC)": "WERE-JUST-FRIENDS-ACOUSTIC",
  "WE'RE JUST FRIENDS": "were-just-friends",
  "MAKE BELIEVE": "make believe",
  "WHAT'S MY AGE AGAIN?": "WHATS MY AGE AGAIN",
  "SUGAR, WE'RE GOING DOWN": "SUGAR WE'RE GOING DOWN",
  "AM I PRETTY WHEN I CRY?": "AM I PRETTY WHEN I CRY",
  "AM I PRETTY WHEN I CRY? (ACOUSTIC)": "AM I PRETTY WHEN I CRY (ACOUSTIC)",
  "AM I PRETTY WHEN I CRY (ACOUSTIC)?": "AM I PRETTY WHEN I CRY (ACOUSTIC)",
};

/** Cards whose upload isn't a .webp, so the site serves its own compressed copy. */
const LOCAL_CARD_IMAGES: Record<string, string> = {
  // Uploaded as a 12.7 MB .png
  "ALWAYS ON MY MIND (ACOUSTIC)": "/cards/always-on-my-mind-acoustic.webp",
};

export const hasLocalCardImage = (cardKey: string) => cardKey.trim().toUpperCase() in LOCAL_CARD_IMAGES;

export function getCardImageFilename(cardKey: string): string {
  const normalized = cardKey.trim()
    .replace(/[‘’ʼ`]/g, "'")
    .normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  const filename = FILENAME_OVERRIDES[normalized] ?? normalized;
  return `${filename}.webp`;
}

/** Build a public Storage URL for a card name, or return a supplied URL. */
export function getCardImageUrl(cardKey: string): string {
  if (cardKey?.startsWith("http")) return cardKey;
  if (cardKey && hasLocalCardImage(cardKey)) return LOCAL_CARD_IMAGES[cardKey.trim().toUpperCase()];
  return `${SUPABASE_CARDS_BASE_URL}/${encodeSupabasePath(getCardImageFilename(cardKey || "CHXNDLER"))}`;
}
