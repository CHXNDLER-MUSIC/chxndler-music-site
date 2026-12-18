// Copies laybacks from Google Drive (CHXNDLER/MUSIC/FINAL/LAYBACK) to the private
// Supabase `tracks` bucket as MP3s, for the LAYBACK button in the practice workspace.
//
//   npm run sync:laybacks              upload new and changed files
//   npm run sync:laybacks -- --dry-run show what would happen
//
// Drive is only read, never changed. Set LAYBACK_DIR to use another folder.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { slugify } from "../lib/slug.ts";
import { laybackPath } from "../lib/layback.ts";

const MANIFEST = "laybacks/manifest.json";
const MIN_FREE_BYTES = 400 * 1024 * 1024;
const dryRun = process.argv.includes("--dry-run");

if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Supabase settings are missing from .env.local.");
const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
const bucket = db.storage.from("tracks");

function findFolder() {
  if (process.env.LAYBACK_DIR) return process.env.LAYBACK_DIR;
  const root = path.join(os.homedir(), "Library/CloudStorage");
  const drives = fs.existsSync(root) ? fs.readdirSync(root).filter(name => name.startsWith("GoogleDrive-")) : [];
  return drives.map(name => path.join(root, name, "My Drive/CHXNDLER/MUSIC/FINAL/LAYBACK")).find(dir => fs.existsSync(dir));
}

// "ALONE (ACOUSTIC) LAYBACK.wav" -> "alone-acoustic"
function songKey(filename) {
  return slugify(path.parse(filename).name.replace(/wav$/i, "").replace(/\([^)]*layback[^)]*\)|layback/gi, " "));
}

async function readManifest() {
  const { data: files, error } = await bucket.list("laybacks", { limit: 1000 });
  if (error) throw error;
  if (!files.some(file => file.name === "manifest.json")) return {};
  const { data, error: downloadError } = await bucket.download(MANIFEST);
  if (downloadError) throw downloadError;
  return JSON.parse(await data.text());
}

async function upload(objectPath, body, contentType) {
  const { error } = await bucket.upload(objectPath, body, { contentType, upsert: true, cacheControl: "60" });
  if (error) throw error;
}

const folder = findFolder();
if (!folder) throw new Error("The LAYBACK folder was not found. Is Google Drive running?");
const { data: songs, error } = await db.from("songs").select("title,slug");
if (error) throw error;
const slugs = new Map(songs.flatMap(song => [[slugify(song.title), song.slug], [slugify(song.slug), song.slug]]));

const picks = new Map();
const skipped = [];
for (const name of fs.readdirSync(folder).sort()) {
  if (!/\.(wav|m4a|mp3|aif|aiff|flac)$/i.test(name)) continue;
  if (!/layback/i.test(name)) { skipped.push(`${name} (not a layback)`); continue; }
  // Where a song has both versions, practice uses the one without surf.
  if (/surf/i.test(name) && !/no surf/i.test(name)) { skipped.push(`${name} (using the no-surf version)`); continue; }
  const slug = slugs.get(songKey(name));
  if (!slug) { skipped.push(`${name} (no matching song in the catalog)`); continue; }
  if (picks.has(slug)) { skipped.push(`${name} (${slug} already uses ${picks.get(slug)})`); continue; }
  picks.set(slug, name);
}

const manifest = await readManifest();
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "laybacks-"));
let uploaded = 0, unchanged = 0;
const failed = [];
try {
  for (const [slug, name] of picks) {
    const source = path.join(folder, name);
    const { size, mtimeMs } = fs.statSync(source);
    const entry = { name, size, modified: Math.round(mtimeMs) };
    const previous = manifest[slug];
    if (previous && previous.name === name && previous.size === size && previous.modified === entry.modified) { unchanged++; continue; }
    if (dryRun) { console.log(`would upload  ${name} -> ${slug}`); continue; }
    const disk = fs.statfsSync(folder);
    if (disk.bavail * disk.bsize < MIN_FREE_BYTES + size) { failed.push(`${name}: not enough free disk space`); continue; }
    const output = path.join(temp, `${slug}.mp3`);
    try {
      execFileSync("ffmpeg", ["-v", "error", "-y", "-i", source, "-vn", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", "192k", "-ar", "44100", output], { stdio: ["ignore", "inherit", "inherit"] });
      await upload(laybackPath(slugify(slug)), fs.readFileSync(output), "audio/mpeg");
      manifest[slug] = entry;
      await upload(MANIFEST, JSON.stringify(manifest, null, 2), "application/json");
      uploaded++;
      console.log(`uploaded  ${name} -> ${slug}`);
    } catch (cause) {
      failed.push(`${name}: ${cause.message}`);
    } finally {
      fs.rmSync(output, { force: true });
    }
  }
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}

for (const line of skipped) console.log(`skipped  ${line}`);
for (const slug of Object.keys(manifest)) if (!picks.has(slug)) console.log(`no longer in Drive, still on the site: ${slug}`);
for (const line of failed) console.error(`FAILED  ${line}`);
console.log(`${picks.size} laybacks matched: ${uploaded} uploaded, ${unchanged} unchanged, ${failed.length} failed.`);
if (failed.length) process.exitCode = 1;
