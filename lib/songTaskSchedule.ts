type SchedulableSongTask = {
  title: string;
  song_workflow_key?: string | null;
  due_at?: string | null;
  due_at_is_manual?: boolean;
  content?: { title?: string | null } | null;
};

const releaseOffsets: Record<string, number> = {
  instrumental: 28,
  lyrics: 21,
  recorded: 14,
  mixed: 10,
  mastered: 7,
  cover_art: 28,
  canvas: 14,
  sky: 14,
  card: 14,
  music_video: 21,
  distribution: 7,
};

function offsetFor(task: SchedulableSongTask) {
  const key = task.song_workflow_key || "";
  if (key in releaseOffsets) return releaseOffsets[key];

  const title = `${task.title} ${task.content?.title || ""}`.toLowerCase();
  if (title.includes("complete song profile")) return 35;
  if (title.includes("instrumental")) return 28;
  if (title.includes("lyric")) return 21;
  if (title.includes("vocal") || title.includes("record")) return 14;
  if (title.includes("master")) return 7;
  if (title.includes("mix")) return 10;
  if (title.includes("cover art") || title.includes("cover image")) return 28;
  if (title.includes("canvas") || title.includes("sky")) return 14;
  if (title.includes("chxndler card")) return 14;
  if (title.includes("music video") && title.includes("short")) return 7;
  if (title.includes("music video") || title.includes("layback")) return 21;
  if (title.includes("distribution") || title.includes("distrokid")) return 7;
  return 0;
}

/** Compute a release-relative task date unless a user explicitly set or cleared it. */
export function songTaskDueDate(task: SchedulableSongTask, releaseDate: string | null | undefined) {
  if (task.due_at_is_manual) return task.due_at || null;
  if (!releaseDate) return task.due_at || null;
  const date = new Date(`${releaseDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return task.due_at || null;
  date.setUTCDate(date.getUTCDate() - offsetFor(task));
  return date.toISOString().slice(0, 10);
}
