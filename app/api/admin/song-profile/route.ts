import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { songCoverPath } from "@/lib/songCover";
import { canonicalSongMeaningKey } from "@/lib/songMeanings";
import { CARD_COLUMNS, CARD_COPY_TASK_KEY, findCardRow, toChxndlerCard, type CardRow } from "@/lib/chxndlerCard";

async function gate() {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();
  return null;
}

export async function GET(request: Request) {
  const denied = await gate();
  if (denied) return denied;
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid song." }, { status: 400 });
  const db = getSupabaseAdmin();
  const songFields = "id,title,slug,is_released,created_at,spotify_url,apple_music_url,youtube_music_video_url,karaoke_url,sky_video_url,production_stages,production_tracking_started,production_progress_verified,audio_status,workflow_stage,ready_for_collab,collab_interests,collaboration_description,practice_notes,next_action,meaning,category,submit_hub,genre,sub_genre,sub_genre_2,lyrics,bpm,musical_key,capo_fret,chord_shape,metadata_provenance";
  const practiceBaseFields = songFields.replace(",capo_fret,chord_shape", "");
  const coreSongFields = "id,title,slug,is_released,created_at,spotify_url,apple_music_url,youtube_music_video_url,karaoke_url,sky_video_url,production_stages,production_tracking_started,production_progress_verified,audio_status,workflow_stage,ready_for_collab,collab_interests,collaboration_description,practice_notes,next_action";
  let releaseDateAvailable = true;
  let selectedFields = songFields;
  let productionProgressVerifiedAvailable = true;
  let songResult = await db.from("songs").select(`${songFields},release_date`).eq("id", id).maybeSingle();
  if (songResult.error && /production_progress_verified/i.test(songResult.error.message)) {
    productionProgressVerifiedAvailable = false;
    selectedFields = songFields.replace(",production_progress_verified", "");
    songResult = await db.from("songs").select(`${selectedFields},release_date`).eq("id", id).maybeSingle();
  }
  if (songResult.error && /release_date/i.test(songResult.error.message)) {
    releaseDateAvailable = false;
    songResult = await db.from("songs").select(songFields).eq("id", id).maybeSingle();
  }
  if (songResult.error && /capo_fret|chord_shape/i.test(songResult.error.message)) {
    selectedFields = practiceBaseFields;
    songResult = await db.from("songs").select(`${selectedFields}${releaseDateAvailable ? ",release_date" : ""}`).eq("id", id).maybeSingle();
    if (songResult.error && /release_date/i.test(songResult.error.message)) {
      releaseDateAvailable = false;
      songResult = await db.from("songs").select(selectedFields).eq("id", id).maybeSingle();
    }
  }
  if (songResult.error && /meaning|category|submit_hub|sub_genre|\bgenre\b|\blyrics\b|\bbpm\b|musical_key|capo_fret|chord_shape|metadata_provenance/i.test(songResult.error.message)) {
    selectedFields = productionProgressVerifiedAvailable ? coreSongFields : coreSongFields.replace(",production_progress_verified", "");
    songResult = await db.from("songs").select(`${selectedFields}${releaseDateAvailable ? ",release_date" : ""}`).eq("id", id).maybeSingle();
    if (songResult.error && /release_date/i.test(songResult.error.message)) {
      releaseDateAvailable = false;
      songResult = await db.from("songs").select(selectedFields).eq("id", id).maybeSingle();
    }
  }
  const { data: song, error } = songResult;
  if (error) return NextResponse.json({ error: "Unable to load this song workspace." }, { status: 503 });
  if (!song) return NextResponse.json({ error: "Song not found." }, { status: 404 });
  const { data: compositionLink } = await db.from("song_composition_variants").select("composition_song_id").eq("song_id", song.id).maybeSingle();
  const compositionSongId = compositionLink?.composition_song_id || song.id;
  const { data: compositionVariants } = await db.from("song_composition_variants").select("song_id").eq("composition_song_id", compositionSongId);
  const compositionSongIds = [...new Set([song.id, compositionSongId, ...(compositionVariants || []).map(row => row.song_id)])];
  const [{ data: meanings }, { data: video }, { data: requests }, { data: outreach }, { data: placements }, { data: contentItems }, { data: brandCards }, { data: recordingDetails }, { data: compositionDetails }, { data: contributors }, { data: cards }, { data: songElement }, { data: copyTask }] = await Promise.all([
    db.from("song_outreach_status").select("meaning_of_song,category").ilike("song", song.title).not("meaning_of_song", "eq", "").limit(10),
    db.from("music_video_projects").select("id,status,visibility,public_concept,workspace,next_action,assigned_videographer").eq("song_id", song.id).eq("project_type", "primary").maybeSingle(),
    db.from("collaboration_requests").select("id,status,submitted_at,contribution_type,artist_name,message,agreement_status,agreement_terms").in("song_id", compositionSongIds).order("submitted_at", { ascending: false }),
    db.from("outreach_records").select("song_id,status,category").eq("song_id", song.id),
    db.from("sync_placements").select("song_id").eq("song_id", song.id),
    db.from("song_content_items").select("song_id,status").eq("song_id", song.id),
    db.from("brand_pitches").select("song_title"),
    db.from("song_targeting_profiles").select("recording_key,song_details,profile,subgenres,similar_artists,moods,lyrical_themes,production_style,energy_level,vocal_characteristics,listening_occasions").eq("song_id", song.id),
    db.from("song_composition_details").select("details").eq("song_id", compositionSongId).maybeSingle(),
    db.from("song_detail_contributors").select("song_id,recording_key,contributor_role,display_name,ownership_share,pro,ipi_cae,publisher").in("song_id", compositionSongIds),
    db.from("cards").select(CARD_COLUMNS),
    db.from("songs").select("element").eq("id", song.id).maybeSingle(),
    db.from("admin_tasks").select("id,status").eq("song_id", song.id).eq("song_workflow_key", CARD_COPY_TASK_KEY).limit(1).maybeSingle(),
  ]);
  const meaning = song.meaning || (meanings || []).find(item => item.meaning_of_song?.trim())?.meaning_of_song || "";
  const card = toChxndlerCard(findCardRow(cards as CardRow[] | null, song.title));
  const stages = song.production_stages || {};
  const savedOrDerived = (key: string, derived: boolean) => typeof stages[key] === "boolean" ? stages[key] : derived;
  const postRelease = {
    spotifyCanvas: stages.spotify_canvas === true,
    sky: stages.sky === true,
    chxndlerCard: savedOrDerived("chxndler_card", (brandCards || []).some(item => String(item.song_title || "").trim().toLowerCase() === song.title.trim().toLowerCase())),
    musicVideo: savedOrDerived("music_video_released", !!song.youtube_music_video_url),
    contentReleased: savedOrDerived("content_released", (contentItems || []).some(item => item.status === "Published")),
    playlistPitched: savedOrDerived("playlist_pitch", (outreach || []).some(item => /playlist/i.test(item.category || "") && ["Contacted", "Sent", "Follow-up", "Interested", "Won", "Accepted"].includes(item.status || ""))),
    syncPlacement: savedOrDerived("sync_placement", (placements || []).length > 0),
  };
  const storedComposition = (compositionDetails?.details || {}) as Record<string, any>;
  const contributorRows = contributors || [];
  const structuredComposition = { ...storedComposition, contributors: { ...(storedComposition.contributors || {}) } };
  for (const role of ["songwriter", "composer", "lyricist"] as const) {
    const rows = contributorRows.filter(row => row.song_id === compositionSongId && row.recording_key === "composition" && row.contributor_role === role);
    if (rows.length) structuredComposition.contributors[role === "songwriter" ? "songwriters" : `${role}s`] = rows.map(row => role === "songwriter" ? { name: row.display_name, share: row.ownership_share, pro: row.pro || "", ipi: row.ipi_cae || "", publisher: row.publisher || "" } : row.display_name);
  }
  const signedTerms = (requests || []).find(row => row.agreement_status === "signed" && Array.isArray(row.agreement_terms?.writer_splits))?.agreement_terms;
  const signedWriters = Array.isArray(signedTerms?.writer_splits) ? signedTerms.writer_splits.map((row: Record<string, any>) => ({ name: row.name || row.stage_name || "", share: row.share === "" || row.share == null ? null : Number(row.share), pro: row.pro || "", ipi: row.ipi || "", publisher: row.publisher || "" })).filter((row: Record<string, any>) => row.name) : [];
  const effectiveComposition = signedWriters.length && !structuredComposition.contributors.songwriters?.length ? { ...structuredComposition, contributors: { ...structuredComposition.contributors, songwriters: signedWriters } } : structuredComposition;
  const effectiveRecordingDetails = (recordingDetails || []).map(row => {
    const recordingContributors = contributorRows.filter(item => item.song_id === song.id && item.recording_key === row.recording_key);
    if (!recordingContributors.length) return row;
    const details = { ...(row.song_details || {}), rights: { ...(row.song_details?.rights || {}), recording: { ...(row.song_details?.rights?.recording || {}) } } };
    const roles: Record<string, string> = { featured_artist: "featured_artists", producer: "producers", mixing_engineer: "mixing_engineers", mastering_engineer: "mastering_engineers" };
    for (const [role, field] of Object.entries(roles)) {
      const rows = recordingContributors.filter(item => item.contributor_role === role);
      if (rows.length) details.rights.recording[field] = rows.map(item => item.display_name);
    }
    const masters = recordingContributors.filter(item => item.contributor_role === "master_owner");
    if (masters.length) details.rights.recording.owner_splits = masters.map(item => ({ name: item.display_name, share: item.ownership_share }));
    return { ...row, song_details: details };
  });
  return NextResponse.json({ song: { ...song, metadata_provenance: song.metadata_provenance || {}, production_progress_verified: productionProgressVerifiedAvailable && song.production_progress_verified === true, release_date: song.release_date ?? null, meaning: song.meaning ?? "", category: song.category ?? "", submit_hub: song.submit_hub ?? "", genre: song.genre ?? "", sub_genre: song.sub_genre ?? "", sub_genre_2: song.sub_genre_2 ?? "", lyrics: song.lyrics ?? "", bpm: song.bpm ?? null, musical_key: song.musical_key ?? "", capo_fret: song.capo_fret ?? null, chord_shape: song.chord_shape ?? "" }, card, copyTask: copyTask || null, element: songElement?.element || "", postRelease, releaseDateAvailable, meaning, recordingDetails: effectiveRecordingDetails, compositionDetails: effectiveComposition, musicVideo: video || null, requests: requests || [], coverUrl: songCoverPath(song.slug, song.title), lyricUrl: `/api/lyrics/${encodeURIComponent(song.slug)}` });
}

export async function PATCH(request: Request) {
  const denied = await gate();
  if (denied) return denied;
  const body = await request.json();
  if (typeof body.songId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.songId) || (body.meaning !== undefined && typeof body.meaning !== "string") || (body.links !== undefined && (!body.links || typeof body.links !== "object"))) return NextResponse.json({ error: "A song profile update is required." }, { status: 400 });
  if (body.links && Object.values(body.links).some((value: unknown) => typeof value !== "string" || (value !== "" && !/^https?:\/\//i.test(value)))) return NextResponse.json({ error: "Streaming and associated links must be valid http:// or https:// URLs." }, { status: 400 });
  if (body.bpm !== undefined && body.bpm !== null && (!Number.isInteger(body.bpm) || body.bpm < 1 || body.bpm > 400)) return NextResponse.json({ error: "BPM must be between 1 and 400." }, { status: 400 });
  if (body.release_date !== undefined && body.release_date !== null && (typeof body.release_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.release_date) || Number.isNaN(Date.parse(`${body.release_date}T00:00:00Z`)))) return NextResponse.json({ error: "Release date must use YYYY-MM-DD." }, { status: 400 });
  const earlyAdditionalLinks = body.details?.links?.additional;
  if (Array.isArray(earlyAdditionalLinks) && earlyAdditionalLinks.some((link: any) => !link || typeof link.platform !== "string" || typeof link.url !== "string" || (link.url !== "" && !/^https?:\/\//i.test(link.url)))) return NextResponse.json({ error: "Each additional link needs a platform and a valid http:// or https:// URL." }, { status: 400 });
  const db = getSupabaseAdmin();
  const { data: song } = await db.from("songs").select("id,title,slug,metadata_provenance").eq("id", body.songId).single();
  if (!song) return NextResponse.json({ error: "Song not found." }, { status: 404 });
  const { data: compositionLink } = await db.from("song_composition_variants").select("composition_song_id").eq("song_id", song.id).maybeSingle();
  const compositionSongId = compositionLink?.composition_song_id || song.id;
  const { data: compositionVariants } = await db.from("song_composition_variants").select("song_id").eq("composition_song_id", compositionSongId);
  const compositionSongIds = [...new Set([song.id, compositionSongId, ...(compositionVariants || []).map(row => row.song_id)])];
  const recordingKey = typeof body.recordingKey === "string" && /^[a-z0-9_-]{1,80}$/i.test(body.recordingKey) ? body.recordingKey : "primary";
  if (body.details !== undefined || body.compositionDetails !== undefined) {
    if (body.details !== undefined && (!body.details || typeof body.details !== "object" || Array.isArray(body.details))) return NextResponse.json({ error: "Song details must be an object." }, { status: 400 });
    if (body.compositionDetails !== undefined && (!body.compositionDetails || typeof body.compositionDetails !== "object" || Array.isArray(body.compositionDetails))) return NextResponse.json({ error: "Composition details must be an object." }, { status: 400 });
    if (body.details !== undefined) {
      const details = body.details as Record<string, any>;
      const links = Array.isArray(details.links?.additional) ? details.links.additional : [];
      const rawShares = [details.rights?.recording?.chxndler_master_share, ...(details.rights?.recording?.owner_splits || []).map((row: any) => row?.share), body.compositionDetails?.chxndler_publishing_share, ...(body.compositionDetails?.contributors?.songwriters || []).map((row: any) => row?.share)];
      const shares = rawShares.filter((value: unknown) => value !== null && value !== undefined && value !== "");
      if (shares.some((value: unknown) => !Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 100)) return NextResponse.json({ error: "Ownership percentages must be between 0 and 100." }, { status: 400 });
      for (const link of links) {
        if (!link || typeof link.platform !== "string" || typeof link.url !== "string") return NextResponse.json({ error: "Each additional link needs a platform and URL." }, { status: 400 });
        if (link.url && !/^https?:\/\//i.test(link.url)) return NextResponse.json({ error: "Additional links must use a complete http:// or https:// URL." }, { status: 400 });
      }
      // The license file is managed by /api/admin/cover-license; never let a stale form overwrite it.
      const { data: existingProfile } = await db.from("song_targeting_profiles").select("song_details").eq("song_id", song.id).eq("recording_key", recordingKey).maybeSingle();
      const coverLicense = existingProfile?.song_details?.rights?.clearance?.cover_license;
      if (coverLicense) {
        const clearance = details.rights?.clearance || {};
        details.rights = { ...(details.rights || {}), clearance: { ...clearance, cover_license: coverLicense, cover_licensing: !clearance.cover_licensing || clearance.cover_licensing === "Unknown" ? "Obtained" : clearance.cover_licensing } };
      }
      const music = details.music || {};
      const normalized: Record<string, unknown> = {
        song_id: song.id, recording_key: recordingKey, song_details: details, updated_at: new Date().toISOString(),
        subgenres: Array.isArray(music.subgenres) ? music.subgenres : [],
        similar_artists: Array.isArray(music.similar_artists) ? music.similar_artists : [],
        moods: Array.isArray(music.moods) ? music.moods : [],
        lyrical_themes: Array.isArray(music.lyrical_themes) ? music.lyrical_themes : [],
        energy_level: music.energy || null,
        production_style: Array.isArray(music.production_style) ? music.production_style.join(", ") : null,
        listening_occasions: Array.isArray(music.listening_contexts) ? music.listening_contexts : [],
        vocal_characteristics: music.vocal_type ? [music.vocal_type] : [],
      };
      const { error: profileError } = await db.from("song_targeting_profiles").upsert(normalized, { onConflict: "song_id,recording_key" });
      if (profileError) return NextResponse.json({ error: "Song Details storage is not ready. Apply the Song Details migration." }, { status: 503 });
    }
    if (body.compositionDetails !== undefined) {
      const { error: compositionError } = await db.from("song_composition_details").upsert({ song_id: compositionSongId, details: body.compositionDetails, updated_at: new Date().toISOString() }, { onConflict: "song_id" });
      if (compositionError) return NextResponse.json({ error: "Composition Details storage is not ready. Apply the Song Details migration." }, { status: 503 });
      const themes = body.compositionDetails?.general?.lyrical_themes;
      if (Array.isArray(themes)) {
        const { error: themeError } = await db.from("song_targeting_profiles").update({ lyrical_themes: themes.filter((item: unknown) => typeof item === "string") }).in("song_id", compositionSongIds);
        if (themeError) return NextResponse.json({ error: "Composition themes could not be synced to the matching profile." }, { status: 500 });
      }
    }
    const contributorGroups: Array<{ songId: string; key: string; role: string; values: unknown[] }> = [];
    if (body.compositionDetails !== undefined) {
      const rows = body.compositionDetails?.contributors || {};
      contributorGroups.push({ songId: compositionSongId, key: "composition", role: "songwriter", values: Array.isArray(rows.songwriters) ? rows.songwriters : [] });
      contributorGroups.push({ songId: compositionSongId, key: "composition", role: "composer", values: Array.isArray(rows.composers) ? rows.composers : [] });
      contributorGroups.push({ songId: compositionSongId, key: "composition", role: "lyricist", values: Array.isArray(rows.lyricists) ? rows.lyricists : [] });
    }
    if (body.details !== undefined) {
      const recording = body.details?.rights?.recording || {};
      for (const [field, role] of [["featured_artists", "featured_artist"], ["producers", "producer"], ["mixing_engineers", "mixing_engineer"], ["mastering_engineers", "mastering_engineer"]]) contributorGroups.push({ songId: song.id, key: recordingKey, role, values: Array.isArray(recording[field]) ? recording[field] : [] });
      contributorGroups.push({ songId: song.id, key: recordingKey, role: "master_owner", values: Array.isArray(recording.owner_splits) ? recording.owner_splits : [] });
    }
    for (const group of contributorGroups) {
      const rows = group.values.map((value: any) => typeof value === "string" ? { display_name: value.trim() } : value && typeof value === "object" ? { display_name: String(value.name || value.display_name || "").trim(), ownership_share: value.share === "" || value.share == null ? null : Number(value.share), pro: value.pro || null, ipi_cae: value.ipi || value.ipi_cae || null, publisher: value.publisher || null } : null).filter((row: any) => row?.display_name);
      const deduplicated = [...new Map(rows.map((row: any) => [row.display_name.toLowerCase(), row])).values()];
      const current = await db.from("song_detail_contributors").select("id,display_name").eq("song_id", group.songId).eq("recording_key", group.key).eq("contributor_role", group.role);
      if (current.error) return NextResponse.json({ error: "Contributor storage is not ready. Apply the Song Details migration." }, { status: 503 });
      if (deduplicated.length) {
        const inserted = await db.from("song_detail_contributors").upsert(deduplicated.map((row: any) => ({ song_id: group.songId, recording_key: group.key, contributor_role: group.role, ...row, updated_at: new Date().toISOString() })), { onConflict: "song_id,recording_key,contributor_role,display_name" });
        if (inserted.error) return NextResponse.json({ error: "Unable to save song contributors." }, { status: 500 });
      }
      const keep = new Set(deduplicated.map((row: any) => row.display_name.toLowerCase()));
      const staleIds = (current.data || []).filter(row => !keep.has(row.display_name.toLowerCase())).map(row => row.id);
      if (staleIds.length) {
        const removed = await db.from("song_detail_contributors").delete().in("id", staleIds);
        if (removed.error) return NextResponse.json({ error: "Unable to remove contributor records." }, { status: 500 });
      }
    }
  }
  const metadataKeys = ["category", "submit_hub", "genre", "sub_genre", "sub_genre_2", "lyrics", "musical_key", "practice_notes"] as const;
  const metadata: Record<string, string | number | null> = {};
  for (const key of metadataKeys) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== "string") return NextResponse.json({ error: `${key} must be text.` }, { status: 400 });
    metadata[key] = body[key].trim().slice(0, key === "lyrics" ? 50000 : key === "practice_notes" ? 12000 : 500);
  }
  if (body.bpm !== undefined) {
    if (body.bpm !== null && (!Number.isInteger(body.bpm) || body.bpm < 1 || body.bpm > 400)) return NextResponse.json({ error: "BPM must be between 1 and 400." }, { status: 400 });
    metadata.bpm = body.bpm;
  }
  if (body.capo_fret !== undefined) {
    if (body.capo_fret !== null && (!Number.isInteger(body.capo_fret) || body.capo_fret < 0 || body.capo_fret > 24)) return NextResponse.json({ error: "Capo fret must be between 0 and 24." }, { status: 400 });
    metadata.capo_fret = body.capo_fret;
  }
  if (body.chord_shape !== undefined) {
    if (typeof body.chord_shape !== "string") return NextResponse.json({ error: "Chord shape must be text." }, { status: 400 });
    metadata.chord_shape = body.chord_shape.trim().slice(0, 40);
  }
  if (body.release_date !== undefined) {
    if (body.release_date !== null && (typeof body.release_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.release_date) || Number.isNaN(Date.parse(`${body.release_date}T00:00:00Z`)))) return NextResponse.json({ error: "Release date must use YYYY-MM-DD." }, { status: 400 });
    metadata.release_date = body.release_date;
  }
  if (Object.keys(metadata).length) {
    const provenance = { ...((song.metadata_provenance || {}) as Record<string, string>) };
    for (const key of Object.keys(metadata)) delete provenance[key];
    metadata.metadata_provenance = provenance as any;
  }
  if (Object.keys(metadata).length) {
    const { error } = await db.from("songs").update(metadata).eq("id", song.id);
    if (error) return NextResponse.json({ error: "Unable to save song details. Apply the song catalog metadata migration." }, { status: 503 });
  }
  if (typeof body.meaning === "string") {
    const { data: siblings, error: siblingsError } = await db.from("songs").select("id,title,slug");
    if (siblingsError) return NextResponse.json({ error: "Unable to find song versions to update." }, { status: 503 });
    const canonicalKey = canonicalSongMeaningKey(song.title);
    const versionIds = (siblings || []).filter(item => canonicalSongMeaningKey(String(item.title || "")) === canonicalKey).map(item => item.id);
    const meaning = body.meaning.trim().slice(0, 12000);
    const { error: meaningError } = await db.from("songs").update({ meaning }).in("id", versionIds.length ? versionIds : [song.id]);
    if (meaningError) return NextResponse.json({ error: "Unable to save song meaning across its versions." }, { status: 500 });
    const versionTitles = (siblings || []).filter(item => versionIds.includes(item.id)).map(item => String(item.title || "")).filter(Boolean);
    const { data: records, error: findError } = await db.from("song_outreach_status").select("id").in("song", versionTitles);
    if (findError) return NextResponse.json({ error: "Apply the song outreach migration before saving song meaning." }, { status: 503 });
    if (records?.length) {
      const { error } = await db.from("song_outreach_status").update({ meaning_of_song: meaning, updated_at: new Date().toISOString() }).in("song", versionTitles);
      if (error) return NextResponse.json({ error: "Unable to save song meaning." }, { status: 500 });
    } else {
      const { error } = await db.from("song_outreach_status").insert({ song: song.title.toUpperCase(), category: "BLOGS & PRESS", meaning_of_song: meaning });
      if (error) return NextResponse.json({ error: "Unable to save song meaning." }, { status: 500 });
    }
  }
  if (body.links) {
    const allowed = ["spotify_url", "apple_music_url", "youtube_music_video_url", "karaoke_url", "sky_video_url"] as const;
    const links: Record<string, string | null> = {};
    for (const key of allowed) {
      if (!(key in body.links)) continue;
      const value = body.links[key];
      if (typeof value !== "string") return NextResponse.json({ error: "Song links must be text URLs." }, { status: 400 });
      const trimmed = value.trim();
      if (trimmed && !/^https:\/\//i.test(trimmed)) return NextResponse.json({ error: "Use a complete https:// link for each service." }, { status: 400 });
      links[key] = trimmed || null;
    }
    if (!Object.keys(links).length) return NextResponse.json({ error: "No song links were provided." }, { status: 400 });
    const { error } = await db.from("songs").update(links).eq("id", song.id);
    if (error) return NextResponse.json({ error: "Unable to save song links." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
