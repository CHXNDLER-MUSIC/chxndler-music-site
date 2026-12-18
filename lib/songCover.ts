import { getSongBySlug } from "@/lib/songs-consolidated";

// Songs whose art doesn't follow /covers/<TITLE>.webp (same overrides
// DashboardApp's hudSongs uses). The WE'RE JUST FRIENDS titles use a curly
// apostrophe (and lowercase "mickey jas") in the songs table, so the title
// convention misses them on case-sensitive hosts.
const COVER_OVERRIDES: Record<string, string> = {
  "chucks-on": "/covers/CHUCKS ON.webp",
  "dont-eat-the-homies": "/covers/DON'T EAT THE HOMIES.webp",
  "don-t-eat-the-homies": "/covers/DON'T EAT THE HOMIES.webp",
  "love-at-first-swipe": "/covers/LOVE AT FIRST SWIPE.webp",
  "three-cheers-for-five-years": "/covers/THREE CHEERS FOR FIVE YEARS.webp",
  "wow-no-cow": "/covers/WOW NO COW.webp",
  // Pin both Happy Meal versions to their matching artwork. The live collab
  // catalog can serve cached/default artwork when relying on title fallback.
  "happy-meal": "/covers/HAPPY MEAL.webp?v=2",
  "happy-meal-acoustic": "/covers/HAPPY MEAL (ACOUSTIC).webp?v=2",
  "am-i-pretty-when-i-cry": "/covers/AM I PRETTY WHEN I CRY.webp",
  "am-i-pretty-when-i-cry-acoustic": "/covers/AM I PRETTY WHEN I CRY_ (ACOUSTIC).webp",
  "were-just-friends-acoustic": "/covers/WE'RE JUST FRIENDS (Acoustic).webp",
  "make-believe": "/covers/MAKE BELIEVE.webp",
  "play-house": "/covers/PLAY HOUSE.png",
  // Production used to cache /covers responses for a year, including 404s. The version
  // query makes browsers that saw these covers missing request them again.
  "almost-human": "/covers/ALMOST HUMAN.webp?v=2",
  "love-me-remix": "/covers/LOVE ME (REMIX).webp?v=2",
  "play-house-acoustic": "/covers/PLAY HOUSE (ACOUSTIC).webp?v=2",
  "studio-acoustic": "/covers/STUDIO (ACOUSTIC).webp?v=2",
  "almost-human-acoustic": "/covers/ALMOST HUMAN (ACOUSTIC).webp",
  "a-little-soul": "/covers/A LITTLE SOUL.png",
  "in-your-dreams": "/covers/in your dreams.webp",
  "santas-in-manhattan": "/covers/SANTA'S IN MANHATTAN.png",
  "my-mom-thinks-im-famous-acoustic": "/covers/MY MOM THINKS I'M FAMOUS (ACOUSTIC).webp",
  "somebody-too-acoustic": "/covers/SOMEBODY TOO (ACOUSTIC).png",
  "who-taught-you-to-love-acoustic": "/covers/WHO TAUGHT YOU TO LOVE_ (ACOUSTIC).png",
  "sugar-were-going-down": "/covers/SUGAR, WE'RE GOING DOWN.webp",
  "whats-my-age-again": "/covers/WHAT'S MY AGE AGAIN.webp",
  cheerleader: "/covers/cheerleader.webp",
  "were-just-friends": "/covers/WE'RE JUST FRIENDS.webp",
  "were-just-friends-dmvrco-remix": "/covers/WE'RE JUST FRIENDS (DMVRCO Remix).webp",
  "were-just-friends-mickey-jas-remix": "/covers/WE'RE JUST FRIENDS (Mickey Jas Remix).webp",
  // The display title includes a question mark; the uploaded artwork filename does not.
  "who-taught-you-to-love": "/covers/WHO TAUGHT YOU TO LOVE.webp",
  "bad-idea": "/covers/BAD IDEA.webp",
  "like-this": "/covers/LIKE THIS.webp",
  "my-mom-thinks-im-famous": "/covers/MY MOM THINKS I'M FAMOUS.webp",
  // These filenames are partly lowercase, and production hosts are case-sensitive.
  "bad-idea-acoustic": "/covers/BAD IDEA (acoustic).webp",
  "copycat-acoustic": "/covers/COPYCAT (acoustic).webp",
  "like-this-acoustic": "/covers/LIKE THIS (acoustic).webp",
  "in-your-dreams-acoustic": "/covers/in your dreams (ACOUSTIC).webp",
  // Artwork for these tracks has not been uploaded yet. Keep a valid CHXNDLER
  // card visible until their individual covers are added.
  // Bump the URL so browsers that cached the earlier COPYCAT artwork reload it.
  copycat: "/covers/COPYCAT.webp?v=3",
};

/** A song's cover art path: overrides, then the static song data, then
 * /covers/<TITLE>.webp with diacritics stripped (POKÉMON -> POKEMON). */
export function songCoverPath(slug: string, title: string): string {
  if (/^AM I PRETTY WHEN I CRY\s*\(ACOUSTIC\)\??$/i.test(title.trim())) {
    return "/covers/AM I PRETTY WHEN I CRY_ (ACOUSTIC).webp";
  }
  // The uploaded artwork is named VACATION.webp even though the catalog
  // release is titled "I'm On Vacation".
  if (/^(?:i['’]m\s+on\s+)?vacation$/i.test(title.trim())) return "/covers/VACATION.webp";
  const normalizedTitle = title.trim().replace(/[‘’ʼ`]/g, "'").toUpperCase();
  if (normalizedTitle === "IN YOUR DREAMS") return "/covers/in your dreams.webp";
  if (normalizedTitle === "A LITTLE SOUL") return "/covers/A LITTLE SOUL.png";
  if (normalizedTitle === "SANTA'S IN MANHATTAN") return "/covers/SANTA'S IN MANHATTAN.png";
  const staticCover = getSongBySlug(slug)?.cover;
  if (COVER_OVERRIDES[slug]) return COVER_OVERRIDES[slug];
  if (staticCover) return staticCover;

  // Supabase song titles are inconsistently cased, while the artwork files
  // (including the locally synced copies of Supabase covers) use uppercase
  // filenames. Preserve the exact title punctuation, only normalizing case
  // and diacritics so titles such as Pokémon resolve to POKEMON.webp.
  // Display titles can end in a question mark that is intentionally omitted
  // from the corresponding cover filename (for example, "Who Taught You to
  // Love?" -> "WHO TAUGHT YOU TO LOVE.webp").
  const filename = title.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\?+$/, "").toUpperCase();
  return `/covers/${filename}.webp`;
}
