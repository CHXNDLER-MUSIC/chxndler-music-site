import { NextResponse } from "next/server";
import sharp from "sharp";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { COVER_ART_BUCKET, COVER_ART_MANIFEST, coverArtKey, coverArtPublicUrl, type CoverArtManifest } from "@/lib/coverArt";
import { songCoverPath } from "@/lib/songCover";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";
const MAX_BYTES = 4 * 1024 * 1024; // The host rejects larger requests; the workspace shrinks images before sending.
const MAX_SIZE = 1500;

/** Replace a song's cover art everywhere on the site. */
export async function POST(request: Request) {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();

  const form = await request.formData().catch(() => null);
  const songId = form?.get("songId"), file = form?.get("file");
  if (typeof songId !== "string" || !/^[0-9a-f-]{36}$/i.test(songId)) return NextResponse.json({ error: "Choose a valid song." }, { status: 400 });
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: "Choose an image." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "That image is too large. Try one under 4 MB." }, { status: 400 });

  const db = getSupabaseAdmin();
  const { data: song } = await db.from("songs").select("id,title,slug").eq("id", songId).maybeSingle();
  if (!song?.slug) return NextResponse.json({ error: "Song not found." }, { status: 404 });

  let image: Buffer;
  try {
    const source = sharp(Buffer.from(await file.arrayBuffer())).rotate();
    const { width, height } = await source.clone().metadata();
    const size = Math.min(MAX_SIZE, width || MAX_SIZE, height || MAX_SIZE);
    image = await source.resize(size, size, { fit: "cover" }).webp({ quality: 88 }).toBuffer();
  } catch { return NextResponse.json({ error: "That file could not be read as an image. Use a JPG, PNG or WebP." }, { status: 400 }); }

  const storage = db.storage.from(COVER_ART_BUCKET);
  // Read the current list first: writing without it would undo every other replaced cover.
  const { data: files, error: listError } = await storage.list("", { search: COVER_ART_MANIFEST });
  if (listError) return NextResponse.json({ error: "Cover storage is unavailable. Nothing was changed." }, { status: 503 });
  let manifest: CoverArtManifest = {};
  if (files?.some(item => item.name === COVER_ART_MANIFEST)) {
    const current = await storage.download(COVER_ART_MANIFEST);
    if (current.error || !current.data) return NextResponse.json({ error: "Cover storage is unavailable. Nothing was changed." }, { status: 503 });
    try { manifest = JSON.parse(await current.data.text()); } catch { return NextResponse.json({ error: "The cover list is damaged. Nothing was changed." }, { status: 500 }); }
  }

  const path = `${song.slug}/${crypto.randomUUID()}.webp`;
  const { error: uploadError } = await storage.upload(path, image, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
  if (uploadError) return NextResponse.json({ error: "Unable to upload the cover art." }, { status: 503 });

  for (const name of [songCoverPath(song.slug, song.title).split("?")[0], song.title, song.slug]) {
    const key = coverArtKey(name);
    if (key) manifest[key] = path;
  }
  const { error: saveError } = await storage.upload(COVER_ART_MANIFEST, JSON.stringify(manifest), { contentType: "application/json", cacheControl: "0", upsert: true });
  if (saveError) {
    await storage.remove([path]);
    return NextResponse.json({ error: "Unable to save the cover art. Nothing was changed." }, { status: 503 });
  }
  return NextResponse.json({ coverUrl: coverArtPublicUrl(path) });
}
