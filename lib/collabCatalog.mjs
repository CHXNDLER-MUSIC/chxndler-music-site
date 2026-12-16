export const COLLAB_CATALOG_FILTERS = ["collabs", "video"];

export const COLLAB_PATH = "/collab";

export function collabSongPath(slug) {
  return `${COLLAB_PATH}/${encodeURIComponent(slug)}`;
}

export function isRemixVersion(song) {
  return /\bremix\b|bluma game soundtrack/i.test(song.title) || /-remix$|-bluma-game-soundtrack$/i.test(song.slug);
}

export function isOpenCollabSong(song) {
  return song.readyForCollab === true && !isRemixVersion(song);
}

export function isVideoCatalogSong(song) {
  return !isRemixVersion(song) && !/\s*\(acoustic\)$/i.test(song.title) && !/-acoustic$/i.test(song.slug);
}

export function collabSongTab(song) {
  return isOpenCollabSong(song) ? "collabs" : "video";
}

export function filterCollabCatalog(songs, filter) {
  if (filter === "collabs") return songs.filter(song => song.readyForCollab === true);
  if (filter === "video") return songs;
  return [];
}
