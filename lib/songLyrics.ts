import { promises as fs } from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { slugify } from "./slug";

type LyricSong = { id: string; title: string; slug: string | null; lyrics: string | null };

/** Compare names without punctuation, so "i-m-famous" and "im-famous" are the same song. */
const nameKey = (value: string) => slugify(value).replace(/-/g, "");

async function lyricsFile(names: string[]): Promise<string | null> {
  const keys = new Set(names.filter(Boolean).map(nameKey));
  for (const folder of [path.join(process.cwd(), "lyrics"), path.join(process.cwd(), "public", "lyrics")]) {
    const files = await fs.readdir(folder).catch(() => [] as string[]);
    const name = files.find(file => /\.md$/i.test(file) && keys.has(nameKey(file.slice(0, -3))));
    const content = name ? await fs.readFile(path.join(folder, name), "utf8").catch(() => "") : "";
    // Pasted lyrics can hold invisible line separators, which browsers show as spaces.
    if (content.trim()) return content.replace(/ *[\u2028\u2029]/g, "\n");
  }
  return null;
}

async function findSong(db: SupabaseClient, slug: string): Promise<LyricSong | null> {
  const exact = await db.from("songs").select("id,title,slug,lyrics").eq("slug", slug).limit(1).maybeSingle();
  if (exact.data || exact.error) return exact.data;
  const { data } = await db.from("songs").select("id,title,slug,lyrics");
  return (data || []).find(song => nameKey(song.slug || "") === nameKey(slug) || nameKey(song.title) === nameKey(slug)) || null;
}

const ownLyrics = async (song: LyricSong) => song.lyrics?.trim() ? song.lyrics.replace(/ *[\u2028\u2029]/g, "\n") : lyricsFile([song.slug || "", song.title]);

/**
 * The one place lyrics are looked up: what is saved on the song, then its file in /lyrics.
 * A version without its own lyrics, such as an acoustic or remix, uses its original's.
 * Also serves the /lyrics pages that are not songs. Pass null when there is no database.
 */
export async function findLyrics(db: SupabaseClient | null, slug: string): Promise<string | null> {
  const song = db && await findSong(db, slug);
  if (!db || !song) return lyricsFile([slug]);
  const own = await ownLyrics(song);
  if (own) return own;
  const { data: link } = await db.from("song_composition_variants").select("composition_song_id").eq("song_id", song.id).maybeSingle();
  if (!link || link.composition_song_id === song.id) return null;
  const { data: original } = await db.from("songs").select("id,title,slug,lyrics").eq("id", link.composition_song_id).maybeSingle();
  return original ? ownLyrics(original) : null;
}
