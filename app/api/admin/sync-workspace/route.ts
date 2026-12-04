import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

async function gate() {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();
  return null;
}

export async function GET() {
  const denied = await gate(); if (denied) return denied;
  const db = getSupabaseAdmin();
  const [songs, ideas, opportunities, placements, contacts] = await Promise.all([
    db.from("songs").select("id,title,slug").order("title"),
    db.from("sync_ideas").select("*").order("song_title"),
    db.from("sync_opportunities").select("*").order("updated_at", { ascending: false }),
    db.from("sync_placements").select("*").order("placement_date", { ascending: false, nullsFirst: false }),
    db.from("marketing_contacts").select("id,first_name,last_name,email,venue,industry_category,connection_status").order("first_name"),
  ]);
  if (ideas.error || opportunities.error || placements.error) return NextResponse.json({ error: "Apply the sync ideas and workspace migrations before loading sync records." }, { status: 503 });
  const names = new Map((songs.data || []).map(song => [song.id, song.title]));
  return NextResponse.json({ songs: songs.data || [], contacts: contacts.data || [], ideas: (ideas.data || []).map(row => ({ ...row, song_title: names.get(row.song_id) || row.song_title })), opportunities: (opportunities.data || []).map(row => ({ ...row, song_title: names.get(row.song_id) || "" })), placements: (placements.data || []).map(row => ({ ...row, song_title: names.get(row.song_id) || "" })) });
}

const tables = { opportunity: "sync_opportunities", placement: "sync_placements" } as const;
const nullable = new Set(["deadline", "submitted_at", "follow_up_at", "placement_date", "song_id", "contact_id", "opportunity_url", "potential_fee", "fee"]);

export async function POST(request: Request) {
  const denied = await gate(); if (denied) return denied;
  const body = await request.json();
  if (body.kind === "idea") {
    const songId = typeof body.song_id === "string" && /^[0-9a-f-]{36}$/i.test(body.song_id) ? body.song_id : null;
    const title = typeof body.song_title === "string" ? body.song_title.trim().slice(0, 240) : "";
    if (!title) return NextResponse.json({ error: "Choose a song for this sync idea." }, { status: 400 });
    const row = { song_id: songId, song_title: title, reference_title: typeof body.reference_title === "string" ? body.reference_title.trim().slice(0, 300) : "", reference_type: typeof body.reference_type === "string" ? body.reference_type.trim().slice(0, 80) : "Film", core_emotion: typeof body.core_emotion === "string" ? body.core_emotion.trim().slice(0, 500) : "", big_category: typeof body.big_category === "string" ? body.big_category.trim().slice(0, 240) : "", movies: typeof body.movies === "string" ? body.movies.trim().slice(0, 3000) : "", tv_cartoons: typeof body.tv_cartoons === "string" ? body.tv_cartoons.trim().slice(0, 3000) : "", anime: typeof body.anime === "string" ? body.anime.trim().slice(0, 3000) : "", playlists: typeof body.playlists === "string" ? body.playlists.trim().slice(0, 3000) : "", text_hooks: typeof body.text_hooks === "string" ? body.text_hooks.trim().slice(0, 4000) : "", scenes_to_search: typeof body.scenes_to_search === "string" ? body.scenes_to_search.trim().slice(0, 4000) : "", notes: typeof body.notes === "string" ? body.notes.trim().slice(0, 6000) : "", is_favorite: body.is_favorite === true };
    const result = await getSupabaseAdmin().from("sync_ideas").insert(row).select("id").single();
    if (result.error) return NextResponse.json({ error: "Unable to save this sync idea." }, { status: 500 });
    return NextResponse.json({ id: result.data.id }, { status: 201 });
  }
  if (typeof body.kind !== "string" || !Object.hasOwn(tables, body.kind)) return NextResponse.json({ error: "Choose an opportunity or placement." }, { status: 400 });
  const kind = body.kind as keyof typeof tables;
  const allowed = kind === "opportunity"
    ? ["song_id", "contact_id", "opportunity_url", "project_name", "contact_name", "organization", "contact_email", "media_type", "deadline", "submitted_at", "status", "potential_fee", "follow_up_at", "notes"]
    : ["song_id", "project_name", "media_type", "usage_details", "territory", "term", "agreement_reference", "fee", "payment_status", "placement_date"];
  const row: Record<string, unknown> = {};
  for (const field of allowed) if (field in body) row[field] = body[field] === "" && nullable.has(field) ? null : body[field];
  if (typeof row.project_name !== "string" || !row.project_name.trim()) return NextResponse.json({ error: "Enter a project name." }, { status: 400 });
  row.project_name = String(row.project_name).trim().slice(0, 240);
  row.updated_at = new Date().toISOString();
  const { data, error } = await getSupabaseAdmin().from(tables[kind]).insert(row).select("id").single();
  if (error) return NextResponse.json({ error: "Unable to save this sync record." }, { status: 500 });
  return NextResponse.json({ id: data.id }, { status: 201 });
}

export async function PATCH(request: Request) {
  const denied = await gate(); if (denied) return denied;
  const body = await request.json();
  if (body.kind === "idea") {
    if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id)) return NextResponse.json({ error: "Choose a valid sync idea." }, { status: 400 });
    const allowed = ["song_id", "song_title", "reference_title", "reference_type", "core_emotion", "big_category", "movies", "tv_cartoons", "anime", "playlists", "text_hooks", "scenes_to_search", "notes", "status", "is_favorite"];
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    for (const field of allowed) if (field in body) update[field] = body[field] === "" && field === "song_id" ? null : body[field];
    if (typeof update.song_title === "string" && !update.song_title.trim()) return NextResponse.json({ error: "Song title is required." }, { status: 400 });
    if ("status" in update && !["IDEA", "REACHED OUT", "FOLLOWED UP", "ACCEPTED"].includes(String(update.status))) return NextResponse.json({ error: "Choose a valid sync idea status." }, { status: 400 });
    if ("is_favorite" in update && typeof update.is_favorite !== "boolean") return NextResponse.json({ error: "Favorite must be true or false." }, { status: 400 });
    const { error } = await getSupabaseAdmin().from("sync_ideas").update(update).eq("id", body.id);
    if (error) return NextResponse.json({ error: "Unable to update this sync idea." }, { status: 500 });
    return NextResponse.json({ ok: true });
  }
  if (typeof body.kind !== "string" || !Object.hasOwn(tables, body.kind) || typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id)) return NextResponse.json({ error: "Choose a valid sync record." }, { status: 400 });
  const kind = body.kind as keyof typeof tables;
  const allowed = kind === "opportunity"
    ? ["song_id", "contact_id", "opportunity_url", "project_name", "contact_name", "organization", "contact_email", "media_type", "deadline", "submitted_at", "status", "potential_fee", "follow_up_at", "notes"]
    : ["song_id", "project_name", "media_type", "usage_details", "territory", "term", "agreement_reference", "fee", "payment_status", "placement_date"];
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const field of allowed) if (field in body) update[field] = body[field] === "" && nullable.has(field) ? null : body[field];
  const { error } = await getSupabaseAdmin().from(tables[kind]).update(update).eq("id", body.id);
  if (error) return NextResponse.json({ error: "Unable to update this sync record." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
