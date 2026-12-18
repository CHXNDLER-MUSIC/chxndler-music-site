export type LibraryElement = "lightning" | "heart" | "darkness" | "water";

export const OPEN_MUSIC_LIBRARY_EVENT = "openMusicLibrary";

/** Ask the song list in the blue display to open, filtered by an Element. The display itself is opened by the caller. */
export function openMusicLibrary(element: LibraryElement) {
  window.dispatchEvent(new CustomEvent(OPEN_MUSIC_LIBRARY_EVENT, { detail: { element } }));
}
