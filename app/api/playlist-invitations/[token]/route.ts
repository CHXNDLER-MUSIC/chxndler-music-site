import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { songCoverPath } from "@/lib/songCover";
import { getCardImageUrl } from "@/lib/supabaseCardUrl";
import { toYouTubeEmbed } from "@/lib/youtube";
import { youtubeSkyFor } from "@/lib/sky-youtube";
import { resolveSongLinks } from "@/lib/chxndlerLinks";
import { releaseAudioSrc } from "@/components/brand-pitch/artistRelease";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const kindIsSync = (value: unknown) => /sync|film|tv|game|licens/i.test(String(value || ""));
type Context = { params: Promise<{ token: string }> };

async function findInvite(token: string) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const db = getSupabaseAdmin();
  const { data } = await db.from("playlist_invitations").select("id,opportunity_id,outreach_record_id,curator_id,song_id,recording_key,demo_version_id,personal_note,status,expires_at,playlist_curators(first_name,full_name,organization),outreach_records(contact_id,contact_name,playlist_name,target_name,organization,platform,category,opportunity_url,link,pitch,project_type,company_music_supervisor,sync_idea_id,playlist_id),songs(id,title,slug,meaning,is_released,release_date,spotify_url,apple_music_url,youtube_music_video_url,sky_video_url,lyrics,genre,sub_genre,bpm)").eq("token_hash", hash(token)).maybeSingle();
  if (!data || data.status !== "active" || data.expires_at && Date.parse(data.expires_at) <= Date.now()) return null;
  return data;
}

export async function GET(request: Request, { params }: Context) {
  const { token } = await params, invite = await findInvite(token);
  if (!invite || !invite.songs) return NextResponse.json({ error: "This private invitation is unavailable." }, { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow, noarchive" } });
  const db = getSupabaseAdmin(), song: any = invite.songs;
  const outreach: any = invite.outreach_records;
  const { data: liveContact } = outreach?.contact_id ? await db.from("marketing_contacts").select("first_name,last_name").eq("id", outreach.contact_id).maybeSingle() : { data: null };
  const playlistLookup = outreach?.playlist_id ? db.from("playlists").select("id,playlist_name,spotify_playlist_id,playlist_url,playlist_artwork_url,playlist_curators(full_name,first_name,organization)").eq("id", outreach.playlist_id).maybeSingle() : outreach?.playlist_name ? db.from("playlists").select("id,playlist_name,spotify_playlist_id,playlist_url,playlist_artwork_url,playlist_curators(full_name,first_name,organization)").ilike("playlist_name", outreach.playlist_name).limit(1).maybeSingle() : Promise.resolve({ data: null });
  const [items, card, demo, availableDemos, videoProject, catalogVideo, legacyPlaylist] = await Promise.all([
    invite.opportunity_id ? db.from("playlist_opportunity_items").select("match_reason,playlists(id,playlist_name,spotify_playlist_id,playlist_url,playlist_artwork_url,playlist_curators(full_name,first_name,organization))").eq("opportunity_id", invite.opportunity_id) : Promise.resolve({ data: [] }),
    db.from("cards").select("card_name").ilike("card_name", song.title).limit(1).maybeSingle(),
    invite.demo_version_id ? db.from("collab_demo_versions").select("storage_path,status").eq("id", invite.demo_version_id).eq("song_id", invite.song_id).maybeSingle() : Promise.resolve({ data: null }),
    kindIsSync(outreach?.category) ? db.from("collab_demo_versions").select("version,notes,original_filename").eq("song_id", invite.song_id).eq("status", "shared").order("version", { ascending: false }).limit(20) : Promise.resolve({ data: [] }),
    db.from("music_video_projects").select("workspace").eq("song_id", song.id).eq("project_type", "primary").limit(1).maybeSingle(),
    db.from("youtube_content").select("video_link").ilike("song_title", song.title).not("video_link", "is", null).limit(1).maybeSingle(),
    playlistLookup,
  ]);
  if (invite.demo_version_id && (!demo.data || demo.data.status !== "shared")) return NextResponse.json({ error: "This approved recording is no longer available." }, { status: 410, headers: { "Cache-Control": "no-store" } });
  let audioUrl: string | null = song.is_released ? releaseAudioSrc(song.slug) : null;
  if (demo.data?.storage_path) {
    const { data: signed } = await db.storage.from("collaboration-workspace").createSignedUrl(demo.data.storage_path, 60 * 20);
    audioUrl = signed?.signedUrl || null;
  }
  if (!audioUrl) return NextResponse.json({ error: "The approved recording is not available." }, { status: 410, headers: { "Cache-Control": "no-store" } });
  const curator: any = invite.playlist_curators;
  const relatedPlaylists = (items.data || []).map((item: any) => item.playlists).filter((item: any) => item?.id);
  if (!relatedPlaylists.length && legacyPlaylist.data) relatedPlaylists.push(legacyPlaylist.data);
  let linked = relatedPlaylists.map((playlist: any) => ({
    id: playlist.id,
    playlist_name: playlist.playlist_name,
    playlist_url: playlist.playlist_url || (playlist.spotify_playlist_id ? `https://open.spotify.com/playlist/${encodeURIComponent(playlist.spotify_playlist_id)}` : null),
    playlist_artwork_url: playlist.playlist_artwork_url || null,
    curator_name: playlist.playlist_curators?.full_name || playlist.playlist_curators?.first_name || playlist.playlist_curators?.organization || null,
  }));
  // A playlist invitation belongs to the target named on this outreach record.
  // Other playlists on a curator's opportunity are not interchangeable targets.
  if (/playlist|curator/i.test(String(outreach?.category || "")) && outreach?.playlist_name) {
    const target = linked.find((item: any) => item.playlist_name?.trim().toLowerCase() === String(outreach.playlist_name).trim().toLowerCase());
    if (target) linked = [target];
    else if (legacyPlaylist.data) {
      const legacyCurator: any = Array.isArray(legacyPlaylist.data.playlist_curators) ? legacyPlaylist.data.playlist_curators[0] : legacyPlaylist.data.playlist_curators;
      linked = [{ id: legacyPlaylist.data.id, playlist_name: legacyPlaylist.data.playlist_name, playlist_url: legacyPlaylist.data.playlist_url || (legacyPlaylist.data.spotify_playlist_id ? `https://open.spotify.com/playlist/${encodeURIComponent(legacyPlaylist.data.spotify_playlist_id)}` : null), playlist_artwork_url: legacyPlaylist.data.playlist_artwork_url || null, curator_name: legacyCurator?.full_name || legacyCurator?.first_name || legacyCurator?.organization || null }];
    }
    else linked = [];
  }
  const recipientPlaylistCurator = linked[0]?.curator_name || "";
  const contactLabel = liveContact ? [liveContact.first_name, liveContact.last_name].filter(Boolean).join(" ") : outreach?.contact_name || curator?.full_name || curator?.first_name || recipientPlaylistCurator || curator?.organization || outreach?.organization || outreach?.company_music_supervisor || outreach?.playlist_name || "";
  const headerName = curator?.first_name || String(contactLabel).trim().split(/\s+/)[0] || "";
  const recording: any = demo.data;
  const categoryText = String(outreach?.category || "").toLowerCase();
  const kind = /playlist|curator/.test(categoryText) ? "playlist" : /artist.?collab|collaborat/.test(categoryText) ? "collaboration" : /influenc|creator|social/.test(categoryText) ? "influencer" : /brand|sponsor|partner/.test(categoryText) ? "brand" : /press|media|publication/.test(categoryText) ? "press" : /radio|station|airplay/.test(categoryText) ? "radio" : /sync|film|tv|game|licens/.test(categoryText) ? "sync" : "opportunity";
  const opportunityUrl = [outreach?.link, outreach?.opportunity_url].find((value: unknown) => {
    if (typeof value !== "string") return false;
    try { return ["http:", "https:"].includes(new URL(value).protocol); } catch { return false; }
  }) || "";
  const { data: syncIdea } = outreach?.sync_idea_id ? await db.from("sync_ideas").select("reference_title,reference_type,big_category,core_emotion,text_hooks,scenes_to_search").eq("id", outreach.sync_idea_id).maybeSingle() : { data: null };
  const related = outreach ? { kind, platform: outreach.platform || null, opportunityName: outreach.target_name || outreach.playlist_name || outreach.organization || outreach.company_music_supervisor || outreach.contact_name || outreach.project_type || null, opportunityUrl, projectType: outreach.project_type || null, genre: song.genre || "", subGenre: song.sub_genre || "", bpm: song.bpm || null, creativeIdea: kind === "sync" ? syncIdea : null } : null;
  const links = { spotifyUrl: song.spotify_url || "", appleMusicUrl: song.apple_music_url || "" };
  const workspaceVideo = videoProject.data?.workspace?.release?.videoUrl;
  const videoUrl = song.youtube_music_video_url || (typeof workspaceVideo === "string" ? workspaceVideo : null) || catalogVideo.data?.video_link || "";
  const videoId = videoUrl ? toYouTubeEmbed(videoUrl) : null;
  return NextResponse.json({ invitation: { id: invite.id, opportunityId: invite.opportunity_id, recipientLabel: headerName, selectedPlaylists: linked, opportunity: related }, release: { databaseId: song.id, slug: song.slug, title: song.title, artist: "CHXNDLER", oneLiner: song.meaning || "", isReleased: !!song.is_released, releaseDate: song.release_date, coverArt: songCoverPath(song.slug, song.title), audioUrl, audioVersion: recording?.original_filename || (song.is_released ? "Released recording" : "Approved shared recording"), availableVersions: availableDemos.data || [], spotifyUrl: links.spotifyUrl, appleMusicUrl: links.appleMusicUrl, youtubeUrl: videoUrl, videoEmbedUrl: videoId, cardArt: card.data?.card_name ? getCardImageUrl(card.data.card_name) : null, skyVideoUrl: song.sky_video_url || youtubeSkyFor(song.slug) } }, { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow, noarchive", "Referrer-Policy": "no-referrer" } });
}

export async function POST(request: Request, { params }: Context) {
  const { token } = await params, invite = await findInvite(token);
  if (!invite) return NextResponse.json({ error: "This private invitation is unavailable." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  let body: any; try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid response." }, { status: 400 }); }
  const db = getSupabaseAdmin(), action = body?.action;
  if (action === "viewed") {
    const userAgent = request.headers.get("user-agent") || "";
    const automated = /bot|preview|crawler|facebookexternalhit|slackbot|discordbot|whatsapp|telegrambot|headless/i.test(userAgent) || /prefetch/i.test(`${request.headers.get("purpose") || ""} ${request.headers.get("sec-purpose") || ""}`);
    if (automated) return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    const result = await db.from("playlist_outreach_activity").insert({ opportunity_id: invite.opportunity_id, outreach_record_id: invite.outreach_record_id, invitation_id: invite.id, event_type: "invitation_viewed", details: {} });
    if (result.error) return NextResponse.json({ error: "View activity could not be recorded." }, { status: 500 });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }
  if (action === "started") {
    const result = await db.from("playlist_outreach_activity").insert({ opportunity_id: invite.opportunity_id, outreach_record_id: invite.outreach_record_id, invitation_id: invite.id, event_type: "playback_started", details: {} });
    if (result.error) return NextResponse.json({ error: "Playback activity could not be recorded." }, { status: 500 });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }
  if (action === "listen") {
    const duration = Number(body.duration);
    if (!Number.isFinite(duration) || duration < 0 || duration > 3600) return NextResponse.json({ error: "Invalid listening activity." }, { status: 400 });
    const result = await db.from("playlist_outreach_activity").insert({ opportunity_id: invite.opportunity_id, outreach_record_id: invite.outreach_record_id, invitation_id: invite.id, event_type: "playback_activity", details: { playback_seconds: Math.round(duration), completed: body.completed === true } });
    if (result.error) return NextResponse.json({ error: "Activity could not be recorded." }, { status: 500 });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }
  if (action !== "respond" || !["Interested", "Tell me more", "Not the right fit", "Not a fit", "Other"].includes(body.response) || typeof body.submissionKey !== "string" || !/^[A-Za-z0-9_-]{16,80}$/.test(body.submissionKey)) return NextResponse.json({ error: "Choose a response and try again." }, { status: 400 });
  const recent = await db.from("playlist_invitation_responses").select("id", { count: "exact", head: true }).eq("invitation_id", invite.id).gte("created_at", new Date(Date.now() - 10 * 60_000).toISOString());
  const exists = await db.from("playlist_invitation_responses").select("id").eq("invitation_id", invite.id).eq("submission_key", body.submissionKey).maybeSingle();
  if ((recent.count || 0) >= 8 && !exists.data) return NextResponse.json({ error: "Please wait before sending another response." }, { status: 429 });
  const { data: items } = invite.opportunity_id ? await db.from("playlist_opportunity_items").select("playlist_id").eq("opportunity_id", invite.opportunity_id) : { data: [] as any[] };
  const allowed = new Set((items || []).map(item => item.playlist_id));
  const considered = Array.isArray(body.playlistIds) ? body.playlistIds.filter((id: unknown) => typeof id === "string" && allowed.has(id)) : [];
  const inserted = await db.from("playlist_invitation_responses").upsert({ invitation_id: invite.id, response: body.response, message: typeof body.message === "string" ? body.message.trim().slice(0, 3000) : "", considered_playlist_ids: considered, submission_key: body.submissionKey }, { onConflict: "invitation_id,submission_key" }).select("id").single();
  if (inserted.error) return NextResponse.json({ error: "Your response could not be saved." }, { status: 500 });
  if (invite.opportunity_id) {
    const status = ["Not the right fit", "Not a fit"].includes(body.response) ? "Declined" : "Replied";
    await db.from("playlist_opportunities").update({ status, updated_at: new Date().toISOString() }).eq("id", invite.opportunity_id);
  }
  if (invite.outreach_record_id) {
    const status = ["Not the right fit", "Not a fit"].includes(body.response) ? "Declined" : "In Conversation";
    await db.from("outreach_records").update({ status: status === "Declined" ? "Declined" : "In Discussion", updated_at: new Date().toISOString() }).eq("id", invite.outreach_record_id).in("status", ["Sent", "Contacted"]);
  }
  await db.from("playlist_outreach_activity").insert({ opportunity_id: invite.opportunity_id, outreach_record_id: invite.outreach_record_id, invitation_id: invite.id, event_type: "recipient_response", details: { response: body.response, message: typeof body.message === "string" ? body.message.trim().slice(0, 3000) : "" } });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
