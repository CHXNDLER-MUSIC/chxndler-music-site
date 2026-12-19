import { createHash } from "node:crypto";
import { musicVideoStep } from "./musicVideoSteps.ts";
import { slugify } from "./slug.ts";

/**
 * Works out which tasks should exist because something is missing: a Finance
 * expense, a song's audio, or a song's layback. No database access here;
 * lib/missingItemTasks.ts loads the data and saves the result.
 */

/** Marks for admin_tasks.song_workflow_key. A resolved expense was closed here, not by hand, so it can reopen. */
export const MISSING_AUDIO_KEY = "missing_audio";
export const MISSING_EXPENSE_KEY = "missing_expense";
export const RESOLVED_EXPENSE_KEY = "missing_expense_resolved";

export type MissingTask = {
  id: string;
  business_area: "chxndler" | "unreleased_song";
  song_id: string | null;
  title: string;
  description: string;
  task_category: "music" | "editing" | "admin";
  task_subcategory: "production" | "music_video" | null;
  song_workflow_key: string | null;
  workflow_order: number | null;
  due_at: string | null;
};
type FinanceRow = { id: string; category: string; name: string; vendor: string | null; amount: number | null; actual_amount: number | null; frequency: string | null; status: string; payment_status: string | null; receipt_paths: string[] | null };
type PaymentRow = { id: string; finance_record_id: string; purchased_on: string | null; notes: string | null };
type SongRow = { id: string; title: string; slug: string; is_released?: boolean | null; release_date?: string | null };
export type ExistingTask = { id: string; title: string; status: string; song_id: string | null; content_item_id?: string | null; song_workflow_key?: string | null };
export type TaskChange = { id: string; status: string; song_workflow_key?: string };

/** The same missing item always gets the same task id, so loading the list twice cannot create it twice. */
export function missingTaskId(key: string): string {
  const hex = createHash("sha1").update(`chxndler-missing:${key}`).digest("hex");
  const variant = ((parseInt(hex[16], 16) & 3) | 8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const monthLabel = (month: string) => new Date(`${month}-01T12:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
const dayLabel = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Finished months after the first payment that have no payment. The current month may still be billed, so it never counts. */
function missingMonths(dates: string[], today: string): string[] {
  const paid = new Set(dates.map(date => date.slice(0, 7)));
  const first = [...paid].sort()[0];
  if (!first) return [];
  const months: string[] = [];
  let [year, month] = first.split("-").map(Number);
  for (;;) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    if (key >= today.slice(0, 7)) return months;
    if (!paid.has(key)) months.push(key);
    if (++month > 12) { month = 1; year += 1; }
  }
}

export function missingExpenseTasks(records: FinanceRow[], payments: PaymentRow[], today: string): MissingTask[] {
  const tasks: MissingTask[] = [];
  const add = (key: string, title: string, description: string) => tasks.push({
    id: missingTaskId(`expense:${key}`), business_area: "chxndler", song_id: null, title: title.slice(0, 180), description,
    task_category: "admin", task_subcategory: null, song_workflow_key: MISSING_EXPENSE_KEY, workflow_order: null, due_at: null,
  });
  for (const record of records) {
    const label = record.vendor && record.vendor !== record.name ? `${record.vendor} (${record.name})` : record.name;
    // Future rows are expected charges, not payments.
    const made = payments.filter(payment => payment.finance_record_id === record.id && (!payment.purchased_on || payment.purchased_on <= today));
    for (const payment of made) {
      if ((record.receipt_paths || []).some(path => path.startsWith(`${record.id}/payments/${payment.id}/`))) continue;
      add(`${record.id}:receipt:${payment.id}`, `Add receipt for ${label} payment${payment.purchased_on ? ` on ${dayLabel(payment.purchased_on)}` : ""}`, "This payment has no receipt attached in Finance.");
    }
    if (record.status === "cancelled") continue;
    if (record.amount === null && record.actual_amount === null) add(`${record.id}:price`, `Add a price for ${label}`, "This Finance line item has no amount.");
    if (record.category !== "Software") continue;
    if (!made.length && record.payment_status !== "paid" && ["active", "needs_review"].includes(record.status)) {
      add(`${record.id}:payment`, `Log a payment for ${label}`, "No payment is recorded in Finance. Mark this done if you haven't been charged.");
    }
    if (record.frequency !== "monthly") continue;
    for (const month of missingMonths(made.flatMap(payment => payment.purchased_on ? [payment.purchased_on] : []), today)) {
      add(`${record.id}:month:${month}`, `Log ${label} payment for ${monthLabel(month)}`, "No payment is recorded for this month in Finance. Mark this done if you weren't billed.");
    }
  }
  return tasks;
}

/** Matches /api/audio: a full recording named after the song's slug or title. Instrumentals and laybacks don't count. */
export function songHasAudio(song: { title: string; slug: string }, paths: string[]): boolean {
  const keys = new Set([slugify(song.slug), slugify(song.title)]);
  return paths.some(path => {
    const name = path.split("/").pop() || "";
    if (!/\.(mp3|wav|m4a|aac|ogg|opus|flac|aiff?)$/i.test(name)) return false;
    return keys.has(slugify(name.replace(/\.[^.]+$/, "").replace(/[\s_-]+v\d+$/i, "")));
  });
}

export function missingAudioTasks(songs: SongRow[], paths: string[]): MissingTask[] {
  return songs.filter(song => !songHasAudio(song, paths)).map(song => {
    // One week before release, the same offset the database uses when a release date changes.
    const due = song.release_date ? new Date(new Date(`${song.release_date.slice(0, 10)}T00:00:00Z`).getTime() - 7 * 86_400_000).toISOString().slice(0, 10) : null;
    return {
      id: missingTaskId(`audio:${song.id}`), business_area: song.is_released ? "chxndler" as const : "unreleased_song" as const, song_id: song.id,
      title: `Add audio ${song.title}`.slice(0, 180), description: "This song has no audio file on the site. This finishes on its own once the audio is uploaded.",
      task_category: "music" as const, task_subcategory: "production" as const, song_workflow_key: MISSING_AUDIO_KEY, workflow_order: 5, due_at: due,
    };
  });
}

export function isLaybackTask(task: { title: string; song_id?: string | null; content_item_id?: string | null }): boolean {
  return Boolean(task.song_id && !task.content_item_id && /^make song layback\b/i.test(task.title));
}

/** Saved tasks whose status no longer agrees with what is missing. Pass null for anything that could not be checked. */
export function missingTaskChanges(tasks: ExistingTask[], found: { expenses: MissingTask[] | null; audio: MissingTask[] | null; laybackSongIds: Set<string> | null }): TaskChange[] {
  const expenseIds = found.expenses && new Set(found.expenses.map(task => task.id));
  const audioIds = found.audio && new Set(found.audio.map(task => task.id));
  return tasks.flatMap((task): TaskChange[] => {
    const done = task.status === "done";
    if (task.song_workflow_key === MISSING_EXPENSE_KEY || task.song_workflow_key === RESOLVED_EXPENSE_KEY) {
      if (!expenseIds) return [];
      const resolved = task.song_workflow_key === RESOLVED_EXPENSE_KEY;
      if (!expenseIds.has(task.id)) return done && resolved ? [] : [{ id: task.id, status: "done", song_workflow_key: RESOLVED_EXPENSE_KEY }];
      // Missing again, for example after its payment was removed. One checked off by hand stays done.
      return resolved ? [{ id: task.id, status: "todo", song_workflow_key: MISSING_EXPENSE_KEY }] : [];
    }
    const missing = task.song_workflow_key === MISSING_AUDIO_KEY ? audioIds && audioIds.has(task.id)
      : isLaybackTask(task) ? found.laybackSongIds && !found.laybackSongIds.has(task.song_id!) : null;
    if (missing === null || missing !== done) return [];
    return [{ id: task.id, status: missing ? "todo" : "done" }];
  });
}

const addedVideoSteps = [
  { step: 1, key: "concept", name: "Finalize music video concept", description: "Lock the idea, look and shot list before recording." },
  { step: 2, key: "record", name: "Record music video", description: "Film the full music video and footage for the shorts." },
];

/**
 * The concept and recording tasks, which the database doesn't create itself, for
 * every song that has a "Create Music Video" task and lacks them. They start as
 * done when the full video is already edited or on YouTube.
 */
export function missingMusicVideoTasks(
  songs: Array<{ id: string; title: string; youtube_music_video_url?: string | null }>,
  tasks: Array<ExistingTask & { business_area?: string }>,
): Array<MissingTask & { status: string }> {
  const bySong = new Map<string, typeof tasks>();
  for (const task of tasks) {
    if (!task.song_id || task.content_item_id || musicVideoStep(task.title) < 0) continue;
    bySong.set(task.song_id, [...(bySong.get(task.song_id) || []), task]);
  }
  return songs.flatMap(song => {
    const existing = bySong.get(song.id) || [];
    const main = existing.find(task => musicVideoStep(task.title) === 0);
    if (!main) return [];
    const finished = Boolean(song.youtube_music_video_url) || existing.some(task => /^edit full music video\b/i.test(task.title) && task.status === "done");
    return addedVideoSteps.filter(item => !existing.some(task => musicVideoStep(task.title) === item.step)).map(item => ({
      id: missingTaskId(`music-video-${item.key}:${song.id}`),
      business_area: main.business_area === "chxndler" ? "chxndler" as const : "unreleased_song" as const,
      song_id: song.id, title: `${item.name} ${song.title}`.slice(0, 180), description: item.description,
      task_category: "editing" as const, task_subcategory: "music_video" as const, song_workflow_key: null, workflow_order: 10, due_at: null,
      status: finished ? "done" : "todo",
    }));
  });
}
