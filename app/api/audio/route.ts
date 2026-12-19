import { NextResponse } from "next/server";
import { slugify } from "@/lib/slug";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getCollabInviteSession } from "@/lib/collabAccess";
import { getApiUser, isAdminUser } from "@/lib/apiAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Music that plays on the element planets and the center planet. Public, and not in the songs table.
const PLANET_TRACKS = new Set(["WATER.MP3", "LIGHTNING.MP3", "darkness.MP3", "heart.MP3", "center.MP3"]);

export async function GET(request: Request) {
  const path = new URL(request.url).searchParams.get("path") || "";
  if (!path || path.length > 500 || path.startsWith("/") || path.split("/").some(part => !part || part === "." || part === "..")) {
    return NextResponse.json({ error: "Invalid audio path." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const db = getSupabaseAdmin();
  if (PLANET_TRACKS.has(path)) {
    const { data } = await db.storage.from("tracks").createSignedUrl(path, 60 * 60);
    if (!data?.signedUrl) return NextResponse.json({ error: "Audio file not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "no-store" } });
  }
  const stem = path.split("/").pop()!.replace(/\.[^.]+$/, "");
  // Track uploads sometimes carry a version suffix (for example
  // "SOMEBODY TOO v3.mp3"). It identifies the audio revision, not another
  // song, so resolve authorization against the base song title.
  const baseStem = stem.replace(/[\s_-]+v\d+$/i, "");
  const exactKey = slugify(baseStem);
  const fileKey = slugify(baseStem.replace(/[\s_-]*\(?(acoustic|instrumental|remix|demo|live|full|full-version)\)?$/i, ""));
  const titleKey = fileKey.replaceAll("-", " ");
  const exactResult = await db.from("songs").select("id,slug,title,is_released,ready_for_collab")
    .eq("slug", exactKey).limit(1).maybeSingle();
  if (exactResult.error) return NextResponse.json({ error: "Audio is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const baseResult = exactResult.data ? null : await db.from("songs").select("id,slug,title,is_released,ready_for_collab")
    .or(`slug.eq.${fileKey},title.ilike.${titleKey}`).limit(1).maybeSingle();
  if (baseResult?.error) return NextResponse.json({ error: "Audio is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const song = exactResult.data || baseResult?.data || null;
  if (!song) return NextResponse.json({ error: "Audio file not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  // The gallery offers a song's acoustic version under the main song, so an
  // invitation to the main song also covers its acoustic row.
  const mainSlug = song.slug.replace(/-acoustic$/i, "");
  const mainResult = mainSlug === song.slug ? null : await db.from("songs").select("id,ready_for_collab").eq("slug", mainSlug).limit(1).maybeSingle();
  if (mainResult?.error) return NextResponse.json({ error: "Audio is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const inviteSongs = [song, mainResult?.data].filter(candidate => candidate != null);
  const auth = await getApiUser();
  const invite = await getCollabInviteSession();
  const admin = !!(auth && isAdminUser(auth.user));
  const invitedSongAccess = !!(invite && invite.scope !== "video" && (invite.source === "authorized_person" || (invite.scope === "catalog" && inviteSongs.some(candidate => candidate.ready_for_collab === true)) || (invite.scope === "song" && inviteSongs.some(candidate => candidate.id === invite.song_id))));
  if (!song.is_released && !admin && !invitedSongAccess) {
    return NextResponse.json({ error: "This unreleased track requires an active collaboration invitation." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const storage = db.storage.from("tracks");
  const signTrack = async (objectPath: string): Promise<string | null> => {
    if (!/[?#]/.test(objectPath)) {
      const { data } = await storage.createSignedUrl(objectPath, 60 * 60);
      return data?.signedUrl ?? null;
    }
    // The batch endpoint accepts raw keys in JSON, so URL delimiters in a
    // filename reach Storage intact. Storage already escapes them in the
    // returned path ("?" -> "%3F"), but the SDK then runs encodeURI over it,
    // turning "%3F" into "%253F" and invalidating the signature. Undo only
    // that extra "%" escaping in the path portion.
    const { data } = await storage.createSignedUrls([objectPath], 60 * 60);
    const signedUrl = data?.[0]?.signedUrl;
    const tokenStart = signedUrl?.lastIndexOf("?token=") ?? -1;
    if (!signedUrl || tokenStart < 0) return null;
    return signedUrl.slice(0, tokenStart).replace(/%25/g, "%") + signedUrl.slice(tokenStart);
  };
  let signedUrl = await signTrack(path);
  if (!signedUrl) {
    const variantOf = (value: string) => /[\s_-]*\(?acoustic\)?$/i.test(value) ? "acoustic" : /[\s_-]*\(?instrumental\)?$/i.test(value) ? "instrumental" : /[\s_-]*\(?(full|full-version)\)?$/i.test(value) ? "full" : "";
    const requestedVariant = variantOf(stem);
    const expectedKeys = new Set([slugify(song.slug), slugify(song.title)]);
    const matches = (candidatePath: string) => {
      const filename = candidatePath.split("/").pop() || "";
      const candidateStem = filename.replace(/\.[^.]+$/, "").replace(/[\s_-]+v\d+$/i, "");
      const variant = variantOf(candidateStem);
      const base = slugify(candidateStem.replace(/[\s_-]*\(?(acoustic|instrumental|full|full-version)\)?$/i, ""));
      return variant === requestedVariant && (expectedKeys.has(slugify(candidateStem)) || expectedKeys.has(base));
    };
    const walk = async (folder = "", depth = 0): Promise<string | null> => {
      if (depth > 6) return null;
      const { data: entries, error } = await storage.list(folder, { limit: 1000 });
      if (error) return null;
      for (const entry of entries || []) {
        if (!entry.name) continue;
        const candidate = folder ? `${folder}/${entry.name}` : entry.name;
        if (entry.id && matches(candidate)) return candidate;
        if (!entry.id) {
          const nested = await walk(candidate, depth + 1);
          if (nested) return nested;
        }
      }
      return null;
    };
    const resolved = await walk();
    if (resolved) signedUrl = await signTrack(resolved);
  }
  if (!signedUrl) return NextResponse.json({ error: "Audio file not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return NextResponse.redirect(signedUrl, { status: 307, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
}
