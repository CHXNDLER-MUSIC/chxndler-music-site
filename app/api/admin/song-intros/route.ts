import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { liveIntroLibrary } from "@/data/liveIntroLibrary";

const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const missingIntroColumns = (error: { code?: string; message?: string } | null) => Boolean(error && (error.code === "42703" || /column .*live_(one_liner|intro).* does not exist/i.test(error.message || "")));
const migrationMessage = "Song intro fields are not available yet. Apply the song_live_intros database migration, then reload this page.";
async function authorize() {
  const auth = await getApiUser();
  if (!auth) return { response: unauthorized() };
  if (!isAdminUser(auth.user)) return { response: forbidden() };
  return { ok: true as const };
}
function normalize(value: unknown) { return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "").trim(); }
const excludedIntroTitles = new Set(["Space Music", "Welcome Back", "Welcome to the Heartverse", "You Are Home"].map(normalize));
function isExcludedIntroSong(title: string) { return excludedIntroTitles.has(normalize(title)); }
function canonicalTitle(value: string) {
  return normalize(value.replace(/\s*\([^)]*(?:acoustic|remix|soundtrack)[^)]*\)\s*$/i, ""));
}

export async function GET() {
  const auth = await authorize(); if (auth.response) return auth.response;
  const db = getSupabaseAdmin();
  let { data, error } = await db.from("songs").select("id,title,slug,live_one_liner,live_intro").order("title");
  let schemaMissing = false;
  if (missingIntroColumns(error)) {
    schemaMissing = true;
    const fallback = await db.from("songs").select("id,title,slug").order("title");
    data = (fallback.data || []).map(song => ({ ...song, live_one_liner: null, live_intro: null }));
    error = fallback.error;
  }
  if (error) return reply({ error: `Song intros are unavailable: ${error.message}` }, 500);
  const catalog = (data || []).filter(song => !isExcludedIntroSong(song.title));
  const rows = catalog.map(song => {
    const entry = liveIntroLibrary.find(item => item.group === "catalog" && canonicalTitle(song.title) === normalize(item.title));
    return {
      ...song,
      ...(schemaMissing && entry ? { live_one_liner: entry.oneLiner, live_intro: entry.fullIntro } : {}),
      coverArt: `/covers/${song.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\?+$/, "").toUpperCase()}.webp`,
      source: entry || null,
    };
  });
  const matchedTitles = new Set(rows.filter(row => row.source).map(row => row.source!.title));
  const needsReview = liveIntroLibrary.filter(entry => entry.group === "review" || !matchedTitles.has(entry.title)).map(entry => ({
    title: entry.title, artist: entry.artist || "CHXNDLER", oneLiner: entry.oneLiner, fullIntro: entry.fullIntro,
    reason: entry.reviewReason || "No unambiguous song record matched the supplied title and artist.",
  }));
  return reply({ rows, needsReview, schemaMissing, schemaMessage: schemaMissing ? migrationMessage : null });
}

export async function POST(request: Request) {
  const auth = await authorize(); if (auth.response) return auth.response;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return reply({ error: "Invalid song intro request." }, 400);
  const db = getSupabaseAdmin();
  if (body.action === "import-empty") {
    const { data: songs, error } = await db.from("songs").select("id,title,live_one_liner,live_intro");
    if (missingIntroColumns(error)) return reply({ updatedRecords: 0, updatedOneLiners: 0, updatedFullIntros: 0, failures: [], schemaMissing: true, schemaMessage: migrationMessage });
    if (error) return reply({ error: error.message }, 500);
    let updatedRecords = 0, updatedOneLiners = 0, updatedFullIntros = 0;
    const failures: string[] = [];
    for (const song of songs || []) {
      if (isExcludedIntroSong(song.title)) continue;
      const entry = liveIntroLibrary.find(item => item.group === "catalog" && canonicalTitle(song.title) === normalize(item.title));
      if (!entry) continue;
      const patch: Record<string, string> = {};
      if (!String(song.live_one_liner || "").trim()) patch.live_one_liner = entry.oneLiner;
      if (!String(song.live_intro || "").trim()) patch.live_intro = entry.fullIntro;
      if (!Object.keys(patch).length) continue;
      const { error: updateError } = await db.from("songs").update(patch).eq("id", song.id);
      if (updateError) failures.push(`${song.title}: ${updateError.message}`);
      else { updatedRecords += 1; if ("live_one_liner" in patch) updatedOneLiners += 1; if ("live_intro" in patch) updatedFullIntros += 1; }
    }
    return reply({ updatedRecords, updatedOneLiners, updatedFullIntros, failures }, failures.length ? 207 : 200);
  }
  if (body.action === "save") {
    const songId = typeof body.songId === "string" ? body.songId : "";
    const patch: Record<string, string | null> = {};
    if (typeof body.live_one_liner === "string") patch.live_one_liner = body.live_one_liner.trim().slice(0, 700) || null;
    if (typeof body.live_intro === "string") patch.live_intro = body.live_intro.trim().slice(0, 6000) || null;
    if (!songId || !Object.keys(patch).length) return reply({ error: "Choose a song and at least one intro field to save." }, 400);
    const { data, error } = await db.from("songs").update(patch).eq("id", songId).select("id,title,live_one_liner,live_intro").single();
    if (missingIntroColumns(error)) return reply({ error: migrationMessage }, 503);
    return error ? reply({ error: error.message }, 500) : reply({ song: data });
  }
  return reply({ error: "Unknown song intro action." }, 400);
}
