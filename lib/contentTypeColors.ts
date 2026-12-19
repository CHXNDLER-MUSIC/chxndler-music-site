// Each content type keeps one color in the Content chart and in content rows.
const typeColors: Record<string, string> = {
  acoustic: "#22C55E", electric: "#3B82F6", other: "#A855F7", "live show": "#F43F5E", episodes: "#D4A373", studio: "#F59E0B",
  "music video": "#FDE047", "behind the scenes": "#14B8A6", scenes: "#6366F1", release: "#C4B5FD", "creative locations": "#A3E635",
  "live performance": "#EA580C", performance: "#E879F9", "song story": "#FDA4AF", cards: "#FD52AF", picture: "#38BDF8",
  short: "#67D9FF", long: "#B99AFF", album: "#FF83C8", music: "#7EE0B5",
};
const spareColors = ["#67E8F9", "#FCA5A5", "#86EFAC", "#FDBA74", "#93C5FD"];

/** A type not listed above gets a spare color picked from its name, so it stays the same everywhere. */
export function contentTypeColor(name: string) {
  const key = name.trim().toLowerCase() || "other";
  return typeColors[key] || spareColors[[...key].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % spareColors.length];
}
