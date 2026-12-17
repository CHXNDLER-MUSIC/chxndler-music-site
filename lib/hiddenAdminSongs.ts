/** Interludes and ambient audio stored in the songs table that are not songs to manage in the admin. */
const HIDDEN_ADMIN_SONG_TITLES = new Set([
  "welcome back",
  "welcome to the heartverse",
  "you are home",
  "space music",
]);

export function normalizeSongTitle(title: unknown) {
  return String(title || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function isHiddenAdminSong(title: unknown) {
  return HIDDEN_ADMIN_SONG_TITLES.has(normalizeSongTitle(title));
}
