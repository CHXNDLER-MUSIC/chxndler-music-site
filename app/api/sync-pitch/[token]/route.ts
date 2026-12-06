import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { releaseAudioSrc } from "@/components/brand-pitch/artistRelease";
import { songCoverPath } from "@/lib/songCover";

type Context = { params: Promise<{ token: string }> };
const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow, noarchive", "Referrer-Policy": "no-referrer" };

export async function GET(_request: Request, { params }: Context) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return unavailable();
  const db = getSupabaseAdmin(), tokenHash = createHash("sha256").update(token).digest("hex");
  const { data: pitch } = await db.from("sync_pitches").select("id,pitch_type,title,message,status,production_id,contact_id,sync_productions(title,production_type,organization),sync_pitch_songs(song_id,songs(id,title,slug,genre,meaning,is_released,release_date,spotify_url,apple_music_url,bpm))").eq("private_token_hash", tokenHash).maybeSingle();
  if (!pitch || !["Sent", "Replied", "Follow-up", "Licensed"].includes(pitch.status)) return unavailable();
  let songs: any[] = (pitch.sync_pitch_songs || []).map((row: any) => row.songs).filter(Boolean);
  if (pitch.pitch_type === "catalog") {
    const { data } = await db.from("sync_catalog_songs").select("songs(id,title,slug,genre,meaning,is_released,release_date,spotify_url,apple_music_url,bpm)").order("display_order");
    songs = (data || []).map((row: any) => row.songs).filter(Boolean);
  }
  const ids = songs.map(song => song.id);
  const [profileResult, demoResult] = await Promise.all([
    ids.length ? db.from("song_targeting_profiles").select("song_id,song_details").in("song_id", ids) : Promise.resolve({ data: [] as any[] }),
    ids.length ? db.from("collab_demo_versions").select("id,song_id,storage_path,version").in("song_id", ids).eq("status", "shared").order("version", { ascending: false }) : Promise.resolve({ data: [] as any[] }),
  ]);
  const profiles = profileResult.data;
  const profileBySong = new Map((profiles || []).map(row => [row.song_id, row.song_details || {}]));
  const sharedAudio = new Map<string, string>();
  for (const version of demoResult.data || []) if (!sharedAudio.has(version.song_id) && version.storage_path) {
    const { data } = await db.storage.from("collaboration-workspace").createSignedUrl(version.storage_path, 60 * 60);
    if (data?.signedUrl) sharedAudio.set(version.song_id, data.signedUrl);
  }
  const publicSongs = songs.map(song => {
    const details: any = profileBySong.get(song.id) || {}, music = details.music || {};
    return { id: song.id, title: song.title, cover: songCoverPath(song.slug, song.title), audio: song.is_released ? releaseAudioSrc(song.slug) : sharedAudio.get(song.id) || null, genre: song.genre || music.primary_genre || "", subgenres: music.subgenres || [], moods: music.moods || [], meaning: song.meaning || "", bpm: song.bpm || music.bpm || null, releaseDate: song.release_date || null, spotify: song.spotify_url || "", appleMusic: song.apple_music_url || "" };
  });
  return NextResponse.json({ pitch: { type: pitch.pitch_type, title: pitch.title, message: pitch.message, production: pitch.sync_productions }, songs: publicSongs }, { headers });
}

export async function POST(request: Request, { params }: Context) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return unavailable();
  let body: any; try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid message." }, { status: 400, headers }); }
  const senderName = typeof body.name === "string" ? body.name.trim().slice(0, 200) : "";
  const senderEmail = typeof body.email === "string" ? body.email.trim().slice(0, 320) : "";
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 4000) : "";
  if (!senderName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail) || !message) return NextResponse.json({ error: "Add your name, a valid email, and a message." }, { status: 400, headers });
  const hash = createHash("sha256").update(token).digest("hex"), db = getSupabaseAdmin();
  const { data: pitch } = await db.from("sync_pitches").select("id,status,pitch_type,sync_pitch_songs(song_id)").eq("private_token_hash", hash).maybeSingle();
  if (!pitch || !["Sent", "Replied", "Follow-up", "Licensed"].includes(pitch.status)) return unavailable();
  const songId = typeof body.song_id === "string" && /^[0-9a-f-]{36}$/i.test(body.song_id) ? body.song_id : null;
  if (songId) {
    const allowed = pitch.pitch_type === "catalog"
      ? await db.from("sync_catalog_songs").select("song_id").eq("song_id", songId).maybeSingle()
      : (pitch.sync_pitch_songs || []).some((item: any) => item.song_id === songId) ? { data: { song_id: songId } } : { data: null };
    if (!allowed.data) return NextResponse.json({ error: "That song is not available on this pitch." }, { status: 400, headers });
  }
  const recent = await db.from("sync_pitch_responses").select("id", { count: "exact", head: true }).eq("pitch_id", pitch.id).gte("created_at", new Date(Date.now() - 60 * 60_000).toISOString());
  if ((recent.count || 0) >= 10) return NextResponse.json({ error: "Please wait before sending another message." }, { status: 429, headers });
  const inserted = await db.from("sync_pitch_responses").insert({ pitch_id: pitch.id, song_id: songId, sender_name: senderName, sender_email: senderEmail, message }).select("id").single();
  if (inserted.error) return NextResponse.json({ error: "Your message could not be saved." }, { status: 500, headers });
  await db.from("sync_pitches").update({ status: "Replied", updated_at: new Date().toISOString() }).eq("id", pitch.id);
  return NextResponse.json({ ok: true }, { headers });
}

function unavailable() { return NextResponse.json({ error: "This private sync pitch is unavailable." }, { status: 404, headers }); }
