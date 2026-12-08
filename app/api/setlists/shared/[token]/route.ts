import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) return NextResponse.json({ error: "This setlist link is unavailable." }, { status: 404 });
  const db = getSupabaseAdmin();
  const { data, error } = await db.from("show_setlists")
    .select("id,show_date,venue,address,doors_time,show_start_time,chxndler_set_time,songs,share_enabled")
    .eq("share_token", token).eq("share_enabled", true).maybeSingle();
  if (error || !data) return NextResponse.json({ error: "This setlist link is unavailable." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const songs = await Promise.all((Array.isArray(data.songs) ? data.songs : []).map(async (song: Record<string, any>) => {
    const sign = async (path: string) => {
      if (!path || path.startsWith("/") || path.split("/").some(part => !part || part === "." || part === "..")) return null;
      const { data: signed } = await db.storage.from("tracks").createSignedUrl(path, 5 * 60);
      return signed?.signedUrl || null;
    };
    return {
      order: song.order, title: song.title, version: song.version, coverArt: song.coverArt, bpm: song.bpm,
      musical_key: song.musical_key, capo_fret: song.capo_fret, chord_shape: song.chord_shape,
      fullAudioUrl: await sign(song.fullAudioPath), instrumentalAudioUrl: await sign(song.instrumentalAudioPath),
    };
  }));
  // This is the band-facing document. Do not serialize the private Stage Guide
  // intros, per-show speech edits, checklist, or internal show notes.
  return NextResponse.json({ set: {
    show_date: data.show_date, venue: data.venue, address: data.address,
    doors_time: data.doors_time, show_start_time: data.show_start_time,
    chxndler_set_time: data.chxndler_set_time, songs,
  } }, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
}
