import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";
// Private, PDF-only bucket already used for signed agreements.
const bucket = "collaboration-agreements";
const uuidPattern = /^[0-9a-f-]{36}$/i;

async function gate() {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();
  return null;
}

type Json = Record<string, any>;

async function loadSong(songId: string) {
  const db = getSupabaseAdmin();
  const { data: link } = await db.from("song_composition_variants").select("composition_song_id").eq("song_id", songId).maybeSingle();
  const compositionSongId = link?.composition_song_id || songId;
  const [profile, composition] = await Promise.all([
    db.from("song_targeting_profiles").select("song_details").eq("song_id", songId).eq("recording_key", "primary").maybeSingle(),
    db.from("song_composition_details").select("details").eq("song_id", compositionSongId).maybeSingle(),
  ]);
  return { db, error: profile.error || composition.error, details: (profile.data?.song_details || {}) as Json, composition: (composition.data?.details || {}) as Json };
}

async function respond(db: ReturnType<typeof getSupabaseAdmin>, license: Json | null, isCover: boolean, status = 200) {
  if (!license) return NextResponse.json({ isCover, license: null }, { status });
  const { path, ...visible } = license;
  const { data } = path ? await db.storage.from(bucket).createSignedUrl(path, 60 * 60) : { data: null };
  return NextResponse.json({ isCover: true, license: { ...visible, url: data?.signedUrl || null } }, { status });
}

export async function GET(request: Request) {
  const denied = await gate();
  if (denied) return denied;
  const songId = new URL(request.url).searchParams.get("songId") || "";
  if (!uuidPattern.test(songId)) return NextResponse.json({ error: "Choose a valid song." }, { status: 400 });
  const { db, error, details, composition } = await loadSong(songId);
  if (error) return NextResponse.json({ error: "Unable to load the cover song license." }, { status: 503 });
  const songType = composition.general?.song_type ?? details.song_type;
  return respond(db, details.rights?.clearance?.cover_license || null, songType === "Cover");
}

export async function POST(request: Request) {
  const denied = await gate();
  if (denied) return denied;
  const form = await request.formData();
  const songId = form.get("songId");
  const file = form.get("file");
  const originalArtist = String(form.get("originalArtist") || "").trim().slice(0, 200);
  if (typeof songId !== "string" || !uuidPattern.test(songId)) return NextResponse.json({ error: "Choose a valid song." }, { status: 400 });
  if (!(file instanceof File) || file.type !== "application/pdf") return NextResponse.json({ error: "Choose the license as a PDF." }, { status: 400 });
  if (file.size < 1 || file.size > 10 * 1024 * 1024) return NextResponse.json({ error: "The license must be 10 MB or smaller." }, { status: 400 });
  const { db, error, details } = await loadSong(songId);
  if (error) return NextResponse.json({ error: "Unable to load this song." }, { status: 503 });
  const { data: song } = await db.from("songs").select("id").eq("id", songId).maybeSingle();
  if (!song) return NextResponse.json({ error: "Song not found." }, { status: 404 });

  const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-100) || "license.pdf";
  const path = `cover-licenses/${songId}/${crypto.randomUUID()}-${safeName}`;
  const { error: uploadError } = await db.storage.from(bucket).upload(path, new Uint8Array(await file.arrayBuffer()), { contentType: "application/pdf", upsert: false });
  if (uploadError) return NextResponse.json({ error: "Unable to upload the license." }, { status: 503 });

  const previous = details.rights?.clearance?.cover_license as Json | undefined;
  const license = {
    original_artist: originalArtist || previous?.original_artist || "",
    original_title: previous?.original_title || "",
    license_number: file.name.match(/license[_-](\d+)/i)?.[1] || "",
    path,
    uploaded_at: new Date().toISOString(),
  };
  const next = { ...details, rights: { ...(details.rights || {}), clearance: { ...(details.rights?.clearance || {}), cover_licensing: "Obtained", cover_license: license } } };
  const { error: saveError } = await db.from("song_targeting_profiles").upsert({ song_id: songId, recording_key: "primary", song_details: next, updated_at: new Date().toISOString() }, { onConflict: "song_id,recording_key" });
  if (saveError) {
    await db.storage.from(bucket).remove([path]);
    return NextResponse.json({ error: "Unable to attach the license to this song." }, { status: 500 });
  }
  if (previous?.path) await db.storage.from(bucket).remove([previous.path]);
  return respond(db, license, true, 201);
}
