import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isHiddenAdminSong, normalizeSongTitle } from "@/lib/hiddenAdminSongs";
import { slugify } from "@/lib/slug";
import { isMusicVideoTask, isCoverArtSection, withoutRetiredSongTasks } from "@/lib/songTaskSchedule";
import { songTaskTitle } from "@/lib/chxndlerCardTask";
import { youtubeSkyFor } from "@/lib/sky-youtube";

export async function GET() {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();
  const db = getSupabaseAdmin();
  const [songWithReleaseDate, requests, videos, tasks, outreach, sync, placements, contentItems, brandArts, youtubeContent] = await Promise.all([
    db.from("songs").select("id,title,slug,is_released,release_date,updated_at,audio_status,collaboration_opportunities,video_concept,collaboration_enabled,production_stages,production_tracking_started,production_progress_verified,ready_for_collab,collab_interests,collaboration_description,workflow_stage,next_action,next_action_manual,created_at,sky_video_url,youtube_music_video_url,spotify_url,karaoke_url,practice_notes").order("title", { ascending: true }),
    db.from("collaboration_requests").select("id,song_id,status,submitted_at,contribution_type"),
    db.from("music_video_projects").select("id,song_id,status,visibility,next_action,assigned_videographer,public_concept,public_status,project_type,collaboration_stage"),
    db.from("admin_tasks").select("id,song_id,content_item_id,title,status,priority,due_at,due_at_is_manual,created_at,song_workflow_key").neq("status", "done").not("song_id", "is", null).order("due_at", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }),
    db.from("outreach_records").select("id,song_id,status,category").not("song_id", "is", null),
    db.from("sync_opportunities").select("id,song_id,status").not("song_id", "is", null),
    db.from("sync_placements").select("id,song_id").not("song_id", "is", null),
    db.from("song_content_items").select("id,song_id,status").not("song_id", "is", null),
    db.from("brand_pitches").select("song_title,cover_art_path,hero_art_path").not("cover_art_path", "is", null),
    db.from("youtube_content").select("song_title,video_link").not("video_link", "eq", ""),
  ]);
  let songs: any = songWithReleaseDate;
  let releaseDateAvailable = true;
  let updatedAtAvailable = true;
  let productionProgressVerifiedAvailable = true;
  // Older deployments may not have the optional date columns. Retry without
  // only the missing field so saved production data remains available.
  const coreSongFields = "id,title,slug,is_released,audio_status,collaboration_opportunities,video_concept,collaboration_enabled,production_stages,production_tracking_started,ready_for_collab,collab_interests,collaboration_description,workflow_stage,next_action,next_action_manual,created_at,sky_video_url,youtube_music_video_url,spotify_url,karaoke_url,practice_notes";
  for (let attempt = 0; songs.error && attempt < 3; attempt += 1) {
    const message = songs.error.message;
    if (/release_date/i.test(message) && releaseDateAvailable) releaseDateAvailable = false;
    else if (/updated_at/i.test(message) && updatedAtAvailable) updatedAtAvailable = false;
    else if (/production_progress_verified/i.test(message) && productionProgressVerifiedAvailable) productionProgressVerifiedAvailable = false;
    else break;
    const optionalFields = [releaseDateAvailable ? "release_date" : "", updatedAtAvailable ? "updated_at" : "", productionProgressVerifiedAvailable ? "production_progress_verified" : ""].filter(Boolean).join(",");
    songs = await db.from("songs").select(`${coreSongFields}${optionalFields ? `,${optionalFields}` : ""}`).order("title", { ascending: true });
  }
  if (songs.error) return NextResponse.json({ error: `Unable to load the song catalog: ${songs.error.message}` }, { status: 500 });
  // Projects are an additive feature and may not be migrated in this environment yet.
  const videoRows = videos.error ? [] : videos.data || [];
  const requestRows = requests.error ? [] : requests.data || [];
  const taskRows = withoutRetiredSongTasks(tasks.error ? [] : tasks.data || []).filter(task => !isCoverArtSection(task)).map(task => ({ ...task, title: songTaskTitle(task), due_at: isMusicVideoTask(task) && !task.due_at_is_manual ? null : task.due_at }))
    .sort((a, b) => (a.due_at || "9999-12-31").localeCompare(b.due_at || "9999-12-31"));
  const outreachRows = outreach.error ? [] : outreach.data || [];
  const syncRows = sync.error ? [] : sync.data || [];
  const placementRows = placements.error ? [] : placements.data || [];
  const contentRows = contentItems.error ? [] : contentItems.data || [];
  const youtubeVideoTitles = new Set((youtubeContent.error ? [] : youtubeContent.data || [])
    .filter(row => String(row.video_link || "").trim())
    .map(row => normalizeSongTitle(row.song_title)));
  const brandArtByTitle = new Map<string, string>();
  for (const row of brandArts.data || []) {
    const key = normalizeSongTitle(row.song_title);
    const path = String(row.cover_art_path || row.hero_art_path || "").trim();
    if (key && path && !brandArtByTitle.has(key)) brandArtByTitle.set(key, path);
  }
  const activePitchStatuses = new Set(["Planned", "Sent", "Follow-up"]);
  const terminalSyncStatuses = new Set(["Licensed", "Passed", "Declined", "Closed"]);
  return NextResponse.json({ releaseDateAvailable, updatedAtAvailable, songs: (songs.data || []).filter(song => !isHiddenAdminSong(song.title)).map(song => {
    const musicVideo = videoRows.find(row => row.song_id === song.id && (!row.project_type || row.project_type === "primary")) || null;
    const linkedTask = song.next_action_manual ? null : taskRows.find(task => task.song_id === song.id) || null;
    const activeOutreachCount = outreachRows.filter(row => row.song_id === song.id && activePitchStatuses.has(row.status || "")).length
      + syncRows.filter(row => row.song_id === song.id && !!row.status && !terminalSyncStatuses.has(row.status)).length;
    const stages = song.production_stages || {};
    const savedOrDerived = (key: string, derived: boolean) => typeof stages[key] === "boolean" ? stages[key] : derived;
    const playlistPitched = savedOrDerived("playlist_pitch", outreachRows.some(row => row.song_id === song.id && /playlist/i.test(row.category || "") && ["Contacted", "Sent", "Follow-up", "Interested", "Won", "Accepted"].includes(row.status || "")));
    const syncPlacement = savedOrDerived("sync_placement", placementRows.some(row => row.song_id === song.id));
    const musicVideoReleased = savedOrDerived("music_video_released", !!song.youtube_music_video_url || youtubeVideoTitles.has(normalizeSongTitle(song.title)));
    const skyAssociated = !!song.sky_video_url || !!youtubeSkyFor(song.slug) || stages.sky === true;
    const contentReleased = savedOrDerived("content_released", contentRows.some(row => row.song_id === song.id && row.status === "Published"));
    return ({
    ...song,
    brand_cover_path: brandArtByTitle.get(normalizeSongTitle(song.title)) || null,
    release_date: song.release_date ?? null,
    production_stages: song.production_stages || {},
    production_tracking_started: song.production_tracking_started === true,
    production_progress_verified: productionProgressVerifiedAvailable && song.production_progress_verified === true,
    ready_for_collab: song.ready_for_collab === true,
    collab_interests: Array.isArray(song.collab_interests) ? song.collab_interests : [],
    collaboration_description: song.collaboration_description || "",
    workflow_stage: song.workflow_stage || null,
    next_action: song.next_action || "",
    next_action_manual: song.next_action_manual === true,
    linkedTask,
    activeOutreachCount,
    postRelease: {
      playlistPitched,
      syncPlacement,
      spotifyCanvas: song.production_stages?.spotify_canvas === true,
      sky: skyAssociated,
      chxndlerCard: savedOrDerived("chxndler_card", brandArtByTitle.has(normalizeSongTitle(song.title))),
      musicVideo: musicVideoReleased,
      contentReleased,
    },
    collaboration_opportunities: Array.isArray(song.collaboration_opportunities) ? song.collaboration_opportunities : [],
    requests: requestRows.filter(row => row.song_id === song.id),
    musicVideo,
  }); }) });
}

export async function POST(request: Request) {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();
  const body = await request.json();
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "";
  if (!title) return NextResponse.json({ error: "Enter a song title." }, { status: 400 });
  const db = getSupabaseAdmin();
  const baseSlug = slugify(title);
  let slug = baseSlug;
  for (let suffix = 2; ; suffix += 1) {
    const { data: existing, error } = await db.from("songs").select("id").eq("slug", slug).maybeSingle();
    if (error) return NextResponse.json({ error: `Unable to check the song catalog: ${error.message}` }, { status: 500 });
    if (!existing) break;
    slug = `${baseSlug}-${suffix}`;
  }
  const { data: song, error } = await db.from("songs").insert({ title, slug, is_released: false, collaboration_enabled: false }).select("id,title,slug,is_released,collaboration_enabled,created_at,sky_video_url,youtube_music_video_url").single();
  if (error || !song) return NextResponse.json({ error: `Unable to add this song: ${error?.message || "No song was returned."}` }, { status: 500 });
  return NextResponse.json({ song }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();
  const body = await request.json();
  const db = getSupabaseAdmin();
  if (Array.isArray(body.songIds) && typeof body.ready_for_collab === "boolean") {
    const ids = [...new Set(body.songIds.filter((id: unknown) => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 100);
    if (!ids.length) return NextResponse.json({ error: "Select at least one song." }, { status: 400 });
    const { error } = await db.from("songs").update({ ready_for_collab: body.ready_for_collab }).in("id", ids);
    if (error) return NextResponse.json({ error: "Apply the music workspace migration before changing Ready for Collab." }, { status: 503 });
    return NextResponse.json({ ok: true, updated: ids.length });
  }
  if (typeof body.songId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.songId)) return NextResponse.json({ error: "Invalid song." }, { status: 400 });
  const update: Record<string, any> = {};
  if (typeof body.is_released === "boolean") update.is_released = body.is_released;
  if (typeof body.collaboration_enabled === "boolean") update.collaboration_enabled = body.collaboration_enabled;
  if (["Demo", "In Progress", "Final", "Released"].includes(body.audio_status)) update.audio_status = body.audio_status;
  if (Array.isArray(body.collaboration_opportunities) && body.collaboration_opportunities.every((value: unknown) => ["feature", "video", "remix"].includes(String(value)))) update.collaboration_opportunities = [...new Set(body.collaboration_opportunities)];
  if (typeof body.video_concept === "string") update.video_concept = body.video_concept.trim().slice(0, 500);
  if (typeof body.ready_for_collab === "boolean") update.ready_for_collab = body.ready_for_collab;
  if (Array.isArray(body.collab_interests) && body.collab_interests.every((value: unknown) => typeof value === "string")) {
    const allowed = new Set(["Feature / Vocals", "Remix", "Music Video", "Other"]);
    update.collab_interests = [...new Set(body.collab_interests.filter((value: string) => allowed.has(value)))];
  }
  if (typeof body.collaboration_description === "string") update.collaboration_description = body.collaboration_description.trim().slice(0, 500);
  const hasProductionMilestones = body.production_milestones !== undefined;
  if (Object.prototype.hasOwnProperty.call(body, "workflow_stage")) {
    if (body.workflow_stage !== null && !["Idea", "Writing", "Recording", "Mixing", "Mastering", "Ready"].includes(body.workflow_stage)) return NextResponse.json({ error: "Choose a supported production stage." }, { status: 400 });
    update.workflow_stage = body.workflow_stage;
    update.production_tracking_started = true;
  }
  if (body.production_progress_verified !== undefined) {
    if (typeof body.production_progress_verified !== "boolean") return NextResponse.json({ error: "Production review state must be true or false." }, { status: 400 });
    update.production_progress_verified = body.production_progress_verified;
  }
  if (hasProductionMilestones) {
    const allowed = ["concept", "lyrics", "recorded", "mixed", "mastered"];
    const entries = body.production_milestones && typeof body.production_milestones === "object" && !Array.isArray(body.production_milestones) ? Object.entries(body.production_milestones) : [];
    if (entries.length !== allowed.length || entries.some(([key, value]) => !allowed.includes(key) || typeof value !== "boolean")) return NextResponse.json({ error: "Provide all five production milestone values." }, { status: 400 });
    const { data: current, error: readError } = await db.from("songs").select("production_stages").eq("id", body.songId).single();
    if (readError || !current) return NextResponse.json({ error: "Production milestones are unavailable. Apply the production progress migration." }, { status: 503 });
    const merged = { ...(current.production_stages || {}) } as Record<string, boolean>;
    for (const [key, value] of entries as Array<[string, boolean]>) {
      merged[key] = value;
      if (key === "lyrics") merged.write = value;
      if (key === "recorded") merged.record = value;
      if (key === "mixed") merged.mix = value;
    }
    if (typeof body.workflow_stage === "string" && ["Idea", "Writing", "Recording", "Mixing", "Mastering"].includes(body.workflow_stage)) {
      const requirements: Record<string, string[]> = { Idea: [], Writing: ["concept"], Recording: ["concept", "lyrics"], Mixing: ["concept", "lyrics", "recorded"], Mastering: ["concept", "lyrics", "recorded", "mixed"] };
      const missing = requirements[body.workflow_stage].filter(key => merged[key] !== true && !(key === "lyrics" && merged.write === true) && !(key === "recorded" && merged.record === true));
      const order = ["concept", "lyrics", "recorded", "mixed", "mastered"];
      const stageIndex = ["Idea", "Writing", "Recording", "Mixing", "Mastering"].indexOf(body.workflow_stage);
      const later = order.slice(stageIndex + (body.workflow_stage === "Mastering" ? 1 : 0)).filter(key => merged[key] === true);
      if (missing.length || later.length) return NextResponse.json({ error: missing.length ? `Confirm completed prerequisites before setting ${body.workflow_stage}: ${missing.join(", ")}.` : `The selected stage conflicts with completed milestones: ${later.join(", ")}.` }, { status: 400 });
    }
    update.production_stages = merged;
    update.production_progress_verified = true;
    update.production_tracking_started = true;
  }
  if (typeof body.next_action === "string") { update.next_action = body.next_action.trim().slice(0, 240); update.next_action_manual = Boolean(update.next_action); }
  if (body.release_date === null || (typeof body.release_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.release_date))) update.release_date = body.release_date;
  const stageKeys = ["write", "record", "mix", "cover_art", "spotify_canvas", "sky", "chxndler_card", "karaoke", "music_video", "music_video_released", "content_released", "concept", "lyrics", "recorded", "mastered", "ready", "playlist_pitch", "sync_placement", "instrumental"] as const;
  if (body.stage !== undefined) {
    if (!stageKeys.includes(body.stage) || typeof body.complete !== "boolean") return NextResponse.json({ error: "Invalid production stage." }, { status: 400 });
    const { data: song, error: readError } = await db.from("songs").select("production_stages").eq("id", body.songId).single();
    if (readError || !song) return NextResponse.json({ error: "Production stages are unavailable. Apply the song production stages migration." }, { status: 503 });
    update.production_stages = { ...(song.production_stages || {}), [body.stage]: body.complete };
    update.production_tracking_started = true;
  }
  if (!Object.keys(update).length) return NextResponse.json({ error: "No supported changes provided." }, { status: 400 });
  const { error } = await db.from("songs").update(update).eq("id", body.songId);
  if (error) {
    const schemaError = /ready_for_collab|workflow_stage|production_progress_verified|column/i.test(error.message);
    const message = schemaError
      ? process.env.NODE_ENV === "development" ? `Song database schema error: ${error.message}` : "The song database is missing a required production progress field."
      : "Unable to update this song.";
    return NextResponse.json({ error: message }, { status: schemaError ? 503 : 500 });
  }
  const { data: saved } = await db.from("songs").select("workflow_stage,production_stages,production_tracking_started,production_progress_verified,next_action,next_action_manual").eq("id", body.songId).maybeSingle();
  return NextResponse.json({ ok: true, song: saved });
}
