const suppliedReleaseDates: Record<string, string> = {
  "happy meal acoustic": "2027-01-22",
  "american dream acoustic": "2026-12-25",
  "american dream": "2026-12-11",
  "am i pretty when i cry acoustic": "2026-11-27",
  "am i pretty when i cry": "2026-11-13",
  "emo girl": "2026-10-30",
  playdough: "2026-10-30",
  "tide in": "2026-10-30",
  "i would die for your love acoustic": "2026-10-16",
  "i would die for your love": "2026-10-02",
  "i like me better": "2026-09-18",
  "feeling this": "2026-09-04",
  "cheerleader acoustic": "2026-08-21",
  cheerleader: "2026-08-07",
  "always on my mind acoustic": "2026-07-24",
  "always on my mind": "2026-07-10",
  "sugar were going down": "2026-06-26",
  "whats my age again": "2026-06-12",
  "letting go": "2026-05-29",
  "make believe": "2026-05-15",
  "alone acoustic": "2026-05-01",
  alone: "2026-04-17",
  "mr brightside": "2026-02-27",
  "colors of our home acoustic": "2025-12-05",
  "colors of our home": "2025-11-28",
  "colors of our home bluma game soundtrack": "2025-11-21",
  "ocean girl remix": "2025-08-22",
  "ocean girl acoustic": "2025-08-15",
  "ocean girl": "2025-08-08",
  "kid forever 永遠の子供": "2025-08-01",
  "kid forever": "2025-08-01",
  "game boy heart ゲームボーイの心": "2025-07-18",
  "game boy heart": "2025-07-18",
  "brain freeze": "2025-07-04",
  baby: "2025-06-27",
  collide: "2025-06-06",
  pokemon: "2025-04-04",
  "be my bee": "2025-01-01",
  "were just friends mickey jas remix": "2024-12-21",
  paris: "2024-11-17",
  "house party": "2024-07-20",
  "were just friends dmvrco remix": "2023-04-08",
  "were just friends": "2023-01-01",
};

function normalizeTitle(title: string): string {
  return title.normalize("NFD").replace(/[\u0300-\u036f\u3099\u309a]/g, "").replace(/[’‘ʼ`']/g, "").toLowerCase().replace(/[^a-z0-9\u3040-\u30ff\u3400-\u9fff]+/g, " ").trim().replace(/\s+/g, " ");
}
const normalizedReleaseDates = new Map(Object.entries(suppliedReleaseDates).map(([title, date]) => [normalizeTitle(title), date]));

/** Use the confirmed release plan for catalog cards; unscheduled unreleased
 * songs receive the temporary date supplied by the artist. */
export function songReleaseDate(title: string, isReleased: boolean, databaseDate?: string | null): string | null {
  const planned = normalizedReleaseDates.get(normalizeTitle(title));
  if (planned) return planned;
  if (!isReleased) return "2027-12-31";
  return databaseDate?.slice(0, 10) || null;
}
