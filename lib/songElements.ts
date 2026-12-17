import { slugify } from "@/lib/slug";

export type SongElement = "HEART" | "LIGHTNING" | "WATER" | "DARKNESS";

/** Approved element for each song in the Heartverse catalog. Acoustic, remix and
 * other parenthesized versions inherit the original song's element. Supabase
 * public.songs and public.cards hold the same values. */
const SONG_ELEMENTS: Record<string, SongElement> = {
  "A LITTLE SOUL": "HEART",
  "ALMOST HUMAN": "HEART",
  "ALONE": "DARKNESS",
  "ALWAYS ON MY MIND": "HEART",
  "AM I PRETTY WHEN I CRY?": "DARKNESS",
  "AMERICAN DREAM": "DARKNESS",
  "BABY": "HEART",
  "BAD IDEA": "DARKNESS",
  "BE MY BEE": "DARKNESS",
  "BLUE": "WATER",
  "BRAIN FREEZE": "LIGHTNING",
  "CHEERLEADER": "HEART",
  "CHUCKS ON": "LIGHTNING",
  "COLLIDE": "HEART",
  "COLORS OF OUR HOME": "HEART",
  "COPYCAT": "LIGHTNING",
  "DON'T EAT THE HOMIES": "HEART",
  "EMO GIRL": "DARKNESS",
  "FEELING THIS": "LIGHTNING",
  "GAME BOY HEART": "LIGHTNING",
  "HAPPY MEAL": "DARKNESS",
  "HOLY": "HEART",
  "HOME": "WATER",
  "HOUSE PARTY": "LIGHTNING",
  "HOW TO LOVE": "HEART",
  "I LIKE ME BETTER": "HEART",
  "I MIGHT FALL IN LOVE WITH YOU": "HEART",
  "I WOULD DIE FOR YOUR LOVE": "DARKNESS",
  "I'M ON VACATION": "WATER",
  "KID FOREVER": "LIGHTNING",
  "LETTING GO": "WATER",
  "LIKE THIS": "LIGHTNING",
  "LITTLE BLACK HEART": "DARKNESS",
  "LOST IN BERMUDA": "WATER",
  "LOVE AT FIRST SWIPE": "LIGHTNING",
  "LOVE ME": "HEART",
  "MAKE BELIEVE": "LIGHTNING",
  "MR. BRIGHTSIDE": "DARKNESS",
  "MY MOM THINKS I'M FAMOUS": "HEART",
  "OCEAN GIRL": "WATER",
  "PARIS": "DARKNESS",
  "PINK MOON": "DARKNESS",
  "PLAY HOUSE": "HEART",
  "PLAYDOUGH": "DARKNESS",
  "POKÉMON": "LIGHTNING",
  "SOMEBODY TO LOVE": "HEART",
  "SOMEBODY TOO": "HEART",
  "STUDIO": "LIGHTNING",
  "SUGAR, WE'RE GOING DOWN": "HEART",
  "SUPERSTAR": "LIGHTNING",
  "THREE CHEERS FOR FIVE YEARS": "HEART",
  "TIDE IN": "WATER",
  "TIENES UN AMIGO": "HEART",
  "WE'RE JUST FRIENDS": "HEART",
  "WHAT'S MY AGE AGAIN?": "LIGHTNING",
  "WHO TAUGHT YOU TO LOVE?": "HEART",
  "WOW NO COW": "LIGHTNING",
  "YOU FEEL IT": "HEART",
};

const VERSION_SUFFIX = /\s*\([^)]*\)\s*$/;
const elementsBySlug = new Map(Object.entries(SONG_ELEMENTS).map(([title, element]) => [slugify(title), element]));

/** The approved element for a song title or slug, or null if it is not in the catalog. */
export function songElement(titleOrSlug: string): SongElement | null {
  const value = String(titleOrSlug || "");
  const base = slugify(value.replace(VERSION_SUFFIX, ""));
  return elementsBySlug.get(base) || elementsBySlug.get(base.replace(/-(acoustic|remix)$/, "")) || null;
}
