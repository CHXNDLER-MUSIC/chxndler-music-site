import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

async function access() {
  const auth = await getApiUser();
  if (!auth) return { response: unauthorized() };
  if (!isAdminUser(auth.user)) return { response: forbidden() };
  return { user: auth.user };
}

const defaultTasks = [
  ...[
    ["Finalize the date with the venue", "Booking", 42], ["Book the drummer", "Booking", 42], ["Book the bassist", "Booking", 42],
    ["Finalize the setlist and share it with the band", "Set & Rehearsals", 28], ["Schedule Band Practice 1", "Set & Rehearsals", 28], ["Schedule Band Practice 2", "Set & Rehearsals", 28], ["Book a videographer", "Promotion", 28], ["Book a photographer", "Promotion", 28], ["Update the website with the show details", "Promotion", 28], ["Create or update the event page", "Promotion", 28],
    ["Make promo videos", "Promotion", 21], ["Hang flyers", "Promotion", 21], ["Invite people to the event page", "Promotion", 21],
    ["Practice the acoustic set in my room", "Set & Rehearsals", 14], ["Practice the electric set in my room", "Set & Rehearsals", 14], ["Complete Band Practice 1", "Set & Rehearsals", 14],
    ["Practice acoustic in room", "Recording", 14], ["Practice electric in room", "Recording", 14], ["Band practice 1", "Recording", 14],
    ["Complete Band Practice 2", "Set & Rehearsals", 7], ["Cut out the CHXNDLER cards", "Cards", 7], ["Band practice 2", "Recording", 7], ["Cut cards", "Recording", 7],
  ].map(([title, category, offset]) => ({ id: crypto.randomUUID(), title, category, offset, dueDate: null, manualDueDate: false, notes: "", done: category === "Recording", notNeeded: false, recordingUrl: "", rehearsalDate: "" })),
  ...[
    ["Gear", ["Laptop", "Laptop charger", "Capo", "Acoustic guitar", "Electric guitar", "Interface", "Interface power cord", "Thunderbolt cord", "USB-to-laptop adapter", "Green cable", "Pink cable", "XLR cable", "Splitter cable for iPhone to sound engineer", "iPhone plug-in connector", "Tripod"]],
    ["Cards", ["CHXNDLER card display", "CHXNDLER cards in bulk", "Shoes for the guys"]],
    ["Outfit", ["Light-up shoes", "Silver tank", "Shoes", "Belt", "Funny space sunglasses"]],
  ].flatMap(([category, items]) => (items as string[]).map(title => ({ id: crypto.randomUUID(), title, category, offset: 1, dueDate: null, manualDueDate: false, notes: "", done: false, notNeeded: false, recordingUrl: "", rehearsalDate: "" }))),
];

function json(data: unknown, status = 200) { return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } }); }

export async function GET() {
  const authorized = await access(); if (authorized.response) return authorized.response;
  const db = getSupabaseAdmin();
  const [sets, songs, defaults] = await Promise.all([
    db.from("show_setlists").select("*").order("show_date", { ascending: true, nullsFirst: false }).order("updated_at", { ascending: false }),
    db.from("songs").select("id,title,slug,is_released,meaning,live_one_liner,live_intro,bpm,musical_key,capo_fret,chord_shape,release_date").order("title"),
    db.from("show_prep_defaults").select("tasks").eq("id", true).maybeSingle(),
  ]);
  if (sets.error) return json({ error: `Setlists are unavailable: ${sets.error.message}` }, 500);
  if (songs.error) return json({ error: `Song catalog is unavailable: ${songs.error.message}` }, 500);
  const profiles = await db.from("song_targeting_profiles").select("song_id,recording_key,profile");
  const demos = await db.from("collab_demo_versions").select("id,song_id,version,storage_path,original_filename,notes,status");
  const allFiles: string[] = [];
  const walk = async (folder = "", depth = 0): Promise<void> => {
    if (depth > 4 || allFiles.length > 5000) return;
    const { data } = await db.storage.from("tracks").list(folder, { limit: 1000 });
    for (const item of data || []) {
      if (!item.name) continue;
      const path = folder ? `${folder}/${item.name}` : item.name;
      if (item.id) allFiles.push(path); else await walk(path, depth + 1);
    }
  };
  await walk();
  const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const catalog = (songs.data || []).map(song => {
    const matchingFiles = allFiles.filter(path => {
      const stem = path.split("/").pop()!.replace(/\.[^.]+$/, "");
      const base = norm(stem.replace(/[\s_-]*\(?((?:acoustic|instrumental|full)(?:\s+version)?)\)?$/i, ""));
      const direct = norm(stem);
      const songKeys = [norm(song.slug || ""), norm(song.title || "")];
      const baseKeys = songKeys.map(key => key.replace(/-(?:acoustic|instrumental|full)(?:-version)?$/, ""));
      return [...songKeys, ...baseKeys].some(key => key && (base === key || direct === key));
    });
    const isAcousticRecording = /acoustic/i.test(`${song.title || ""} ${song.slug || ""}`);
    const main = matchingFiles.find(path => isAcousticRecording ? /acoustic/i.test(path) : !/(?:acoustic|instrumental)/i.test(path)) || "";
    const instrumental = matchingFiles.find(path => /instrumental/i.test(path) && (isAcousticRecording ? /acoustic/i.test(path) : !/acoustic/i.test(path))) || "";
    const acoustic = matchingFiles.find(path => /acoustic/i.test(path)) || "";
    const songProfiles = (profiles.data || []).filter(row => row.song_id === song.id);
    const primaryProfile = songProfiles.find(row => row.recording_key === "primary")?.profile || {};
    return {
      ...song,
      coverArt: `/covers/${(song.title || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\?+$/, "").toUpperCase()}.webp`,
      oneLiner: song.meaning || "",
      fullAudioPath: main,
      instrumentalAudioPath: instrumental,
      recordings: [
        { key: "primary", label: "Primary", fullAudioPath: main, instrumentalAudioPath: instrumental, bpm: song.bpm, musical_key: song.musical_key, capo_fret: song.capo_fret, chord_shape: song.chord_shape, oneLiner: song.live_one_liner || "", liveIntro: song.live_intro || "" },
        ...(acoustic ? [{ key: "acoustic", label: "Acoustic", fullAudioPath: acoustic, instrumentalAudioPath: "", bpm: song.bpm, musical_key: song.musical_key, capo_fret: song.capo_fret, chord_shape: song.chord_shape, oneLiner: song.live_one_liner || "", liveIntro: song.live_intro || "" }] : []),
        ...songProfiles.filter(row => row.recording_key !== "primary").map(row => {
          const versionKey = norm(String(row.recording_key));
          const versionPath = matchingFiles.find(path => norm(path.split("/").pop()!.replace(/\.[^.]+$/, "")).includes(versionKey) && !/instrumental/i.test(path)) || "";
          const versionInstrumental = matchingFiles.find(path => norm(path.split("/").pop()!.replace(/\.[^.]+$/, "")).includes(versionKey) && /instrumental/i.test(path)) || "";
          return { key: row.recording_key, label: String((row.profile as any)?.recording_version || (row.profile as any)?.version_name || row.recording_key), fullAudioPath: versionPath, instrumentalAudioPath: versionInstrumental, bpm: (row.profile as any)?.bpm ?? song.bpm, musical_key: (row.profile as any)?.musical_key ?? song.musical_key, capo_fret: song.capo_fret, chord_shape: song.chord_shape, oneLiner: song.live_one_liner || "", liveIntro: song.live_intro || "" };
        }),
        ...(demos.data || []).filter(demo => demo.song_id === song.id).map(demo => ({ key: demo.id, label: `Version ${demo.version}${demo.notes ? ` · ${demo.notes}` : ""}`, fullAudioPath: demo.storage_path || "", instrumentalAudioPath: "", bpm: song.bpm, musical_key: song.musical_key, capo_fret: song.capo_fret, chord_shape: song.chord_shape, oneLiner: song.live_one_liner || "", liveIntro: song.live_intro || "" })),
      ],
      profile: primaryProfile,
    };
  });
  const savedDefaults = Array.isArray(defaults.data?.tasks) && defaults.data.tasks.length ? defaults.data.tasks : defaultTasks;
  return json({ sets: sets.data || [], catalog, defaults: savedDefaults });
}

export async function POST(request: Request) {
  const authorized = await access(); if (authorized.response) return authorized.response;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ error: "Invalid setlist request." }, 400);
  const db = getSupabaseAdmin();
  if (body.action === "save-defaults") {
    if (!Array.isArray(body.tasks)) return json({ error: "Checklist defaults must be a list." }, 400);
    const { error } = await db.from("show_prep_defaults").upsert({ id: true, tasks: body.tasks, updated_at: new Date().toISOString() }, { onConflict: "id" });
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true });
  }
  if (body.action === "delete") {
    const { error } = await db.from("show_setlists").delete().eq("id", body.id);
    return error ? json({ error: error.message }, 500) : json({ ok: true });
  }
  if (body.action === "disable-share") {
    const { error } = await db.from("show_setlists").update({ share_enabled: false, updated_at: new Date().toISOString() }).eq("id", body.id);
    return error ? json({ error: error.message }, 500) : json({ ok: true });
  }
  if (body.action === "enable-share") {
    const { error } = await db.from("show_setlists").update({ share_enabled: true, updated_at: new Date().toISOString() }).eq("id", body.id);
    return error ? json({ error: error.message }, 500) : json({ ok: true });
  }
  if (body.action !== "save" || !body.set || typeof body.set !== "object") return json({ error: "Invalid save request." }, 400);
  const value = body.set;
  const patch = {
    show_date: value.show_date || null, venue: String(value.venue || "").slice(0, 180), address: String(value.address || "").slice(0, 300),
    doors_time: String(value.doors_time || "").slice(0, 40), show_start_time: String(value.show_start_time || "").slice(0, 40), chxndler_set_time: String(value.chxndler_set_time || "").slice(0, 40),
    booking_confirmed: value.booking_confirmed === true, songs: Array.isArray(value.songs) ? value.songs : [], opening_intro: String(value.opening_intro || "").slice(0, 4000), closing_line: String(value.closing_line || "").slice(0, 1000),
    checklist: Array.isArray(value.checklist) ? value.checklist : [], source_notes: String(value.source_notes || "").slice(0, 4000), updated_at: new Date().toISOString(),
  };
  if (value.id) {
    const { data, error } = await db.from("show_setlists").update(patch).eq("id", value.id).select("*").single();
    return error ? json({ error: error.message }, 500) : json({ set: data });
  }
  const { data, error } = await db.from("show_setlists").insert(patch).select("*").single();
  return error ? json({ error: error.message }, 500) : json({ set: data });
}
