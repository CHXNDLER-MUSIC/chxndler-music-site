import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isHiddenAdminSong } from "@/lib/hiddenAdminSongs";
import { isChxndlerCardTask, isCoverArtSection, isLinkedSongTask, isSkyScheduleTask, isSongTaskDateAnchor, songTaskDueDate, withCoverArtStatus, withoutRetiredSongTasks } from "@/lib/songTaskSchedule";
import { songTaskTitle, syncCardTaskWithSteps, syncSquareCoverTasks } from "@/lib/chxndlerCardTask";
import { fileTaskStatusError, syncMissingItemTasks } from "@/lib/missingItemTasks";
import { inferSongTaskSubcategory, isTaskSubcategory } from "@/lib/taskSubcategories";

export const runtime = "nodejs";
const areas = ["chxndler_studio", "chxndler", "unreleased_song"] as const;
const taskStatuses = ["todo", "in_progress", "blocked", "done"] as const;
const priorities = ["low", "normal", "high"] as const;
function songTaskCategoryOverride(title: string, songId: unknown): "music" | "admin" | null {
  if (!songId) return null;
  if (/^(Create Sky\b|Create Spotify Canvas|Make cover art|Create .*cover art|Animate .*cover art)/i.test(title)) return "admin";
  if (/^(Record lyrics|Mix\s)/i.test(title)) return "music";
  return null;
}
async function gate() {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();
  return null;
}

export async function GET() {
  const denied = await gate();
  if (denied) return denied;
  const db = getSupabaseAdmin();
  const { data: songs, error: songError } = await db.from("songs").select("id,title,slug,is_released,release_date,youtube_music_video_url").not("slug", "is", null);
  if (songError) return NextResponse.json({ error: "Unable to load unreleased songs." }, { status: 500 });
  const songRows = songs || [];
  const pageSize = 1000;
  const { data: firstPage, count, error } = await db.from("admin_tasks").select("*", { count: "exact" }).order("due_at", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).range(0, pageSize - 1);
  if (error) return NextResponse.json({ error: "Unable to load tasks. Apply the task tracker migration first." }, { status: 500 });
  const savedTasks = firstPage || [];
  for (let offset = pageSize; offset < (count || 0); offset += pageSize) {
    const { data: page, error: pageError } = await db.from("admin_tasks").select("*").order("due_at", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).range(offset, offset + pageSize - 1);
    if (pageError) return NextResponse.json({ error: "Unable to load all task pages." }, { status: 500 });
    savedTasks.push(...(page || []));
  }
  const tasks = await syncMissingItemTasks(db, savedTasks, songRows);
  const songById = new Map(songRows.map(song => [song.id, song]));
  const allSongIds = [...new Set(tasks.map(task => task.song_id).filter(Boolean))];
  const { data: linkedSongs } = allSongIds.length ? await db.from("songs").select("id,title,slug,release_date").in("id", allSongIds) : { data: [] as Array<{id:string;title:string;slug:string;release_date:string|null}> };
  const songMap = new Map([...(linkedSongs || []), ...songById.values()].map(song => [song.id, song]));
  const contentIds = [...new Set(tasks.map(task => task.content_item_id).filter(Boolean))];
  const { data: content } = contentIds.length ? await db.from("song_content_items").select("id,song_id,title").in("id", contentIds) : { data: [] as Array<{id:string;song_id:string;title:string}> };
  const contentMap = new Map((content || []).map(item => [item.id, item]));
  const visibleTasks = tasks.filter(task => !task.song_id || !isHiddenAdminSong(songMap.get(task.song_id)?.title));
  return NextResponse.json({ tasks: withCoverArtStatus(withoutRetiredSongTasks(visibleTasks)).map(task => {
    const song = task.song_id ? songMap.get(task.song_id) || null : null;
    const taskContent = task.content_item_id ? contentMap.get(task.content_item_id) || null : null;
    const releaseSong = song || (taskContent?.song_id ? songMap.get(taskContent.song_id) || null : null);
    return { ...task, title: songTaskTitle(task), task_subcategory: task.task_subcategory === undefined ? inferSongTaskSubcategory(task) : task.task_subcategory, task_category: songTaskCategoryOverride(task.title, task.song_id) || task.task_category, due_at: songTaskDueDate({ ...task, content: taskContent }, releaseSong?.release_date), song, content: taskContent };
  }) });
}

export async function POST(request: Request) {
  const denied = await gate();
  if (denied) return denied;
  const body = await request.json();
  if (!areas.includes(body.business_area) || typeof body.title !== "string" || !body.title.trim()) return NextResponse.json({ error: "Choose a business and enter a task title." }, { status: 400 });
  if (body.task_subcategory != null && !isTaskSubcategory(body.task_subcategory)) return NextResponse.json({ error: "Choose a valid task subcategory." }, { status: 400 });
  const row: Record<string, unknown> = {
    business_area: body.business_area,
    title: body.title.trim().slice(0, 180),
    status: taskStatuses.includes(body.status) ? body.status : "todo",
    description: typeof body.description === "string" ? body.description.trim().slice(0, 5000) : "",
    priority: priorities.includes(body.priority) ? body.priority : "normal",
    task_category: ["music", "editing", "admin"].includes(body.task_category) ? body.task_category : (body.business_area === "unreleased_song" ? "music" : "admin"),
    parent_task_id: typeof body.parent_task_id === "string" && /^[0-9a-f-]{36}$/i.test(body.parent_task_id) ? body.parent_task_id : null,
    due_at: typeof body.due_at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.due_at) ? body.due_at : null,
    due_at_is_manual: typeof body.due_at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.due_at),
    song_id: null,
  };
  if (isTaskSubcategory(body.task_subcategory)) row.task_subcategory = body.task_subcategory;
  if (body.business_area === "unreleased_song" && (!body.song_id || typeof body.song_id !== "string")) return NextResponse.json({ error: "Choose a song for this task." }, { status: 400 });
  if (body.song_id) {
    if (typeof body.song_id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.song_id)) return NextResponse.json({ error: "Choose a valid song." }, { status: 400 });
    const { data: song } = await getSupabaseAdmin().from("songs").select("id,is_released").eq("id", body.song_id).maybeSingle();
    if (!song || (body.business_area === "unreleased_song" && song.is_released)) return NextResponse.json({ error: "Choose an existing song that matches this task scope." }, { status: 400 });
    row.song_id = song.id;
  }
  row.task_category = songTaskCategoryOverride(String(row.title), row.song_id) || row.task_category;
  const { data, error } = await getSupabaseAdmin().from("admin_tasks").insert(row).select("*").single();
  if (error) return NextResponse.json({ error: "Unable to create task." }, { status: 500 });
  return NextResponse.json({ task: data });
}

export async function PATCH(request: Request) {
  const denied = await gate();
  if (denied) return denied;
  const body = await request.json();
  if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id)) return NextResponse.json({ error: "Invalid task." }, { status: 400 });
  if (body.task_subcategory !== undefined && body.task_subcategory !== null && !isTaskSubcategory(body.task_subcategory)) return NextResponse.json({ error: "Choose a valid task subcategory." }, { status: 400 });
  const db = getSupabaseAdmin();
  const { data: currentTask, error: currentTaskError } = await db.from("admin_tasks").select("title,song_id,content_item_id,song_workflow_key,task_category,status,parent_task_id").eq("id", body.id).maybeSingle();
  if (currentTaskError || !currentTask) return NextResponse.json({ error: "Unable to find this task." }, { status: 404 });
  if (body.status !== undefined && isCoverArtSection(currentTask)) {
    return NextResponse.json({ error: "Cover Art completes on its own once its square, vertical, horizontal, Canvas and Sky tasks are done." }, { status: 400 });
  }
  if (typeof body.status === "string" && taskStatuses.includes(body.status) && body.status !== currentTask.status) {
    const fileError = await fileTaskStatusError(db, currentTask, body.status);
    if (fileError) return NextResponse.json({ error: fileError }, { status: 400 });
  }
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.status === "string" && taskStatuses.includes(body.status)) update.status = body.status;
  if (["music", "editing", "admin"].includes(body.task_category)) update.task_category = body.task_category;
  if (body.task_subcategory !== undefined) update.task_subcategory = body.task_subcategory;
  if (body.parent_task_id === null || body.parent_task_id === "") update.parent_task_id = null;
  else if (typeof body.parent_task_id === "string" && /^[0-9a-f-]{36}$/i.test(body.parent_task_id)) update.parent_task_id = body.parent_task_id;
  if (typeof body.priority === "string" && priorities.includes(body.priority)) update.priority = body.priority;
  if (typeof body.title === "string" && body.title.trim()) update.title = body.title.trim().slice(0, 180);
  if (typeof body.description === "string") update.description = body.description.trim().slice(0, 5000);
  if (body.due_at === null || body.due_at === "") { update.due_at = null; update.due_at_is_manual = true; }
  else if (typeof body.due_at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.due_at)) {
    update.due_at = body.due_at;
    update.due_at_is_manual = true;
  }
  const categoryOverride = songTaskCategoryOverride(typeof update.title === "string" ? update.title : currentTask.title, currentTask.song_id);
  const nextTask = { ...currentTask, title: typeof update.title === "string" ? update.title : currentTask.title };
  if ("due_at" in update && isLinkedSongTask(nextTask)) {
    return NextResponse.json({ error: "Change the Mix or cover art task to reschedule this task." }, { status: 400 });
  }
  if (categoryOverride) update.task_category = categoryOverride;
  if (Object.keys(update).length === 1) return NextResponse.json({ error: "No valid changes provided." }, { status: 400 });
  const linkedTasks: Array<{ id: string; status: string }> = [];
  const { data, error } = await db.from("admin_tasks").update(update).eq("id", body.id).select("id").maybeSingle();
  if (error || !data) return NextResponse.json({ error: "Unable to update this task." }, { status: 500 });
  if (typeof update.status === "string") {
    const cover = await syncSquareCoverTasks(db, { ...currentTask, id: body.id }, update.status);
    if (cover.failed) console.error("[tasks] Cover art saved, but its linked task could not be synced:", body.id);
    linkedTasks.push(...cover.changed);
  }
  if (typeof update.status === "string" && currentTask.song_workflow_key?.startsWith("card_step_")) {
    const { changed, failed } = await syncCardTaskWithSteps(db, { parentTaskId: currentTask.parent_task_id, from: currentTask.status, to: update.status });
    if (failed) console.error("[tasks] Card step saved, but its card task could not be synced:", body.id);
    if (changed) linkedTasks.push(changed);
  }
  if (currentTask.song_id && ("due_at" in update || "title" in update) &&
      [currentTask, nextTask].some(task => isSongTaskDateAnchor(task) || isSkyScheduleTask(task) || isChxndlerCardTask(task))) {
    const { data: songTasks } = await db.from("admin_tasks").select("id,title,song_id,content_item_id,song_workflow_key,due_at").eq("song_id", currentTask.song_id);
    const linkedDueDates = Object.fromEntries((songTasks || []).filter(task => isLinkedSongTask(task) || isChxndlerCardTask(task)).map(task => [task.id, task.due_at]));
    return NextResponse.json({ ok: true, linkedDueDates, linkedTasks });
  }
  return NextResponse.json({ ok: true, linkedTasks });
}
