export const COLLAB_CATALOG_FILTERS = ["collabs", "video"];

export function filterCollabCatalog(songs, filter) {
  if (filter === "collabs") return songs.filter(song => song.readyForCollab === true);
  if (filter === "video") return songs;
  return [];
}
