export type CollabCatalogFilter = "collabs" | "video" | "complete";
export const COLLAB_CATALOG_FILTERS: readonly CollabCatalogFilter[];
export const COLLAB_PATH: "/collab";
export function collabSongPath(slug: string): string;
export function isRemixVersion(song: { slug: string; title: string }): boolean;
export function isOpenCollabSong(song: { slug: string; title: string; readyForCollab?: boolean }): boolean;
export function isVideoCatalogSong(song: { slug: string; title: string }): boolean;
export function collabSongTab(song: { slug: string; title: string; readyForCollab?: boolean }): "collabs" | "video";
export function filterCollabCatalog<T extends { audioStatus?: string; isReleased?: boolean; readyForCollab?: boolean; collaborationOpportunities?: string[] }>(songs: T[], filter: CollabCatalogFilter): T[];
