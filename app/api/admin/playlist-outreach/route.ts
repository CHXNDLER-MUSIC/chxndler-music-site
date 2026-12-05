import { NextResponse } from "next/server";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { publicSiteUrl } from "@/lib/outreachEmail";

export const runtime = "nodejs";
const statuses = ["Suggested", "Draft Ready", "Sent", "Replied", "Placed", "Declined"] as const;
type Row = Record<string, any>;
const profileSections: Record<string, string[]> = {
  genre: ["primary_genre", "subgenres", "similar_artists", "similar_songs"],
  sound: ["production_style", "instrumentation", "vocal_characteristics", "energy_level", "danceability", "tempo_feel"],
  meaning: ["moods", "lyrical_themes", "song_background", "unique_selling_point"],
  playlist: ["target_playlist_categories", "playlist_search_keywords", "listening_occasions", "seasonal_relevance", "target_audience", "geographic_relevance", "playlist_exclusions"],
};
const profileArrays = new Set(["subgenres", "similar_artists", "similar_songs", "instrumentation", "vocal_characteristics", "moods", "lyrical_themes", "target_playlist_categories", "playlist_search_keywords", "listening_occasions", "seasonal_relevance", "geographic_relevance", "playlist_exclusions"]);
const text = (value: unknown, limit = 4000) => typeof value === "string" ? value.trim().slice(0, limit) : "";
const uuid = (value: unknown) => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
const arr = (value: unknown): string[] => Array.isArray(value) ? value.filter(item => typeof item === "string").map(item => item.trim()).filter(Boolean).slice(0, 100) : typeof value === "string" ? value.split(/[,;|]/).map(item => item.trim()).filter(Boolean).slice(0, 100) : [];
const validUrl = (value: unknown) => { const v = text(value, 1000); if (!v) return ""; try { const u = new URL(v); return ["http:", "https:"].includes(u.protocol) ? u.toString() : ""; } catch { return ""; } };
function validatePlaylistInput(row: Record<string, unknown>) {
  if (!text(row.playlist_name,240)) throw new Error("Playlist name is required.");
  for (const field of ["playlist_url","playlist_artwork_url","instagram_url","website_url","submission_url","contact_source_url"]) if (text(row[field],1000) && !validUrl(row[field])) throw new Error(`${field.replaceAll("_"," ")} must be a valid http or https URL.`);
  const email = text(row.email,320); if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Email address is invalid.");
  if (row.follower_count !== undefined && row.follower_count !== null && row.follower_count !== "" && (!Number.isSafeInteger(Number(row.follower_count)) || Number(row.follower_count) < 0)) throw new Error("Follower count must be a nonnegative whole number.");
  if (row.verified_at && Number.isNaN(Date.parse(String(row.verified_at)))) throw new Error("verified_at must be a date.");
}
async function gate() { const auth = await getApiUser(); if (!auth) return { response: unauthorized(), email: "" }; if (!isAdminUser(auth.user)) return { response: forbidden(), email: "" }; return { response: null, email: auth.user.email || "CHXNDLER" }; }
const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
function databaseFailure(area: string, issue: { code?: string; message?: string } | null | undefined) {
  console.error(`[playlist-outreach] ${area} query failed`, { code: issue?.code || null, message: issue?.message || null });
  if (issue?.code === "PGRST200") return fail(`${area} could not load because a related table join is unavailable: ${issue.message || "relationship not found"}`, 503);
  if (["PGRST205", "42P01", "42703"].includes(issue?.code || "")) return fail(`${area} schema is incomplete: ${issue?.message || "required table or column not found"}`, 503);
  return fail(`${area} could not load from the database${issue?.code ? ` (${issue.code})` : ""}.`, 503);
}
const tokenKey = () => createHash("sha256").update(process.env.SUPABASE_SERVICE_ROLE_KEY || "").digest();
function sealToken(token: string) { const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", tokenKey(), iv); const encrypted = Buffer.concat([cipher.update(token,"utf8"),cipher.final()]); return `${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${encrypted.toString("base64url")}`; }
function revealToken(value: string | null) { if (!value || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null; try { const [iv,tag,encrypted]=value.split(".");const decipher=createDecipheriv("aes-256-gcm",tokenKey(),Buffer.from(iv,"base64url"));decipher.setAuthTag(Buffer.from(tag,"base64url"));return Buffer.concat([decipher.update(Buffer.from(encrypted,"base64url")),decipher.final()]).toString("utf8"); } catch { return null; } }

export async function GET(request: Request) {
  const access = await gate(); if (access.response) return access.response;
  const url = new URL(request.url), songId = url.searchParams.get("songId") || "", recordingKey = text(url.searchParams.get("recordingKey"), 100) || "primary";
  const db = getSupabaseAdmin();
  if (url.searchParams.get("database") === "1") {
    const [curators, playlists, opportunities] = await Promise.all([
      db.from("playlist_curators").select("*").order("updated_at",{ascending:false}).limit(2000),
      db.from("playlists").select("*").order("playlist_name").limit(3000),
      db.from("playlist_opportunities").select("id,curator_id,song_id,recording_key,status,updated_at,songs(title),playlist_invitations(id,status,created_at),playlist_outreach_activity(event_type,happened_at,details)").order("updated_at",{ascending:false}).limit(5000),
    ]);
    const issue=[curators.error,playlists.error,opportunities.error].find(Boolean);if(issue)return databaseFailure("Curator database", issue);
    return NextResponse.json({curators:(curators.data||[]).map(curator=>({...curator,playlists:(playlists.data||[]).filter(p=>p.curator_id===curator.id),history:(opportunities.data||[]).filter(o=>o.curator_id===curator.id).slice(0,20),outreach_count:(opportunities.data||[]).filter(o=>o.curator_id===curator.id).length}))});
  }
  if (!uuid(songId)) return fail("Choose a song workspace.");
  const [songRes, profileRes, opportunityRes, curatorRes, playlistRes, demosRes, historyRes, legacyOutreachRes] = await Promise.all([
    db.from("songs").select("id,title,slug,meaning,genre,sub_genre,sub_genre_2,bpm,musical_key,lyrics,is_released,release_date,spotify_url,apple_music_url,youtube_music_video_url,sky_video_url").eq("id", songId).maybeSingle(),
    db.from("song_targeting_profiles").select("*").eq("song_id", songId),
    db.from("playlist_opportunities").select("*,playlist_curators(*),playlist_opportunity_items(*,playlists(*)),playlist_invitations(id,status,created_at,expires_at,revoked_at,token_ciphertext,playlist_invitation_responses(*)),playlist_outreach_activity(id,event_type,details,happened_at)").eq("song_id", songId).eq("recording_key", recordingKey).order("updated_at", { ascending: false }),
    db.from("playlist_curators").select("*").order("updated_at", { ascending: false }).limit(1000),
    db.from("playlists").select("*,playlist_curators(*)").order("updated_at", { ascending: false }).limit(2000),
    db.from("collab_demo_versions").select("id,version,status,notes,uploaded_at,shared_at,storage_path,original_filename").eq("song_id", songId).eq("status", "shared").order("version", { ascending: false }),
    db.from("playlist_opportunities").select("id,song_id,recording_key,curator_id,status,updated_at,songs(title)").order("updated_at",{ascending:false}).limit(5000),
    db.from("outreach_records").select("id,song_id,contact_id,record_type,playlist_name,organization,platform,category,playlist_genre,contact_name,contact_email,contact_method,status,sent_at,follow_up_at,opportunity_url,link,pitch,email_subject,follow_up_subject,follow_up_message,notes,result").eq("song_id", songId).order("updated_at", { ascending: false }),
  ]);
  if (songRes.error || !songRes.data) return fail("Song workspace not found.", 404);
  const error = [profileRes.error, opportunityRes.error, curatorRes.error, playlistRes.error, demosRes.error, historyRes.error, legacyOutreachRes.error].find(Boolean);
  if (error) return databaseFailure("Playlist outreach", error);
  const counts = Object.fromEntries(statuses.map(status => [status, (opportunityRes.data || []).filter(row => row.status === status).length]));
  const opportunities=(opportunityRes.data||[]).map(row=>{
    const invitations=(row.playlist_invitations||[]).map((invite:Row)=>({...invite,token:revealToken(invite.token_ciphertext)}));
    return {...row,playlist_invitations:invitations,playlist_invitation_responses:invitations.flatMap((invite:Row)=>invite.playlist_invitation_responses||[]),relationship_history:row.curator_id?(historyRes.data||[]).filter((entry:Row)=>entry.curator_id===row.curator_id && (entry.song_id!==songId || entry.recording_key!==recordingKey)).slice(0,12):[]};
  });
  const profileRow = (profileRes.data || []).find(row => row.recording_key === recordingKey);
  const legacy = profileRow?.profile && typeof profileRow.profile === "object" ? profileRow.profile : {};
  const aliases: Record<string, string[]> = { production_style: ["sound_production"], target_playlist_categories: ["playlist_categories"] };
  const profile: Row = Object.fromEntries(["recording_type", "electric_acoustic", "language", "explicit_lyrics", "duration"].filter(field => legacy[field] !== undefined).map(field => [field, legacy[field]]));
  profile.primary_genre = songRes.data.genre || null;
  for (const field of Object.values(profileSections).flat()) {
    if (field === "primary_genre") continue; // Canonical value lives on songs.genre.
    let value = profileRow?.[field];
    if (profileRow && Object.prototype.hasOwnProperty.call(profileRow, field)) {
      // Null typed values are intentional empty values. Existing legacy values
      // are migrated into these columns before the app reads the typed schema.
      if (value === null || value === undefined) continue;
    } else {
      for (const alias of aliases[field] || []) if (legacy[alias] !== undefined) { value = legacy[alias]; break; }
      if (value === null || value === undefined) value = legacy[field];
    }
    if (value !== null && value !== undefined) profile[field] = profileArrays.has(field) && typeof value === "string" ? arr(value) : value;
  }
  return NextResponse.json({ song: songRes.data, profile, opportunities, legacyOutreach: legacyOutreachRes.data || [], curators: curatorRes.data || [], playlists: playlistRes.data || [], recordings: [{ key: "primary", label: "Primary recording" }, ...(demosRes.data || []).map(demo => ({ key: demo.id, label: `Version ${demo.version}${demo.notes ? ` · ${demo.notes}` : ""}`, demoId: demo.id }))], counts });
}

async function upsertCurator(db: ReturnType<typeof getSupabaseAdmin>, row: Record<string, unknown>) {
  const email = text(row.email, 320).toLowerCase();
  const data: Record<string, unknown> = {
    first_name: text(row.curator_first_name || row.first_name, 120) || null,
    full_name: text(row.curator_name || row.full_name, 240) || null,
    organization: text(row.organization, 300) || null,
    email: email || null,
    website_url: validUrl(row.website_url) || null,
    instagram_url: validUrl(row.instagram_url) || null,
    preferred_contact_method: text(row.preferred_contact_method, 80) || null,
    submission_instructions: text(row.submission_instructions, 4000) || null,
    submission_url: validUrl(row.submission_url) || null,
    contact_source_url: validUrl(row.contact_source_url) || null,
    verified_at: row.verified_at && !Number.isNaN(Date.parse(String(row.verified_at))) ? new Date(String(row.verified_at)).toISOString() : null,
    notes: text(row.notes, 4000) || null,
    updated_at: new Date().toISOString(),
  };
  const keys = [email ? ["email", email] as const : null].filter(Boolean) as Array<readonly [string,string]>;
  let existing: any = null;
  for (const [field, value] of keys) { const result = await db.from("playlist_curators").select("*").ilike(field, value).maybeSingle(); if (result.data) { existing = result.data; break; } }
  if (!existing && !Object.values(data).some(value => value && value !== data.updated_at)) return null;
  if (existing) {
    const patch = Object.fromEntries(Object.entries(data).filter(([key, value]) => value !== null && value !== "" && value !== undefined && key !== "email" || key === "email" && value));
    const result = await db.from("playlist_curators").update({ ...patch, email: data.email || existing.email }).eq("id", existing.id).select("*").single();
    if (result.error) throw new Error("Unable to update curator details."); return result.data;
  }
  const result = await db.from("playlist_curators").insert(data).select("*").single();
  if (result.error) throw new Error("Unable to save curator details."); return result.data;
}

async function upsertPlaylist(db: ReturnType<typeof getSupabaseAdmin>, input: Record<string, unknown>, curatorId: string | null) {
  const name = text(input.playlist_name, 240); if (!name) throw new Error("Playlist name is required.");
  const playlistUrl = validUrl(input.playlist_url || input.link);
  const spotifyId = text(input.spotify_playlist_id, 100) || playlistUrl.match(/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?playlist\/([A-Za-z0-9]+)/i)?.[1] || null;
  const artwork = validUrl(input.playlist_artwork_url);
  const values: Record<string, unknown> = { playlist_name: name, spotify_playlist_id: spotifyId, playlist_url: playlistUrl || null, playlist_artwork_url: artwork || null, playlist_description: text(input.playlist_description, 3000) || null, follower_count: input.follower_count === "" || input.follower_count == null ? null : Number(input.follower_count), genres: arr(input.genres), moods: arr(input.moods), playlist_categories: arr(input.playlist_categories), featured_artists: arr(input.featured_artists), energy_preferences: arr(input.energy_preferences), production_styles: arr(input.production_styles), listening_contexts: arr(input.listening_contexts), language_preferences: arr(input.language_preferences), song_types: arr(input.song_types), release_statuses: arr(input.release_statuses), release_date_from: input.release_date_from || null, release_date_to: input.release_date_to || null, explicit_lyrics_preferences: arr(input.explicit_lyrics_preferences), musical_keys: arr(input.musical_keys), bpm_min: input.bpm_min == null || input.bpm_min === "" ? null : Number(input.bpm_min), bpm_max: input.bpm_max == null || input.bpm_max === "" ? null : Number(input.bpm_max), notes: text(input.notes, 4000) || null, curator_id: curatorId };
  if (values.follower_count !== null && (!Number.isFinite(values.follower_count) || Number(values.follower_count) < 0)) throw new Error(`Invalid follower_count for ${name}.`);
  let existing: any = null;
  if (spotifyId) existing = (await db.from("playlists").select("*").eq("spotify_playlist_id", spotifyId).maybeSingle()).data;
  if (!existing && playlistUrl) existing = (await db.from("playlists").select("*").ilike("playlist_url", playlistUrl.replace(/\/$/, "")).maybeSingle()).data;
  const merged: Record<string, unknown> = { ...values };
  if (existing) for (const field of ["playlist_url", "playlist_artwork_url", "playlist_description", "follower_count", "genres", "moods", "playlist_categories", "featured_artists", "energy_preferences", "production_styles", "listening_contexts", "language_preferences", "song_types", "release_statuses", "release_date_from", "release_date_to", "explicit_lyrics_preferences", "musical_keys", "bpm_min", "bpm_max", "notes", "curator_id"] as const) {
    const value = values[field]; if (value == null || value === "" || Array.isArray(value) && !value.length) merged[field] = existing[field];
  }
  const result = existing ? await db.from("playlists").update({ ...merged, updated_at: new Date().toISOString() }).eq("id", existing.id).select("*").single() : await db.from("playlists").insert(values).select("*").single();
  if (result.error) throw new Error(`Unable to save playlist ${name}.`); return { playlist: result.data, added: !existing };
}

export async function POST(request: Request) {
  const access = await gate(); if (access.response) return access.response;
  let body: any; try { body = await request.json(); } catch { return fail("Invalid playlist request."); }
  const db = getSupabaseAdmin(), action = text(body.action, 50);
  if (action === "save-profile") {
    if (!uuid(body.songId)) return fail("Choose a valid song.");
    const recordingKey = text(body.recordingKey, 100) || "primary", profile = body.profile;
    if (!profile || typeof profile !== "object" || Array.isArray(profile)) return fail("Invalid targeting profile.");
    const result = await db.from("song_targeting_profiles").upsert({ song_id: body.songId, recording_key: recordingKey, profile, updated_at: new Date().toISOString() }, { onConflict: "song_id,recording_key" });
    if (result.error) return fail("Targeting profile could not be saved.", 500);
    return NextResponse.json({ ok: true });
  }
  if (action === "save-profile-section") {
    if (!uuid(body.songId)) return fail("Choose a valid song.");
    const section = text(body.section, 40), allowed = profileSections[section];
    if (!allowed || !body.values || typeof body.values !== "object" || Array.isArray(body.values)) return fail("Invalid targeting profile section.");
    const patch: Row = {};
    if (section === "genre" && Object.prototype.hasOwnProperty.call(body.values, "primary_genre")) {
      const genre = body.values.primary_genre;
      if (genre !== null && typeof genre !== "string") return fail("primary_genre must be text.");
      const updatedSong = await db.from("songs").update({ genre: typeof genre === "string" ? genre.trim().slice(0, 160) : "" }).eq("id", body.songId).select("id,genre").maybeSingle();
      if (updatedSong.error || !updatedSong.data) return databaseFailure("Song genre", updatedSong.error);
    }
    for (const field of allowed) {
      if (field === "primary_genre") continue;
      if (!Object.prototype.hasOwnProperty.call(body.values, field)) continue;
      const value = body.values[field];
      if (profileArrays.has(field)) {
        if (value !== null && !Array.isArray(value)) return fail(`${field} must be an array.`);
        patch[field] = Array.isArray(value) ? value.filter((item: unknown): item is string => typeof item === "string").map((item: string) => item.trim()).filter(Boolean).slice(0, 100) : null;
      } else {
        if (value !== null && typeof value !== "string") return fail(`${field} must be text.`);
        const normalized = typeof value === "string" ? value.trim().slice(0, 8000) : "";
        if (field === "energy_level" && normalized && !["Low", "Medium", "High"].includes(normalized)) return fail("Energy level must be Low, Medium or High.");
        if (field === "danceability" && normalized && !["Low", "Medium", "High"].includes(normalized)) return fail("Danceability must be Low, Medium or High.");
        if (field === "tempo_feel" && normalized && !["Slow", "Midtempo", "Fast"].includes(normalized)) return fail("Tempo feel must be Slow, Midtempo or Fast.");
        patch[field] = normalized || null;
      }
    }
    if (!Object.keys(patch).length && !(section === "genre" && Object.prototype.hasOwnProperty.call(body.values, "primary_genre"))) return fail("There are no targeting fields to save.");
    const recordingKey = text(body.recordingKey, 100) || "primary";
    const saved = await db.from("song_targeting_profiles").update({ ...patch, updated_at: new Date().toISOString() }).eq("song_id", body.songId).eq("recording_key", recordingKey).select("*").maybeSingle();
    if (saved.error) return databaseFailure("Song targeting profile", saved.error);
    let row = saved.data;
    if (!row) {
      const inserted = await db.from("song_targeting_profiles").insert({ song_id: body.songId, recording_key: recordingKey, ...patch }).select("*").single();
      if (inserted.error) {
        if (inserted.error.code === "23505") {
          const retried = await db.from("song_targeting_profiles").update({ ...patch, updated_at: new Date().toISOString() }).eq("song_id", body.songId).eq("recording_key", recordingKey).select("*").single();
          if (retried.error) return databaseFailure("Song targeting profile", retried.error);
          row = retried.data;
        } else return databaseFailure("Song targeting profile", inserted.error);
      } else row = inserted.data;
    }
    const savedProfile: Row = Object.fromEntries(["recording_type", "electric_acoustic", "language", "explicit_lyrics", "duration"].filter(field => row?.profile?.[field] !== undefined).map(field => [field, row.profile[field]]));
    if (section === "genre" && Object.prototype.hasOwnProperty.call(body.values, "primary_genre")) savedProfile.primary_genre = body.values.primary_genre;
    for (const field of Object.values(profileSections).flat()) if (row?.[field] !== null && row?.[field] !== undefined) savedProfile[field] = row[field];
    Object.assign(savedProfile, patch);
    return NextResponse.json({ ok: true, profile: savedProfile });
  }
  if (action === "import" || action === "add-playlist") {
    if (!uuid(body.songId)) return fail("Choose a valid song.");
    const rows = action === "import" ? body.rows : [body.row];
    if (!Array.isArray(rows) || rows.length > 500) return fail("Import up to 500 playlist records at a time.");
    const recordingKey = text(body.recordingKey, 100) || "primary", summary = { added: 0, updated: 0, skipped: 0, invalid: 0 }, errors: Array<{ index: number; message: string }> = [];
    for (const [index, raw] of rows.entries()) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) { summary.invalid++; errors.push({ index, message: "Playlist data must be an object." }); continue; }
      try {
        validatePlaylistInput(raw);
        const curator = await upsertCurator(db, raw), { playlist, added } = await upsertPlaylist(db, raw, curator?.id || null);
        let opportunity: any = null;
        if (curator?.id) opportunity = (await db.from("playlist_opportunities").select("*").eq("song_id", body.songId).eq("recording_key", recordingKey).eq("curator_id", curator.id).maybeSingle()).data;
        if (!opportunity) {
          const existing = await db.from("playlist_opportunities").select("*").eq("song_id", body.songId).eq("recording_key", recordingKey).is("curator_id", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
          if (!curator?.id && existing.data) {
            const linked = await db.from("playlist_opportunity_items").select("playlist_id").eq("opportunity_id", existing.data.id).eq("playlist_id", playlist.id).maybeSingle();
            if (linked.data) opportunity = existing.data;
          }
        }
        const opportunityValues = { song_id: body.songId, recording_key: recordingKey, curator_id: curator?.id || null, status: "Suggested", updated_at: new Date().toISOString(), match_reason: text(raw.match_reason, 2000) || null, email_subject: text(raw.email_subject, 500) || null, email_pitch: text(raw.email_pitch, 8000) || null, personal_note: text(raw.personal_note, 3000) || null };
        if (!opportunity) {
          const inserted = await db.from("playlist_opportunities").insert(opportunityValues).select("*").single();
          if (inserted.error) throw new Error("Unable to create this song opportunity."); opportunity = inserted.data;
        } else {
          const update: Record<string, unknown> = { updated_at: opportunityValues.updated_at };
          for (const field of ["match_reason", "email_subject", "email_pitch", "personal_note"] as const) if (opportunityValues[field]) update[field] = opportunityValues[field];
          await db.from("playlist_opportunities").update(update).eq("id", opportunity.id);
        }
        const linked = await db.from("playlist_opportunity_items").upsert({ opportunity_id: opportunity.id, playlist_id: playlist.id, match_reason: text(raw.match_reason, 2000) || null }, { onConflict: "opportunity_id,playlist_id", ignoreDuplicates: true });
        if (linked.error) throw new Error("Could not associate playlist with this song.");
        if (added) summary.added++; else summary.updated++;
      } catch (error) { summary.invalid++; errors.push({ index, message: error instanceof Error ? error.message : "Invalid record." }); }
    }
    await db.from("playlist_import_history").insert({ imported_by: access.email, source_name: text(body.sourceName, 240) || null, added_count: summary.added, updated_count: summary.updated, skipped_count: summary.skipped, invalid_count: summary.invalid });
    return NextResponse.json({ summary, errors });
  }
  if (action === "associate-playlists") {
    if (!uuid(body.songId) || !Array.isArray(body.playlistIds) || body.playlistIds.length < 1 || body.playlistIds.length > 100) return fail("Choose one or more playlists to associate.");
    const recordingKey = text(body.recordingKey,100) || "primary";
    const { data: playlists } = await db.from("playlists").select("id,curator_id").in("id",body.playlistIds.filter(uuid));
    if (!playlists?.length) return fail("The selected playlists were not found.",404);
    let added = 0;
    for (const playlist of playlists) {
      let opportunity: any = null;
      if (playlist.curator_id) opportunity = (await db.from("playlist_opportunities").select("id").eq("song_id",body.songId).eq("recording_key",recordingKey).eq("curator_id",playlist.curator_id).maybeSingle()).data;
      if (!opportunity) {
        const created = await db.from("playlist_opportunities").insert({ song_id:body.songId, recording_key:recordingKey, curator_id:playlist.curator_id, status:"Suggested" }).select("id").single();
        if(created.error) return fail("Could not create the song opportunity.",500); opportunity=created.data;
      }
      const item = await db.from("playlist_opportunity_items").upsert({ opportunity_id:opportunity.id,playlist_id:playlist.id },{onConflict:"opportunity_id,playlist_id",ignoreDuplicates:true}).select("id");
      if(item.error) return fail("Could not associate the playlist with this song.",500); if(item.data?.length) added++;
    }
    return NextResponse.json({ok:true,added});
  }
  if (action === "create-invitation") {
    if (!uuid(body.opportunityId)) return fail("Choose an opportunity.");
    const { data: opportunity } = await db.from("playlist_opportunities").select("id,song_id,recording_key,curator_id,songs(title,slug,is_released,release_date)").eq("id", body.opportunityId).maybeSingle();
    if (!opportunity) return fail("Opportunity not found.", 404);
    const demoId = uuid(opportunity.recording_key) ? opportunity.recording_key : null;
    let demoVersionId: string | null = null;
    if (demoId) { const demo = await db.from("collab_demo_versions").select("id,status").eq("id", demoId).eq("song_id", opportunity.song_id).eq("status", "shared").maybeSingle(); if (!demo.data) return fail("That recording is not an approved shared version."); demoVersionId = demo.data.id; }
    if (!demoId && !(opportunity.songs as any)?.is_released) return fail("Select an approved shared recording before creating an unreleased invitation.");
    const token = randomBytes(32).toString("base64url"), tokenHash = createHash("sha256").update(token).digest("hex");
    await db.from("playlist_invitations").update({status:"revoked",revoked_at:new Date().toISOString()}).eq("opportunity_id",opportunity.id).eq("status","active");
    const created = await db.from("playlist_invitations").insert({ opportunity_id: opportunity.id, curator_id: opportunity.curator_id, song_id: opportunity.song_id, recording_key: opportunity.recording_key, demo_version_id: demoVersionId, token_hash: tokenHash, token_ciphertext:sealToken(token), personal_note: text(body.personalNote, 3000), expires_at: body.expiresAt && !Number.isNaN(Date.parse(body.expiresAt)) ? new Date(body.expiresAt).toISOString() : null }).select("id").single();
    if (created.error) return fail("Invitation could not be created.", 500);
    const base = publicSiteUrl(), link = `${base}/playlist-invite/${token}`;
    await db.from("playlist_outreach_activity").insert({ opportunity_id: opportunity.id, invitation_id: created.data.id, event_type: "invitation_created", details: {} });
    return NextResponse.json({ id: created.data.id, link });
  }
  if (action === "event") {
    if (!uuid(body.opportunityId) || !text(body.eventType, 80)) return fail("Choose an opportunity and activity type.");
    const allowed = ["pitch_copied", "pitch_opened", "marked_sent", "follow_up", "manual_response", "placement", "declined", "invitation_revoked", "recording_updated"];
    if (!allowed.includes(body.eventType)) return fail("Unsupported activity type.");
    const details = body.details && typeof body.details === "object" ? body.details : {};
    if (body.eventType === "marked_sent") {
      const record = await db.from("playlist_opportunities").select("id,curator_id,playlist_curators(do_not_contact,preferred_contact_method,email)").eq("id", body.opportunityId).maybeSingle();
      if (!record.data) return fail("Opportunity not found.", 404);
      const curator: any = record.data.playlist_curators;
      if (curator?.do_not_contact) return fail("This curator is marked do not contact.", 409);
      if (curator?.preferred_contact_method === "email" && !curator.email) return fail("This curator has no email address.", 409);
      await db.from("playlist_opportunities").update({ status: "Sent", last_contacted_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", body.opportunityId);
      if (record.data.curator_id) await db.from("playlist_curators").update({ last_contacted_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", record.data.curator_id);
    }
    const result = await db.from("playlist_outreach_activity").insert({ opportunity_id: body.opportunityId, event_type: body.eventType, details });
    if (result.error) return fail("Activity could not be saved.", 500);
    return NextResponse.json({ ok: true });
  }
  if (action === "manual-response") {
    if (!uuid(body.opportunityId) || !["Interested","Not a fit","Other"].includes(body.response)) return fail("Choose a valid response.");
    const { data: invite } = await db.from("playlist_invitations").select("id").eq("opportunity_id",body.opportunityId).eq("status","active").order("created_at",{ascending:false}).limit(1).maybeSingle();
    if (!invite) return fail("Generate an active invitation before recording a response.");
    const submissionKey=randomBytes(20).toString("hex");
    const inserted=await db.from("playlist_invitation_responses").insert({invitation_id:invite.id,response:body.response,message:text(body.message,3000),submission_key:submissionKey});
    if(inserted.error)return fail("Response could not be recorded.",500);
    await db.from("playlist_opportunities").update({status:body.response==="Interested"?"Replied":"Declined",updated_at:new Date().toISOString()}).eq("id",body.opportunityId);
    await db.from("playlist_outreach_activity").insert({opportunity_id:body.opportunityId,invitation_id:invite.id,event_type:"manual_response",details:{response:body.response,message:text(body.message,3000)}});
    return NextResponse.json({ok:true});
  }
  return fail("Unsupported playlist action.");
}

export async function PATCH(request: Request) {
  const access = await gate(); if (access.response) return access.response;
  let body: any; try { body = await request.json(); } catch { return fail("Invalid playlist update."); }
  const db = getSupabaseAdmin();
  if (body.action === "curator") {
    if (!uuid(body.id) || typeof body.do_not_contact !== "boolean") return fail("Choose a curator and contact preference.");
    const saved = await db.from("playlist_curators").update({ do_not_contact: body.do_not_contact, updated_at: new Date().toISOString() }).eq("id", body.id).select("id").maybeSingle();
    if (saved.error || !saved.data) return fail("Curator contact preference could not be updated.",saved.error?500:404);
    return NextResponse.json({ok:true});
  }
  if (body.action === "opportunity") {
    if (!uuid(body.id)) return fail("Choose an opportunity.");
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    for (const field of ["match_reason", "email_subject", "email_pitch", "personal_note"] as const) if (field in body) update[field] = text(body[field], field === "email_pitch" ? 8000 : 4000) || null;
    if ("status" in body) { if (!statuses.includes(body.status)) return fail("Choose a valid playlist status."); update.status = body.status; }
    if ("follow_up_at" in body) { if (body.follow_up_at && (typeof body.follow_up_at !== "string" || Number.isNaN(Date.parse(body.follow_up_at)))) return fail("Choose a valid follow-up date."); update.follow_up_at = body.follow_up_at || null; }
    const result = await db.from("playlist_opportunities").update(update).eq("id", body.id).select("id").maybeSingle();
    if (result.error || !result.data) return fail("Opportunity could not be updated.", result.error ? 500 : 404);
    if (Array.isArray(body.items)) {
      for (const item of body.items) {
        if (!uuid(item.id) || !["Pending", "Placed", "Declined"].includes(item.placement_status)) return fail("Invalid playlist placement update.");
        const saved = await db.from("playlist_opportunity_items").update({ match_reason: text(item.match_reason, 2000) || null, placement_status: item.placement_status, placement_date: item.placement_status === "Placed" ? text(item.placement_date,10) || new Date().toISOString().slice(0,10) : null, placement_notes: text(item.placement_notes,2000) || null }).eq("id", item.id).eq("opportunity_id", body.id);
        if (saved.error) return fail("Playlist details could not be saved.", 500);
      }
    }
    if ("curator_notes" in body) {
      const opportunity = await db.from("playlist_opportunities").select("curator_id").eq("id",body.id).maybeSingle();
      if (opportunity.data?.curator_id) { const saved = await db.from("playlist_curators").update({ notes: text(body.curator_notes,4000) || null, updated_at: new Date().toISOString() }).eq("id",opportunity.data.curator_id); if(saved.error)return fail("Curator notes could not be saved.",500); }
    }
    return NextResponse.json({ ok: true });
  }
  if (body.action === "placement") {
    if (!uuid(body.itemId) || !["Pending", "Placed", "Declined"].includes(body.placementStatus)) return fail("Choose a playlist and valid placement status.");
    const update = { placement_status: body.placementStatus, placement_date: body.placementStatus === "Placed" ? text(body.placementDate, 10) || new Date().toISOString().slice(0,10) : null, placement_notes: text(body.notes, 2000) || null };
    const result = await db.from("playlist_opportunity_items").update(update).eq("id", body.itemId).select("id,opportunity_id").single();
    if (result.error) return fail("Playlist placement could not be updated.", 500);
    const rows = await db.from("playlist_opportunity_items").select("placement_status").eq("opportunity_id", result.data.opportunity_id);
    const allPlaced = !!rows.data?.length && rows.data.every(item => item.placement_status === "Placed");
    await db.from("playlist_opportunities").update({ status: allPlaced ? "Placed" : "Replied", updated_at: new Date().toISOString() }).eq("id", result.data.opportunity_id);
    await db.from("playlist_outreach_activity").insert({ opportunity_id: result.data.opportunity_id, event_type: "placement", details: { item_id: body.itemId, status: body.placementStatus } });
    return NextResponse.json({ ok: true });
  }
  if (body.action === "revoke-invitation") {
    if (!uuid(body.invitationId)) return fail("Choose an invitation.");
    const result = await db.from("playlist_invitations").update({ status: "revoked", revoked_at: new Date().toISOString() }).eq("id", body.invitationId).select("id,opportunity_id").single();
    if (result.error) return fail("Invitation could not be revoked.", 500);
    await db.from("playlist_outreach_activity").insert({ opportunity_id: result.data.opportunity_id, invitation_id: result.data.id, event_type: "invitation_revoked", details: {} });
    return NextResponse.json({ ok: true });
  }
  if (body.action === "update-invitation") {
    if (!uuid(body.invitationId)) return fail("Choose an invitation.");
    const update: Record<string, unknown> = {};
    if ("personalNote" in body) update.personal_note = text(body.personalNote, 3000);
    if (body.recordingKey !== undefined) {
      const invitation = await db.from("playlist_invitations").select("song_id").eq("id", body.invitationId).maybeSingle();
      if (!invitation.data) return fail("Invitation not found.",404);
      const recordingKey = text(body.recordingKey,100) || "primary";
      if (recordingKey === "primary") {
        const song = await db.from("songs").select("is_released").eq("id",invitation.data.song_id).maybeSingle();
        if (!song.data?.is_released) return fail("Unreleased invitations require an approved shared recording.");
        update.recording_key = "primary"; update.demo_version_id = null;
      } else {
        if (!uuid(recordingKey)) return fail("Choose a valid approved recording.");
        const demo = await db.from("collab_demo_versions").select("id").eq("id",recordingKey).eq("song_id",invitation.data.song_id).eq("status","shared").maybeSingle();
        if (!demo.data) return fail("That recording is not approved for sharing.");
        update.recording_key = demo.data.id; update.demo_version_id = demo.data.id;
      }
    }
    if (body.demoVersionId !== undefined) {
      if (!uuid(body.demoVersionId)) return fail("Select an approved recording version.");
      const invitation = await db.from("playlist_invitations").select("song_id,opportunity_id").eq("id", body.invitationId).maybeSingle();
      const demo = await db.from("collab_demo_versions").select("id,status").eq("id", body.demoVersionId).eq("song_id", invitation.data?.song_id).eq("status", "shared").maybeSingle();
      if (!demo.data) return fail("That recording is not approved for sharing.");
      update.demo_version_id = demo.data.id; update.recording_key = demo.data.id;
    }
    const result = await db.from("playlist_invitations").update(update).eq("id", body.invitationId).select("id").single();
    if (result.error) return fail("Invitation could not be updated.", 500);
    return NextResponse.json({ ok: true });
  }
  return fail("Unsupported playlist update.");
}

export async function DELETE(request: Request) {
  const access = await gate(); if (access.response) return access.response;
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!uuid(id)) return fail("Choose a suggestion to remove.");
  const result = await getSupabaseAdmin().from("playlist_opportunities").delete().eq("id", id).eq("status", "Suggested").select("id").maybeSingle();
  if (result.error) return fail("Suggestion could not be removed.", 500);
  if (!result.data) return fail("Only unpitched suggestions can be removed.", 409);
  return NextResponse.json({ ok: true });
}
