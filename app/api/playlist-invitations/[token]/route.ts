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
type Context = { params: Promise<{ token: string }> };

async function findInvite(token: string) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const db = getSupabaseAdmin();
  const { data } = await db.from("playlist_invitations").select("id,opportunity_id,outreach_record_id,curator_id,song_id,recording_key,demo_version_id,personal_note,status,expires_at,playlist_curators(first_name,full_name,organization),outreach_records(contact_name,playlist_name,organization,platform,category,opportunity_url,link,pitch),songs(id,title,slug,meaning,is_released,release_date,spotify_url,apple_music_url,youtube_music_video_url,sky_video_url,lyrics)").eq("token_hash", hash(token)).maybeSingle();
  if (!data || data.status !== "active" || data.expires_at && Date.parse(data.expires_at) <= Date.now()) return null;
  return data;
}

export async function GET(request: Request, { params }: Context) {
  const { token } = await params, invite = await findInvite(token);
  if (!invite || !invite.songs) return NextResponse.json({ error: "This private invitation is unavailable." }, { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow, noarchive" } });
  const db = getSupabaseAdmin(), song: any = invite.songs;
  const [items, card, demo] = await Promise.all([
    invite.opportunity_id ? db.from("playlist_opportunity_items").select("match_reason,playlists(id,playlist_name,playlist_url,playlist_artwork_url)").eq("opportunity_id", invite.opportunity_id) : Promise.resolve({ data: [] }),
    db.from("cards").select("card_name").ilike("card_name", song.title).limit(1).maybeSingle(),
    invite.demo_version_id ? db.from("collab_demo_versions").select("storage_path,status").eq("id", invite.demo_version_id).eq("song_id", invite.song_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (invite.demo_version_id && (!demo.data || demo.data.status !== "shared")) return NextResponse.json({ error: "This approved recording is no longer available." }, { status: 410, headers: { "Cache-Control": "no-store" } });
  let audioUrl: string | null = song.is_released ? releaseAudioSrc(song.slug) : null;
  if (demo.data?.storage_path) {
    const { data: signed } = await db.storage.from("collaboration-workspace").createSignedUrl(demo.data.storage_path, 60 * 20);
    audioUrl = signed?.signedUrl || null;
  }
  if (!audioUrl) return NextResponse.json({ error: "The approved recording is not available." }, { status: 410, headers: { "Cache-Control": "no-store" } });
  const curator: any = invite.playlist_curators;
  const linked = (items.data || []).map((item: any) => ({ ...item.playlists, match_reason: item.match_reason })).filter((item: any) => item.id);
  const outreach: any = invite.outreach_records;
  const headerName = outreach?.contact_name || outreach?.playlist_name || outreach?.organization || curator?.first_name || curator?.full_name || curator?.organization || linked[0]?.playlist_name || "";
  const recording: any = demo.data;
  const related = outreach ? { category: outreach.category, platform: outreach.platform, opportunityName: outreach.playlist_name || outreach.organization || outreach.contact_name, opportunityUrl: outreach.link || outreach.opportunity_url || "", pitch: invite.personal_note || outreach.pitch || "" } : null;
  const links = { spotifyUrl: song.spotify_url || "", appleMusicUrl: song.apple_music_url || "" };
  const videoId = song.youtube_music_video_url ? toYouTubeEmbed(song.youtube_music_video_url) : null;
  return NextResponse.json({ invitation: { id: invite.id, opportunityId: invite.opportunity_id, personalNote: invite.personal_note, recipientLabel: headerName, selectedPlaylists: linked, opportunity: related }, release: { databaseId: song.id, slug: song.slug, title: song.title, artist: "CHXNDLER", oneLiner: song.meaning || "", isReleased: !!song.is_released, releaseDate: song.release_date, coverArt: songCoverPath(song.slug, song.title), audioUrl, audioVersion: recording?.original_filename || (song.is_released ? "Released recording" : "Approved shared recording"), spotifyUrl: links.spotifyUrl, appleMusicUrl: links.appleMusicUrl, youtubeUrl: song.youtube_music_video_url || "", videoEmbedUrl: videoId, cardArt: card.data?.card_name ? getCardImageUrl(card.data.card_name) : null, skyVideoUrl: song.sky_video_url || youtubeSkyFor(song.slug) } }, { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow, noarchive", "Referrer-Policy": "no-referrer" } });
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
  if (action !== "respond" || !["Interested", "Not a fit", "Other"].includes(body.response) || typeof body.submissionKey !== "string" || !/^[A-Za-z0-9_-]{16,80}$/.test(body.submissionKey)) return NextResponse.json({ error: "Choose a response and try again." }, { status: 400 });
  const recent = await db.from("playlist_invitation_responses").select("id", { count: "exact", head: true }).eq("invitation_id", invite.id).gte("created_at", new Date(Date.now() - 10 * 60_000).toISOString());
  const exists = await db.from("playlist_invitation_responses").select("id").eq("invitation_id", invite.id).eq("submission_key", body.submissionKey).maybeSingle();
  if ((recent.count || 0) >= 8 && !exists.data) return NextResponse.json({ error: "Please wait before sending another response." }, { status: 429 });
  const { data: items } = invite.opportunity_id ? await db.from("playlist_opportunity_items").select("playlist_id").eq("opportunity_id", invite.opportunity_id) : { data: [] as any[] };
  const allowed = new Set((items || []).map(item => item.playlist_id));
  const considered = Array.isArray(body.playlistIds) ? body.playlistIds.filter((id: unknown) => typeof id === "string" && allowed.has(id)) : [];
  const inserted = await db.from("playlist_invitation_responses").upsert({ invitation_id: invite.id, response: body.response, message: typeof body.message === "string" ? body.message.trim().slice(0, 3000) : "", considered_playlist_ids: considered, submission_key: body.submissionKey }, { onConflict: "invitation_id,submission_key" }).select("id").single();
  if (inserted.error) return NextResponse.json({ error: "Your response could not be saved." }, { status: 500 });
  if (invite.opportunity_id) {
    const status = body.response === "Interested" ? "Replied" : body.response === "Not a fit" ? "Declined" : "Replied";
    await db.from("playlist_opportunities").update({ status, updated_at: new Date().toISOString() }).eq("id", invite.opportunity_id);
  }
  if (invite.outreach_record_id) {
    const status = body.response === "Not a fit" ? "Declined" : "In Conversation";
    await db.from("outreach_records").update({ status, updated_at: new Date().toISOString() }).eq("id", invite.outreach_record_id).eq("status", "Contacted");
  }
  await db.from("playlist_outreach_activity").insert({ opportunity_id: invite.opportunity_id, outreach_record_id: invite.outreach_record_id, invitation_id: invite.id, event_type: "recipient_response", details: { response: body.response, message: typeof body.message === "string" ? body.message.trim().slice(0, 3000) : "" } });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
