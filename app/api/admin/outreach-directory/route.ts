import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";
type Row = Record<string, any>;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const uuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
const text = (value: unknown, limit = 1000) => typeof value === "string" ? value.trim().slice(0, limit) : "";
async function gate() {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();
  return null;
}

export async function GET() {
  const denied = await gate(); if (denied) return denied;
  const db = getSupabaseAdmin();
  const [contacts, playlists, songs, ideas, opportunities, links, pitchCatalog, pitchMatches, pitchTargets] = await Promise.all([
    db.from("marketing_contacts").select("id,first_name,last_name,email,phone,venue,role_title,industry_category,categories,relationship,note,website_url,social_profiles,last_contacted_at").order("first_name").limit(5000),
    db.from("playlists").select("id,playlist_name,platform,playlist_url,playlist_artwork_url,follower_count,genres,moods,playlist_categories,submission_method,notes,curator_id").order("playlist_name").limit(5000),
    db.from("songs").select("id,title,slug,is_released,release_date,meaning,genre,bpm").order("title").limit(2000),
    db.from("sync_ideas").select("id,song_id,song_title,big_category,core_emotion,movies,tv_cartoons,anime,playlists,text_hooks,scenes_to_search,notes,is_favorite").order("song_title").limit(3000),
    db.from("outreach_records").select("id,category,song_id,song_title,contact_id,playlist_id,sync_idea_id,target_name,playlist_name,platform,link,project_type,opportunity_url,contact_name,organization,contact_email,email_subject,pitch,status,sent_at,follow_up_at,notes,created_at,updated_at,legacy_playlist_item_id,legacy_sync_opportunity_id").eq("record_type", "opportunity").order("updated_at", { ascending: false }).limit(10000),
    db.from("playlist_contacts").select("playlist_id,contact_id,is_primary").limit(10000),
    db.from("chx_pitch_catalog").select("import_song_key,title,song_uuid").limit(5000),
    db.from("chx_pitch_matches").select("import_match_key,import_song_key,import_lead_key,thematic_score,match_label,why,rights_note,suggested_next_step,source_url,match_review_status").limit(10000),
    db.from("chx_pitch_opportunities").select("import_lead_key,organization,category,lead_type,submission_route,submission_url,source_url,researched_submission_status,cost_note,priority,risk_note,description,deadline,focus_tags,verification_status").limit(10000),
  ]);
  const issue = [contacts.error, playlists.error, songs.error, ideas.error, opportunities.error, links.error].find(Boolean);
  if (issue) return fail(`Outreach data could not be loaded: ${issue.message}`, 503);
  const records = opportunities.data || [];
  const [communications, engagement] = await Promise.all([
    records.length ? db.from("outreach_communications").select("id,outreach_record_id,channel,occurred_at,summary,recipient_email,subject,message").in("outreach_record_id", records.map(row => row.id)).order("occurred_at", { ascending: false }).limit(10000) : Promise.resolve({ data: [] as Row[] }),
    records.length ? db.from("playlist_outreach_activity").select("id,outreach_record_id,event_type,details,happened_at").in("outreach_record_id", records.map(row => row.id)).order("happened_at", { ascending: false }).limit(20000) : Promise.resolve({ data: [] as Row[] }),
  ]);
  const catalogByKey = new Map((pitchCatalog.data || []).map(row => [row.import_song_key, row]));
  const targetByKey = new Map((pitchTargets.data || []).map(row => [row.import_lead_key, row]));
  const researchMatches = (pitchMatches.data || []).flatMap(match => {
    const catalog = catalogByKey.get(match.import_song_key);
    const target = targetByKey.get(match.import_lead_key);
    return catalog && target ? [{ ...match, ...target, song_id: catalog.song_uuid, song_title: catalog.title }] : [];
  }).filter(row => /playlist/i.test(row.category || ""));
  return NextResponse.json({ contacts: contacts.data || [], playlists: playlists.data || [], songs: songs.data || [], ideas: ideas.data || [], opportunities: records, playlistContacts: links.data || [], communications: communications.data || [], engagement: engagement.data || [], researchMatches });
}

export async function POST(request: Request) {
  const denied = await gate(); if (denied) return denied;
  let body: Row; try { body = await request.json(); } catch { return fail("Invalid outreach update."); }
  const db = getSupabaseAdmin();
  if (body.action === "save-playlist") {
    const name = text(body.playlist_name, 240);
    if (!name) return fail("Enter a playlist name.");
    const id = uuid(body.id) ? body.id : null;
    const update: Row = {
      playlist_name: name, platform: text(body.platform, 80) || "Other",
      playlist_url: text(body.playlist_url, 1000) || null,
      playlist_artwork_url: text(body.playlist_artwork_url, 1000) || null,
      follower_count: body.follower_count === "" || body.follower_count == null ? null : Number(body.follower_count),
      genres: Array.isArray(body.genres) ? body.genres.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      moods: Array.isArray(body.moods) ? body.moods.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      playlist_categories: Array.isArray(body.playlist_categories) ? body.playlist_categories.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      submission_method: text(body.submission_method, 120) || null,
      submission_instructions: text(body.submission_instructions, 4000) || null,
      notes: text(body.notes, 4000) || null, updated_at: new Date().toISOString(),
    };
    if (update.follower_count !== null && (!Number.isFinite(update.follower_count) || Number(update.follower_count) < 0)) return fail("Follower count must be a non-negative number.");
    const result = id ? await db.from("playlists").update(update).eq("id", id).select("id").single() : await db.from("playlists").insert(update).select("id").single();
    if (result.error) return fail("Playlist could not be saved. Check for an existing playlist URL or Spotify ID.", 500);
    return NextResponse.json({ id: result.data.id }, { status: id ? 200 : 201 });
  }
  if (body.action === "link-playlist-contact") {
    if (!uuid(body.playlistId) || !uuid(body.contactId)) return fail("Choose a playlist and contact.");
    if (body.primary === true) await db.from("playlist_contacts").update({ is_primary: false }).eq("playlist_id", body.playlistId);
    const result = await db.from("playlist_contacts").upsert({ playlist_id: body.playlistId, contact_id: body.contactId, is_primary: body.primary === true }, { onConflict: "playlist_id,contact_id" });
    if (result.error) return fail("Unable to link this contact to the playlist.", 500);
    return NextResponse.json({ ok: true });
  }
  if (body.action === "unlink-playlist-contact") {
    if (!uuid(body.playlistId) || !uuid(body.contactId)) return fail("Choose a playlist and contact.");
    const result = await db.from("playlist_contacts").delete().eq("playlist_id", body.playlistId).eq("contact_id", body.contactId);
    if (result.error) return fail("Unable to unlink this contact.", 500);
    return NextResponse.json({ ok: true });
  }
  if (body.action === "create-opportunity") {
    const category = body.category === "Sync" ? "Sync" : "Playlists";
    const songId = body.songId, contactId = body.contactId || null, playlistId = body.playlistId || null, ideaId = body.syncIdeaId || null;
    if (!uuid(songId) || (contactId && !uuid(contactId))) return fail("Choose a valid song and contact.");
    if (category === "Playlists" && !uuid(playlistId)) return fail("Choose a playlist for this pitch.");
    if (category === "Sync" && ideaId && !uuid(ideaId)) return fail("Choose a valid creative sync idea.");
    const [song, contact, playlist, idea] = await Promise.all([
      db.from("songs").select("id,title").eq("id", songId).maybeSingle(),
      contactId ? db.from("marketing_contacts").select("id,first_name,last_name,email,venue,relationship").eq("id", contactId).maybeSingle() : Promise.resolve({ data: null }),
      playlistId ? db.from("playlists").select("id,playlist_name,platform,playlist_url,playlist_categories").eq("id", playlistId).maybeSingle() : Promise.resolve({ data: null }),
      ideaId ? db.from("sync_ideas").select("id,song_id,song_title,big_category,core_emotion,scenes_to_search").eq("id", ideaId).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    if (!song.data) return fail("Song not found.", 404);
    if (contactId && !contact.data) return fail("Contact not found.", 404);
    if (category === "Playlists" && !playlist.data) return fail("Playlist not found.", 404);
    const target = category === "Playlists" ? playlist.data!.playlist_name : text(body.targetName, 240);
    if (!target) return fail("Enter the licensing target or project name.");
    if (idea.data?.song_id && idea.data.song_id !== songId) return fail("The selected sync idea belongs to a different song.");
    let duplicate = db.from("outreach_records").select("id,status,sent_at").eq("category", category).eq("song_id", songId).eq("record_type", "opportunity");
    duplicate = category === "Playlists" ? duplicate.eq("playlist_id", playlistId) : duplicate.eq("contact_id", contactId || "00000000-0000-0000-0000-000000000000").eq("target_name", target);
    const existing = await duplicate.limit(1).maybeSingle();
    if (existing.data) return NextResponse.json({ existing: existing.data }, { status: 409 });
    const contactName = contact.data ? [contact.data.first_name, contact.data.last_name].filter(Boolean).join(" ") : "";
    const row: Row = {
      category, record_type: "opportunity", song_id: songId, song_title: song.data.title,
      contact_id: contactId, contact_name: contactName, contact_email: contact.data?.email || "",
      organization: contact.data?.venue || "", status: "Planned", follow_up_at: null,
      playlist_id: category === "Playlists" ? playlistId : null,
      playlist_name: category === "Playlists" ? playlist.data!.playlist_name : null,
      platform: category === "Playlists" ? playlist.data!.platform : null,
      link: category === "Playlists" ? playlist.data!.playlist_url : null,
      sync_idea_id: category === "Sync" ? ideaId : null,
      target_name: category === "Sync" ? target : null,
      project_type: category === "Sync" ? text(body.placementType, 100) || "Other" : null,
      opportunity_url: category === "Sync" ? text(body.targetUrl, 1000) : null,
      playlist_genre: category === "Playlists" ? (((playlist.data as any)?.playlist_categories || []) as string[]).join(", ") : null,
      pitch: "", email_subject: "", notes: "",
    };
    const created = await db.from("outreach_records").insert(row).select("id").single();
    if (created.error) {
      if (created.error.code === "23505") {
        let retry = db.from("outreach_records").select("id,status,sent_at").eq("category", category).eq("song_id", songId);
        retry = category === "Playlists" ? retry.eq("playlist_id", playlistId) : retry.eq("contact_id", contactId || "00000000-0000-0000-0000-000000000000").eq("target_name", target);
        const row = await retry.limit(1).maybeSingle();
        if (row.data) return NextResponse.json({ existing: row.data }, { status: 409 });
      }
      return fail("Unable to create this pitch.", 500);
    }
    return NextResponse.json({ id: created.data.id }, { status: 201 });
  }
  return fail("Unsupported outreach action.");
}

export async function PATCH(request: Request) {
  const denied = await gate(); if (denied) return denied;
  let body: Row; try { body = await request.json(); } catch { return fail("Invalid opportunity update."); }
  if (!uuid(body.id)) return fail("Choose a valid opportunity.");
  const allowed = ["song_id", "contact_id", "playlist_id", "sync_idea_id", "target_name", "project_type", "opportunity_url", "email_subject", "pitch", "status", "follow_up_at", "notes"];
  const update: Row = { updated_at: new Date().toISOString() };
  for (const field of allowed) if (field in body) update[field] = body[field] === "" ? null : body[field];
  if (update.status && !["Planned", "Sent", "In Discussion", "Accepted", "Completed", "Declined", "Closed", "Contacted", "In Conversation"].includes(update.status)) return fail("Choose a valid outreach status.");
  if (["Completed", "Declined", "Closed"].includes(String(update.status || ""))) update.follow_up_at = null;
  const result = await getSupabaseAdmin().from("outreach_records").update(update).eq("id", body.id).select("id").maybeSingle();
  if (result.error || !result.data) return fail("Unable to update this opportunity.", result.error ? 500 : 404);
  return NextResponse.json({ ok: true });
}
