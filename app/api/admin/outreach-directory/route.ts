import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Row = Record<string, any>;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const uuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
const text = (value: unknown, limit = 1000) => typeof value === "string" ? value.trim().slice(0, limit) : "";
const isPlaylistContact = (contact: Row) => [...(Array.isArray(contact.categories) ? contact.categories : []), contact.industry_category || ""].some(value => String(value).trim().toLowerCase() === "playlist");
async function gate() {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();
  return null;
}

export async function GET(request: Request) {
  const denied = await gate(); if (denied) return denied;
  const db = getSupabaseAdmin();
  const requestedPlaylistId = new URL(request.url).searchParams.get("playlistId");
  if (requestedPlaylistId && uuid(requestedPlaylistId)) {
    const [playlistResult, linksResult, songsResult, profilesResult, opportunitiesResult] = await Promise.all([
      db.from("playlists").select("*").eq("id", requestedPlaylistId).maybeSingle(),
      db.from("playlist_contacts").select("playlist_id,contact_id,is_primary,relationship_type,verification_source,last_verified_at").eq("playlist_id", requestedPlaylistId),
      db.from("songs").select("id,title,slug,is_released,release_date,meaning,genre,sub_genre,sub_genre_2,bpm").order("title").limit(2000),
      db.from("song_targeting_profiles").select("song_id,recording_key,subgenres,similar_artists,moods,vocal_characteristics,target_playlist_categories,playlist_search_keywords,profile,song_details").limit(5000),
      db.from("outreach_records").select("id,category,record_type,song_id,song_title,contact_id,playlist_id,sync_idea_id,target_name,playlist_name,platform,link,project_type,placement_type,opportunity_url,contact_name,organization,contact_email,email_subject,pitch,match_reason,contact_method,status,sent_at,sent_recipient_email,sent_email_subject,sent_email_body,sent_provider_message_id,last_contacted_at,follow_up_at,notes,created_at,updated_at,legacy_playlist_item_id,legacy_sync_opportunity_id").eq("record_type", "opportunity").eq("playlist_id", requestedPlaylistId).limit(1000),
    ]);
    if (playlistResult.error) return fail(`Playlist could not be refreshed: ${playlistResult.error.message}`, 503);
    if (!playlistResult.data) return fail("Playlist not found.", 404);
    if (linksResult.error || songsResult.error || opportunitiesResult.error) return fail("Playlist research data could not be refreshed.", 503);
    const contactIds = [...new Set((linksResult.data || []).map(row => row.contact_id).filter(Boolean))];
    const contactsSelect = "id,first_name,last_name,display_name,email,phone,venue,role_title,contact_type,categories,industry_category,outreach_eligible,connection_status,website_url,social_profiles,additional_emails,curator_profile_url";
    const emailCandidates = [...new Set([playlistResult.data.submission_email, ...(playlistResult.data.curator_contact_emails || [])].filter((value: unknown): value is string => typeof value === "string").map((value: string) => value.trim().toLowerCase()).filter(Boolean))];
    const [linkedContacts, emailContacts] = await Promise.all([
      contactIds.length ? db.from("marketing_contacts").select(contactsSelect).in("id", contactIds) : Promise.resolve({ data: [] as Row[], error: null }),
      Promise.all(emailCandidates.map(email => db.from("marketing_contacts").select(contactsSelect).ilike("email", email).limit(1))),
    ]);
    if (linkedContacts.error || emailContacts.some(result => result.error)) return fail("Playlist curator contacts could not be refreshed.", 503);
    const contacts = [...new Map([...(linkedContacts.data || []), ...emailContacts.flatMap(result => result.data || [])].map(contact => [contact.id, contact])).values()];
    let profiles: Row[] = profilesResult.data || [];
    if (profilesResult.error && /song_details/i.test(profilesResult.error.message)) {
      const fallback = await db.from("song_targeting_profiles").select("song_id,recording_key,subgenres,similar_artists,moods,vocal_characteristics,target_playlist_categories,playlist_search_keywords,profile").limit(5000);
      profiles = fallback.data || [];
    }
    const compositions = await db.from("song_composition_details").select("song_id,details").limit(5000);
    const compositionBySong = new Map((compositions.data || []).map(row => [row.song_id, row.details || {}]));
    const refreshedPlaylist = { ...playlistResult.data, playlist_description: playlistResult.data.playlist_description || playlistResult.data.description || (playlistResult.data.playlistsupply_raw && typeof playlistResult.data.playlistsupply_raw === "object" ? playlistResult.data.playlistsupply_raw.description : null) || null };
    return NextResponse.json({ playlist: refreshedPlaylist, contacts, playlistContacts: linksResult.data || [], songs: songsResult.data || [], opportunities: opportunitiesResult.data || [], targetingProfiles: profiles.map(row => ({ ...row, composition_details: compositionBySong.get(row.song_id) || {} })) }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  }
  const [contacts, playlists, songs, ideas, opportunitiesResult, links, pitchCatalog, pitchMatches, pitchTargets, researchSources, companies] = await Promise.all([
    db.from("marketing_contacts").select("id,first_name,last_name,display_name,email,phone,venue,role_title,contact_type,industry_category,categories,relationship,note,website_url,social_profiles,source_url,verified_at,outreach_eligible,connection_status,last_contacted_at,company_id,additional_emails,submission_url,curator_profile_url,curator_public_links,curator_social_handles,curator_data_source,curator_data_retrieved_at").order("first_name").limit(5000),
    db.from("playlists").select("*").order("playlist_name").limit(5000),
    db.from("songs").select("id,title,slug,is_released,release_date,meaning,genre,sub_genre,sub_genre_2,bpm").order("title").limit(2000),
    db.from("sync_ideas").select("id,song_id,song_title,big_category,core_emotion,movies,tv_cartoons,anime,playlists,text_hooks,scenes_to_search,notes,is_favorite").order("song_title").limit(3000),
    db.from("outreach_records").select("id,category,song_id,song_title,contact_id,playlist_id,sync_idea_id,target_name,playlist_name,platform,link,project_type,placement_type,opportunity_url,contact_name,organization,contact_email,email_subject,pitch,match_reason,contact_method,status,sent_at,sent_recipient_email,sent_email_subject,sent_email_body,sent_provider_message_id,last_contacted_at,follow_up_at,notes,created_at,updated_at,legacy_playlist_item_id,legacy_sync_opportunity_id").eq("record_type", "opportunity").order("updated_at", { ascending: false }).limit(10000),
    db.from("playlist_contacts").select("playlist_id,contact_id,is_primary,relationship_type,verification_source,last_verified_at").limit(10000),
    db.from("chx_pitch_catalog").select("import_song_key,title,song_uuid").limit(5000),
    db.from("chx_pitch_matches").select("import_match_key,import_song_key,import_lead_key,thematic_score,match_label,why,rights_note,suggested_next_step,source_url,match_review_status").limit(10000),
    db.from("chx_pitch_opportunities").select("import_lead_key,organization,category,lead_type,submission_route,submission_url,source_url,researched_submission_status,cost_note,priority,risk_note,description,deadline,focus_tags,verification_status").limit(10000),
    db.from("industry_research_sources").select("id,playlist_id,contact_id,company_id,source_url,source_title,evidence,verification_status,confidence,checked_at").order("checked_at", { ascending: false }).limit(20000),
    db.from("industry_companies").select("id,name,website_url,industry,verification_status,verified_at").limit(5000),
  ]);
  const [targetingProfilesResult, compositionProfilesResult] = await Promise.all([
    db.from("song_targeting_profiles").select("song_id,recording_key,subgenres,similar_artists,moods,vocal_characteristics,target_playlist_categories,playlist_search_keywords,profile,song_details").limit(5000),
    db.from("song_composition_details").select("song_id,details").limit(5000),
  ]);
  const legacyCuratorsResult = await db.from("playlist_curators").select("*").limit(5000);
  let targetingProfiles: { data: Row[] | null; error: { message: string; code?: string } | null } = targetingProfilesResult;
  let compositionProfiles: { data: Row[] | null; error: { message: string; code?: string } | null } = compositionProfilesResult;
  // The metadata migration is additive. Keep existing outreach usable on a
  // deployment that has the app update before the database migration.
  if (targetingProfiles.error && /song_details/i.test(targetingProfiles.error.message)) {
    targetingProfiles = await db.from("song_targeting_profiles").select("song_id,recording_key,subgenres,similar_artists,moods,vocal_characteristics,target_playlist_categories,playlist_search_keywords,profile").limit(5000);
  }
  if (compositionProfiles.error && /does not exist|could not find the table/i.test(compositionProfiles.error.message)) {
    compositionProfiles = { data: [], error: null };
  }
  // Some deployed databases may not have received the additive migration yet.
  // Keep the worklist usable while that migration rolls out; last_contacted_at
  // is optional for displaying existing opportunities.
  const opportunities = opportunitiesResult.error?.code === "42703" && /last_contacted_at/i.test(opportunitiesResult.error.message)
    ? await db.from("outreach_records").select("id,category,song_id,song_title,contact_id,playlist_id,sync_idea_id,target_name,playlist_name,platform,link,project_type,placement_type,opportunity_url,contact_name,organization,contact_email,email_subject,pitch,match_reason,contact_method,status,sent_at,sent_recipient_email,sent_email_subject,sent_email_body,sent_provider_message_id,follow_up_at,notes,created_at,updated_at,legacy_playlist_item_id,legacy_sync_opportunity_id").eq("record_type", "opportunity").order("updated_at", { ascending: false }).limit(10000)
    : opportunitiesResult;
  let sourceRows = researchSources.data || [];
  if (researchSources.error && /does not exist|could not find the table/i.test(researchSources.error.message)) sourceRows = [];
  let companyRows = companies.data || [];
  if (companies.error && /does not exist|could not find the table/i.test(companies.error.message)) companyRows = [];
  const issue = [contacts.error, playlists.error, songs.error, ideas.error, opportunities.error, links.error, targetingProfiles.error, compositionProfiles.error].find(Boolean);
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
  const compositionBySong = new Map((compositionProfiles.data || []).map(row => [row.song_id, row.details || {}]));
  const companyById = new Map(companyRows.map(row => [row.id, row]));
  const legacyCuratorById = new Map((legacyCuratorsResult.data || []).map(row => [row.id, row]));
  const playlistRows = (playlists.data || []).map(row => ({
    ...row,
    playlist_description: row.playlist_description || row.description || (row.playlistsupply_raw && typeof row.playlistsupply_raw === "object" ? row.playlistsupply_raw.description : null) || null,
    playlist_curator: legacyCuratorById.get(row.curator_id) || null,
    organization: companyById.get(row.organization_id) || null,
  }));
  return NextResponse.json({ contacts: (contacts.data || []).map(row => ({ ...row, company: companyById.get(row.company_id) || null })), playlists: playlistRows, songs: songs.data || [], ideas: ideas.data || [], opportunities: records, playlistContacts: links.data || [], communications: communications.data || [], engagement: engagement.data || [], researchSources: sourceRows, companies: companyRows, researchMatches, targetingProfiles: (targetingProfiles.data || []).map(row => ({ ...row, composition_details: compositionBySong.get(row.song_id) || {} })) }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}

export async function POST(request: Request) {
  const denied = await gate(); if (denied) return denied;
  let body: Row; try { body = await request.json(); } catch { return fail("Invalid outreach update."); }
  const db = getSupabaseAdmin();
  if (body.action === "record-external-submission") {
    if (!uuid(body.id)) return fail("Choose a valid outreach target.");
    const { data: record, error } = await db.from("outreach_records").select("id,category,record_type,song_id,playlist_id,contact_id,contact_method,opportunity_url,status,sent_at").eq("id", body.id).maybeSingle();
    if (error || !record) return fail("Outreach target not found.", 404);
    const channel = String(record.contact_method || "").toLowerCase();
    const validExternal = ["form", "submission form", "platform", "third-party platform", "social", "social media", "message"].includes(channel);
    if (record.category !== "Playlists" || record.record_type !== "opportunity" || !record.playlist_id || !validExternal || !record.opportunity_url) return fail("This target does not have a verified external submission destination.", 409);
    if (record.sent_at || !["Draft", "Suggested"].includes(record.status)) return fail("This target is already recorded as submitted or is no longer a draft.", 409);
    const now = new Date();
    const date = now.toISOString().slice(0, 10);
    const saved = await db.from("outreach_records").update({ status: "Submitted", sent_at: date, last_contacted_at: now.toISOString(), updated_at: now.toISOString() }).eq("id", record.id).is("sent_at", null).select("id").maybeSingle();
    if (saved.error || !saved.data) return fail(saved.error ? `Submission status could not be saved: ${saved.error.message}` : "Submission status changed. Refresh the worklist.", 409);
    await db.from("playlist_outreach_activity").insert({ opportunity_id: null, outreach_record_id: record.id, event_type: "external_submission_confirmed", details: { submission_url: record.opportunity_url } });
    return NextResponse.json({ ok: true, status: "Submitted", sentAt: date });
  }
  if (body.action === "save-playlist") {
    const name = text(body.playlist_name, 240);
    if (!name) return fail("Enter a playlist name.");
    let id = uuid(body.id) ? body.id : null;
    if (!id && text(body.platform_playlist_id, 300)) {
      const existing = await db.from("playlists").select("id").ilike("platform", text(body.platform, 80)).eq("platform_playlist_id", text(body.platform_playlist_id, 300)).maybeSingle();
      if (existing.error && existing.error.code !== "PGRST116") return fail(`Playlist identity lookup failed: ${existing.error.message}`, 500);
      id = existing.data?.id || null;
    }
    if (!id && text(body.import_source_key, 500)) {
      const existing = await db.from("playlists").select("id").eq("import_source_key", text(body.import_source_key, 500)).maybeSingle();
      if (!existing.error) id = existing.data?.id || null;
    }
    if (!id && text(body.playlist_url, 1000)) {
      const candidates = await db.from("playlists").select("id,playlist_url").not("playlist_url", "is", null).limit(10000);
      if (candidates.error) return fail(`Playlist URL lookup failed: ${candidates.error.message}`, 500);
      const normalizeUrl = (value: string) => value.trim().toLowerCase().replace(/[?#].*$/, "").replace(/\/+$/, "");
      id = (candidates.data || []).find(row => normalizeUrl(row.playlist_url || "") === normalizeUrl(text(body.playlist_url, 1000)))?.id || null;
    }
    const update: Row = {
      playlist_name: name, platform: text(body.platform, 80) || "Other",
      platform_playlist_id: text(body.platform_playlist_id, 300) || null,
      import_source_key: text(body.import_source_key, 500) || null,
      playlist_url: text(body.playlist_url, 1000) || null,
      playlist_artwork_url: text(body.playlist_artwork_url, 1000) || null,
      playlist_description: text(body.playlist_description, 3000) || null,
      follower_count: body.follower_count === "" || body.follower_count == null ? null : Number(body.follower_count),
      genres: Array.isArray(body.genres) ? body.genres.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      secondary_genres: Array.isArray(body.secondary_genres) ? body.secondary_genres.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      subgenres: Array.isArray(body.subgenres) ? body.subgenres.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      moods: Array.isArray(body.moods) ? body.moods.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      similar_artists: Array.isArray(body.similar_artists) ? body.similar_artists.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      reference_tracks: Array.isArray(body.reference_tracks) ? body.reference_tracks.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      lyrical_themes: Array.isArray(body.lyrical_themes) ? body.lyrical_themes.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      aesthetic_characteristics: Array.isArray(body.aesthetic_characteristics) ? body.aesthetic_characteristics.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      vocal_preferences: Array.isArray(body.vocal_preferences) ? body.vocal_preferences.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      language_preferences: Array.isArray(body.language_preferences) ? body.language_preferences.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      energy_preferences: Array.isArray(body.energy_preferences) ? body.energy_preferences.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      production_styles: Array.isArray(body.production_styles) ? body.production_styles.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      listening_contexts: Array.isArray(body.listening_contexts) ? body.listening_contexts.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      song_types: Array.isArray(body.song_types) ? body.song_types.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      release_statuses: Array.isArray(body.release_statuses) ? body.release_statuses.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      release_date_from: body.release_date_from || null,
      release_date_to: body.release_date_to || null,
      explicit_lyrics_preferences: Array.isArray(body.explicit_lyrics_preferences) ? body.explicit_lyrics_preferences.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      musical_keys: Array.isArray(body.musical_keys) ? body.musical_keys.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      bpm_min: body.bpm_min === "" || body.bpm_min == null ? null : Number(body.bpm_min),
      bpm_max: body.bpm_max === "" || body.bpm_max == null ? null : Number(body.bpm_max),
      playlist_categories: Array.isArray(body.playlist_categories) ? body.playlist_categories.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      playlist_type: ["editorial", "independent", "algorithmic", "brand_owned", "artist_curated", "network_submission", "other", "unknown"].includes(body.playlist_type) ? body.playlist_type : "unknown",
      track_count: body.track_count === "" || body.track_count == null ? null : Number(body.track_count),
      last_activity_at: body.last_activity_at || null,
      update_frequency: text(body.update_frequency, 120) || null,
      energy_characteristics: Array.isArray(body.energy_characteristics) ? body.energy_characteristics.filter((value: unknown) => typeof value === "string").map((value: string) => value.trim()).filter(Boolean) : [],
      submission_platform: text(body.submission_platform, 240) || null,
      submission_cost: body.submission_cost === "" || body.submission_cost == null ? null : Number(body.submission_cost),
      submission_currency: text(body.submission_currency, 8) || null,
      submission_scope: ["playlist", "curator", "network", "unknown"].includes(body.submission_scope) ? body.submission_scope : "unknown",
      confirmed_requirements: body.confirmed_requirements && typeof body.confirmed_requirements === "object" && !Array.isArray(body.confirmed_requirements) ? body.confirmed_requirements : {},
      research_status: ["verified", "partially_verified", "needs_research", "unverified", "outdated"].includes(body.research_status) ? body.research_status : "unverified",
      research_confidence: body.research_confidence === "" || body.research_confidence == null ? null : Number(body.research_confidence),
      date_researched: body.date_researched || null,
      missing_information: Array.isArray(body.missing_information) ? body.missing_information.filter((value: unknown) => typeof value === "string") : [],
      submission_method: text(body.submission_method, 120) || null,
      submission_url: text(body.submission_url, 1000) || null,
      submission_email: text(body.submission_email, 320) || null,
      submission_guidelines: text(body.submission_guidelines, 3000) || null,
      accepts_unsolicited: ["yes", "no", "unknown"].includes(body.accepts_unsolicited) ? body.accepts_unsolicited : "unknown",
      availability_status: ["active", "paused", "closed", "unknown"].includes(body.availability_status) ? body.availability_status : "unknown",
      source_url: text(body.source_url, 1000) || null,
      last_verified_at: body.last_verified_at || null,
      notes: text(body.notes, 4000) || null, updated_at: new Date().toISOString(),
    };
    // PlaylistSupply enrichment is optional and must survive edits made in older forms.
    // Only include these columns when the client explicitly submitted them.
    const importedTextFields = ["playlist_last_modified", "playlist_activity", "curator_display_name", "curator_profile_url", "audience_band", "playlist_data_source", "playlist_data_retrieved_at", "playlist_quality", "bot_risk"];
    for (const key of importedTextFields) if (Object.prototype.hasOwnProperty.call(body, key)) update[key] = text(body[key], key.endsWith("_url") ? 1000 : 500) || null;
    for (const key of ["playlist_search_keywords", "curator_contact_emails", "curator_contact_links", "curator_social_profiles", "featured_artists", "description_mentioned_artists"]) {
      if (Object.prototype.hasOwnProperty.call(body, key)) update[key] = Array.isArray(body[key]) ? body[key] : [];
    }
    if (Object.prototype.hasOwnProperty.call(body, "playlistsupply_raw")) update.playlistsupply_raw = body.playlistsupply_raw;
    if (Object.prototype.hasOwnProperty.call(body, "description_cover_artists")) update.description_cover_artists = Array.isArray(body.description_cover_artists) ? body.description_cover_artists : [];
    if (Object.prototype.hasOwnProperty.call(body, "playlist_track_research")) update.playlist_track_research = body.playlist_track_research && typeof body.playlist_track_research === "object" && !Array.isArray(body.playlist_track_research) ? body.playlist_track_research : {};
    for (const key of ["playlist_artist_reference_type", "playlist_enrichment_source", "playlist_enrichment_date"]) {
      if (Object.prototype.hasOwnProperty.call(body, key)) update[key] = key.endsWith("_date") ? body[key] || null : text(body[key], 500) || null;
    }
    if (Object.prototype.hasOwnProperty.call(body, "playlist_enrichment_metadata")) update.playlist_enrichment_metadata = body.playlist_enrichment_metadata && typeof body.playlist_enrichment_metadata === "object" && !Array.isArray(body.playlist_enrichment_metadata) ? body.playlist_enrichment_metadata : {};
    if (update.follower_count !== null && (!Number.isFinite(update.follower_count) || Number(update.follower_count) < 0)) return fail("Follower count must be a non-negative number.");
    if (update.track_count !== null && (!Number.isInteger(update.track_count) || update.track_count < 0)) return fail("Track count must be a non-negative integer.");
    if (update.submission_cost !== null && (!Number.isFinite(update.submission_cost) || update.submission_cost < 0)) return fail("Submission cost must be zero or greater.");
    for (const date of [update.release_date_from, update.release_date_to]) if (date !== null && (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)))) return fail("Playlist release date preferences must be valid dates.");
    if (update.release_date_from && update.release_date_to && update.release_date_from > update.release_date_to) return fail("Playlist release date range is invalid.");
    if ([update.bpm_min, update.bpm_max].some(value => value !== null && (!Number.isInteger(value) || value < 1 || value > 400)) || (update.bpm_min !== null && update.bpm_max !== null && update.bpm_min > update.bpm_max)) return fail("Playlist BPM range must be a valid range between 1 and 400.");
    if (id) {
      const previous = await db.from("playlists").select("*").eq("id", id).maybeSingle();
      if (previous.error) return fail(`Playlist could not be checked before saving: ${previous.error.message}`, 500);
      if (previous.data) {
        const edited = Array.isArray(body._editedFields) ? new Set(body._editedFields.filter((value: unknown): value is string => typeof value === "string")) : null;
        if (edited) for (const key of Object.keys(update)) if (key !== "updated_at" && !edited.has(key)) update[key] = previous.data[key];
        // Older UI forms may not carry all PlaylistSupply enrichment. Keep
        // non-empty imported values when a form submits an empty placeholder.
        const importedFields = ["playlist_artwork_url", "playlist_last_modified", "playlist_activity", "curator_display_name", "curator_profile_url", "audience_band", "playlist_data_source", "playlist_data_retrieved_at", "playlist_quality", "bot_risk", "playlist_search_keywords", "curator_contact_emails", "curator_contact_links", "curator_social_profiles", "featured_artists", "description_mentioned_artists", "playlistsupply_raw"];
        for (const key of importedFields) {
          const oldValue = previous.data[key];
          const newValue = update[key];
          const empty = newValue == null || newValue === "" || (Array.isArray(newValue) && newValue.length === 0);
          const oldHasValue = oldValue != null && oldValue !== "" && (!Array.isArray(oldValue) || oldValue.length > 0);
          if (!edited?.has(key) && empty && oldHasValue) update[key] = oldValue;
        }
      }
    }
    const result = id ? await db.from("playlists").update(update).eq("id", id).select("id").single() : await db.from("playlists").insert(update).select("id").single();
    if (result.error) return fail(`Playlist could not be saved: ${result.error.message}`, 500);
    return NextResponse.json({ id: result.data.id }, { status: id ? 200 : 201 });
  }
  if (body.action === "link-playlist-contact") {
    if (!uuid(body.playlistId) || !uuid(body.contactId)) return fail("Choose a playlist and contact.");
    const verificationSource = text(body.verificationSource, 1000);
    if (!verificationSource) return fail("Add a source or confirm manual verification before linking this contact.");
    if (body.primary === true) await db.from("playlist_contacts").update({ is_primary: false }).eq("playlist_id", body.playlistId);
    const result = await db.from("playlist_contacts").upsert({ playlist_id: body.playlistId, contact_id: body.contactId, is_primary: body.primary === true, relationship_type: text(body.relationshipType, 120) || null, verification_source: verificationSource, last_verified_at: body.lastVerifiedAt || new Date().toISOString() }, { onConflict: "playlist_id,contact_id" });
    if (result.error) return fail("Unable to link this contact to the playlist.", 500);
    const contact = await db.from("marketing_contacts").select("categories,industry_category").eq("id", body.contactId).maybeSingle();
    if (contact.data && ![...(contact.data.categories || []), contact.data.industry_category || ""].some((item: string) => item.trim().toLowerCase() === "playlist")) {
      await db.from("marketing_contacts").update({ categories: [...(contact.data.categories || []), "Playlist"], updated_at: new Date().toISOString() }).eq("id", body.contactId);
    }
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
    if (!uuid(songId) || (contactId && !uuid(contactId))) return fail("Choose a song and a valid contact.");
    if (playlistId && !uuid(playlistId)) return fail("Choose a valid playlist.");
    if (category === "Sync" && ideaId && !uuid(ideaId)) return fail("Choose a valid creative sync idea.");
    const [song, contact, playlist, idea] = await Promise.all([
      db.from("songs").select("id,title").eq("id", songId).maybeSingle(),
      contactId ? db.from("marketing_contacts").select("id,first_name,last_name,email,venue,relationship,role_title,industry_category,categories,connection_status,outreach_eligible").eq("id", contactId).maybeSingle() : Promise.resolve({ data: null }),
      playlistId ? db.from("playlists").select("id,playlist_name,platform,playlist_url,playlist_categories,submission_method,submission_url,submission_email,curator_contact_emails,submission_platform,submission_scope,organization_id,accepts_unsolicited,availability_status").eq("id", playlistId).maybeSingle() : Promise.resolve({ data: null }),
      ideaId ? db.from("sync_ideas").select("id,song_id,song_title,big_category,core_emotion,scenes_to_search").eq("id", ideaId).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    if (!song.data) return fail("Song not found.", 404);
    if (contactId && !contact.data) return fail("Contact not found.", 404);
    if (category === "Playlists" && contact.data && !isPlaylistContact(contact.data)) return fail("Choose a contact tagged Playlist.");
    if (category === "Playlists" && contact.data && (contact.data.connection_status === "do_not_contact" || contact.data.outreach_eligible === false)) return fail("This contact is marked ineligible for outreach.", 409);
    if (playlistId && !playlist.data) return fail("Playlist not found.", 404);
    if (category === "Playlists" && playlist.data && !contactId) {
      const emails = [...new Set([playlist.data.submission_email, ...(playlist.data.curator_contact_emails || [])].filter((value: unknown): value is string => typeof value === "string").map((value: string) => value.trim().toLowerCase()).filter(Boolean))];
      const emailContacts = await Promise.all(emails.map(email => db.from("marketing_contacts").select("email,connection_status,outreach_eligible").ilike("email", email).limit(1)));
      if (emailContacts.some(result => (result.data || []).some(contact => contact.connection_status === "do_not_contact" || contact.outreach_eligible === false))) return fail("This submission email matches a contact marked ineligible for outreach.", 409);
    }
    if (category === "Playlists" && !playlistId && !contactId) return fail("Choose a playlist or curator for this target.");
    if (category === "Playlists" && playlistId && contactId) {
      const linked = await db.from("playlist_contacts").select("playlist_id").eq("playlist_id", playlistId).eq("contact_id", contactId).maybeSingle();
      if (!linked.data) return fail("Link this playlist to the selected contact in Contacts before adding it.");
    }
    const target = category === "Playlists" ? text(body.targetName, 240) : text(body.targetName, 240);
    if (idea.data?.song_id && idea.data.song_id !== songId) return fail("The selected sync idea belongs to a different song.");
    if (category === "Sync" && !target) return fail("Enter the licensing target or project name.");
    const method = text(body.submissionMethod, 120) || text(playlist.data?.submission_method, 120);
    const channel = method || (contactId ? "email" : "");
    if (category === "Playlists" && !contactId && !playlist.data?.submission_email && !playlist.data?.submission_url) return fail("This playlist needs a verified submission email or URL.");
    if (category === "Playlists" && channel.toLowerCase().includes("email") && !contact.data?.email && !playlist.data?.submission_email) return fail("Add a verified contact email or playlist submission email.");
    if (category === "Playlists" && /form|platform|social/i.test(channel) && !playlist.data?.submission_url && !contactId) return fail("A form or platform target needs a verified submission URL.");
    if (category === "Playlists" && playlist.data?.accepts_unsolicited === "no") return fail("This playlist is marked as not accepting unsolicited submissions.", 409);
    if (category === "Playlists" && ["paused", "closed"].includes(playlist.data?.availability_status)) return fail("This playlist is not marked as active for submissions.", 409);
    let duplicate = db.from("outreach_records").select("id,status,sent_at").eq("category", category).eq("song_id", songId).eq("record_type", "opportunity");
    duplicate = category === "Playlists" ? (playlistId ? duplicate.eq("playlist_id", playlistId) : duplicate.eq("contact_id", contactId).is("playlist_id", null)) : (contactId ? duplicate.eq("contact_id", contactId).eq("target_name", target) : duplicate.is("contact_id", null).eq("target_name", target));
    const existing = await duplicate.limit(1).maybeSingle();
    if (existing.data) return NextResponse.json({ existing: existing.data }, { status: 409 });
    const contactName = contact.data ? [contact.data.first_name, contact.data.last_name].filter(Boolean).join(" ") : "";
    const row: Row = {
      category, record_type: "opportunity", song_id: songId, song_title: song.data.title,
      contact_id: contactId, contact_name: contactName || (playlist.data?.submission_email ? playlist.data.playlist_name : ""), contact_email: contact.data?.email || playlist.data?.submission_email || "",
      organization: contact.data?.venue || "", status: "Draft", follow_up_at: null,
      contact_method: category === "Playlists" ? channel : null,
      match_reason: category === "Playlists" ? text(body.matchReason, 2000) || null : null,
      playlist_id: category === "Playlists" ? playlistId : null,
      playlist_name: category === "Playlists" && playlist.data ? playlist.data.playlist_name : null,
      platform: category === "Playlists" && playlist.data ? playlist.data.platform : null,
      link: category === "Playlists" && playlist.data ? playlist.data.playlist_url : null,
      opportunity_url: category === "Playlists" && playlist.data ? playlist.data.submission_url || null : category === "Sync" ? text(body.targetUrl, 1000) : null,
      sync_idea_id: category === "Sync" ? ideaId : null,
      target_name: category === "Sync" ? target : null,
      project_type: category === "Sync" ? text(body.placementType, 100) || "Other" : null,
      playlist_genre: category === "Playlists" ? ([...(((playlist.data as any)?.playlist_categories || []) as string[]), ...(((playlist.data as any)?.genres || []) as string[])].join(", ")) : null,
      pitch: "", email_subject: "", notes: "",
    };
    const created = await db.from("outreach_records").insert(row).select("id").single();
    if (created.error) {
      if (created.error.code === "23505") {
        let retry = db.from("outreach_records").select("id,status,sent_at").eq("category", category).eq("song_id", songId);
        retry = category === "Playlists" ? (playlistId ? retry.eq("playlist_id", playlistId) : retry.eq("contact_id", contactId).is("playlist_id", null)) : (contactId ? retry.eq("contact_id", contactId).eq("target_name", target) : retry.is("contact_id", null).eq("target_name", target));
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
  const allowed = ["song_id", "contact_id", "playlist_id", "sync_idea_id", "target_name", "project_type", "placement_type", "opportunity_url", "contact_method", "match_reason", "email_subject", "pitch", "status", "follow_up_at", "notes"];
  const update: Row = { updated_at: new Date().toISOString() };
  for (const field of allowed) if (field in body) update[field] = body[field] === "" ? null : body[field];
  if (update.status && !["Suggested", "Sent", "Replied", "Accepted", "Placed", "Declined", "Planned", "Contacted", "In Discussion", "Completed", "Closed", "In Conversation"].includes(update.status)) return fail("Choose a valid outreach status.");
  if (["Placed", "Declined", "Completed", "Closed"].includes(String(update.status || ""))) update.follow_up_at = null;
  const db = getSupabaseAdmin();
  const current = await db.from("outreach_records").select("status,contact_id,playlist_id,category,song_id").eq("id", body.id).maybeSingle();
  if (current.error || !current.data) return fail("Outreach target not found.", 404);
  if (update.contact_id && String(update.contact_id) !== current.data.contact_id) {
    const { data: contact } = await db.from("marketing_contacts").select("id,first_name,last_name,email,venue,industry_category,categories").eq("id", String(update.contact_id)).maybeSingle();
    if (!contact) return fail("Contact not found.", 404);
    if (current.data.category === "Playlists" && !isPlaylistContact(contact)) return fail("Choose a contact tagged Playlist.");
    update.contact_name = [contact.first_name, contact.last_name].filter(Boolean).join(" ");
    update.contact_email = contact.email || "";
    update.organization = contact.venue || "";
  }
  if ("playlist_id" in update && update.playlist_id) {
    const chosenContactId = update.contact_id === undefined ? current.data.contact_id : update.contact_id;
    if (chosenContactId) {
      const linked = await db.from("playlist_contacts").select("playlist_id").eq("playlist_id", update.playlist_id).eq("contact_id", chosenContactId).maybeSingle();
      if (!linked.data) return fail("Associate this playlist with the selected contact in Contacts first.");
    } else if (!["form", "submission form", "platform"].includes(String(update.contact_method || "").toLowerCase())) {
      return fail("A playlist without a contact needs a form or platform submission method.");
    }
    const { data: playlist } = await db.from("playlists").select("playlist_name,platform,playlist_url,playlist_categories,genres,submission_url").eq("id", update.playlist_id).maybeSingle();
    if (!playlist) return fail("Playlist not found.", 404);
    update.playlist_name = playlist.playlist_name; update.platform = playlist.platform; update.link = playlist.playlist_url;
    update.playlist_genre = [...(playlist.playlist_categories || []), ...(playlist.genres || [])].join(", ");
    update.opportunity_url = playlist.submission_url || null;
    update.target_name = null;
  } else if ("playlist_id" in update && !update.playlist_id) {
    update.playlist_name = null; update.platform = null; update.link = null; update.playlist_genre = null;
  }
  const result = await db.from("outreach_records").update(update).eq("id", body.id).select("id,status").maybeSingle();
  if (result.error || !result.data) return fail(result.error ? `Unable to update this opportunity: ${result.error.message}` : "Outreach target was not found while saving.", result.error ? 500 : 404);
  if (update.status && update.status !== current.data.status) await db.from("playlist_outreach_activity").insert({ opportunity_id: null, outreach_record_id: body.id, event_type: "status_changed", details: { from: current.data.status, to: update.status } });
  return NextResponse.json({ ok: true });
}
