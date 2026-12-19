import type { SupabaseClient } from "@supabase/supabase-js";
import { isHiddenAdminSong } from "./hiddenAdminSongs";
import { laybackPath } from "./layback";
import { isLaybackTask, missingAudioTasks, missingExpenseTasks, missingMusicVideoTasks, missingTaskChanges, songHasAudio, MISSING_AUDIO_KEY, type ExistingTask } from "./missingItems";
import { slugify } from "./slug";

type Song = { id: string; title: string; slug: string; is_released?: boolean | null; release_date?: string | null; youtube_music_video_url?: string | null };
const pageSize = 1000;

/** Every file in the tracks bucket, or null when any part of it could not be read. */
async function listTracks(db: SupabaseClient, folder = "", depth = 0): Promise<string[] | null> {
  const paths: string[] = [], folders: string[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db.storage.from("tracks").list(folder, { limit: pageSize, offset });
    if (error || !data) return null;
    for (const item of data) if (item.name) (item.id ? paths : folders).push(folder ? `${folder}/${item.name}` : item.name);
    if (data.length < pageSize) break;
  }
  if (depth >= 6) return paths;
  const nested = await Promise.all(folders.map(path => listTracks(db, path, depth + 1)));
  return nested.some(list => list === null) ? null : [...paths, ...nested.flatMap(list => list!)];
}

async function loadExpenses(db: SupabaseClient) {
  const records = await db.from("finance_records").select("id,category,name,vendor,amount,actual_amount,frequency,status,payment_status,receipt_paths");
  if (records.error) return null;
  const payments: Array<{ id: string; finance_record_id: string; purchased_on: string | null; notes: string | null }> = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db.from("finance_purchase_instances").select("id,finance_record_id,purchased_on,notes").order("id").range(offset, offset + pageSize - 1);
    if (error) return null;
    payments.push(...data);
    if (data.length < pageSize) break;
  }
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return missingExpenseTasks(records.data || [], payments, today);
}

/**
 * Create a task for each missing expense, song audio file and music video step, and open or close
 * those and the layback tasks to match. Returns the task list with the changes.
 * Anything that can't be read is left alone, so an outage never opens or closes tasks.
 */
export async function syncMissingItemTasks<T extends ExistingTask>(db: SupabaseClient, tasks: T[], songs: Song[]): Promise<T[]> {
  try {
    const [expenses, listed] = await Promise.all([loadExpenses(db), listTracks(db)]);
    // An empty bucket means a failed read, not that every song lost its audio.
    const paths = listed?.length ? listed : null;
    const files = paths && new Set(paths);
    const audio = paths && missingAudioTasks(songs.filter(song => !isHiddenAdminSong(song.title)), paths);
    const laybackSongIds = files && new Set(songs.filter(song => files.has(laybackPath(slugify(song.slug)))).map(song => song.id));

    const ids = new Set(tasks.map(task => task.id));
    const songTitles = new Set(tasks.filter(task => task.song_id).map(task => `${task.song_id}:${task.title}`));
    const musicVideo = missingMusicVideoTasks(songs.filter(song => !isHiddenAdminSong(song.title)), tasks);
    const missing = [...(expenses || []), ...(audio || []), ...musicVideo].filter(task => !ids.has(task.id) && !(task.song_id && songTitles.has(`${task.song_id}:${task.title}`)));
    const changes = missingTaskChanges(tasks, { expenses, audio, laybackSongIds });

    let created: T[] = [];
    if (missing.length) {
      const { data, error } = await db.from("admin_tasks").upsert(missing.map(task => ({ status: "todo", ...task })), { onConflict: "id", ignoreDuplicates: true }).select("*");
      if (error) console.error("[tasks] Missing item tasks could not be created:", error.message);
      else created = (data || []) as unknown as T[];
    }
    const saved = new Map<string, Partial<ExistingTask>>();
    const groups = new Map<string, { values: Partial<ExistingTask>; ids: string[] }>();
    for (const { id, ...values } of changes) {
      const key = JSON.stringify(values);
      groups.set(key, { values, ids: [...(groups.get(key)?.ids || []), id] });
    }
    for (const group of groups.values()) {
      const { error } = await db.from("admin_tasks").update({ ...group.values, updated_at: new Date().toISOString() }).in("id", group.ids);
      if (error) console.error("[tasks] Missing item tasks could not be updated:", error.message);
      else group.ids.forEach(id => saved.set(id, group.values));
    }
    return [...tasks.map(task => saved.has(task.id) ? { ...task, ...saved.get(task.id) } : task), ...created];
  } catch (cause) {
    console.error("[tasks] Missing items could not be checked:", cause instanceof Error ? cause.message : cause);
    return tasks;
  }
}

/** Audio and layback tasks follow the uploaded file. Returns why a status can't be saved, or null when it can. */
export async function fileTaskStatusError(db: SupabaseClient, task: Pick<ExistingTask, "title" | "song_id" | "content_item_id" | "song_workflow_key">, status: string): Promise<string | null> {
  const layback = isLaybackTask(task);
  if (!task.song_id || (!layback && task.song_workflow_key !== MISSING_AUDIO_KEY)) return null;
  const [{ data: song }, paths] = await Promise.all([db.from("songs").select("title,slug").eq("id", task.song_id).maybeSingle(), listTracks(db)]);
  if (!song?.slug || !paths?.length) return "Song files can't be checked right now. Try again in a moment.";
  const exists = layback ? paths.includes(laybackPath(slugify(song.slug))) : songHasAudio(song, paths);
  if (status === "done" && !exists) return layback
    ? "This layback isn't on the site yet. Save it in the Drive LAYBACK folder and run the layback sync; this task then finishes on its own."
    : "This song has no audio on the site yet. This task finishes on its own once the audio is uploaded.";
  if (status !== "done" && exists) return `This song's ${layback ? "layback" : "audio"} is already on the site, so this task stays done.`;
  return null;
}
