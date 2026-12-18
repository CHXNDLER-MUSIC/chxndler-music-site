import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const validId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
async function gate() {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();
  return null;
}

// What a content row shows. The view adds the workflow status and the catalog song title.
const rowFields = "id,title,category,sub_category,media_type,media_url,song_id,song_name,canonical_song_title,recorded,edited,published,published_at,planned_date,planned_time,is_placeholder_date,legacy_date_time,workflow_status,music_video_project_id,content_order";

/** Every content item linked to a song, in the Content tab's order, for the Tasks tab. */
export async function GET() {
  const denied = await gate();
  if (denied) return denied;
  const db = getSupabaseAdmin();
  const items: unknown[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db.from("content_items_library").select(rowFields).not("song_id", "is", null)
      .order("source_row", { ascending: true }).order("content_order", { ascending: true }).order("id", { ascending: true }).range(offset, offset + pageSize - 1);
    if (error) return NextResponse.json({ error: "Unable to load song content." }, { status: 500 });
    items.push(...(data || []));
    if ((data || []).length < pageSize) break;
  }
  return NextResponse.json({ items });
}

export async function PATCH(request: Request) {
  const denied = await gate();
  if (denied) return denied;
  const body = await request.json();
  if (!validId(body.id)) return NextResponse.json({ error: "Invalid content item." }, { status: 400 });
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const field of ["recorded", "edited", "published"] as const) {
    if (field in body) {
      if (typeof body[field] !== "boolean") return NextResponse.json({ error: `Invalid ${field} value.` }, { status: 400 });
      update[field] = body[field];
      if (body[field] === true) {
        const dateField = field === "recorded" ? "recorded_at" : field === "edited" ? "edited_at" : "published_at";
        const { data: current } = await getSupabaseAdmin().from("content_items").select(dateField).eq("id", body.id).maybeSingle();
        if (current && !current[dateField]) update[dateField] = new Date().toISOString();
      }
    }
  }
  if ("planned_date" in body) {
    if (body.planned_date !== null && (typeof body.planned_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.planned_date))) return NextResponse.json({ error: "Invalid planned date." }, { status: 400 });
    update.planned_date = body.planned_date;
  }
  if ("content_order" in body) {
    if (!Number.isInteger(body.content_order) || body.content_order < 0 || body.content_order > 100000) return NextResponse.json({ error: "Invalid content order." }, { status: 400 });
    update.content_order = body.content_order;
  }
  if (Object.keys(update).length === 1) return NextResponse.json({ error: "No changes provided." }, { status: 400 });
  const db = getSupabaseAdmin();
  const { data, error } = await db.from("content_items").update(update).eq("id", body.id).select("id").maybeSingle();
  if (error || !data) return NextResponse.json({ error: "Unable to update this checklist item." }, { status: 500 });
  // The change is saved by now, so a failed re-read must not look like a failed save.
  const { data: item } = await db.from("content_items_library").select(rowFields).eq("id", body.id).maybeSingle();
  return NextResponse.json({ item: item || { id: body.id } });
}

export async function DELETE(request: Request) {
  const denied = await gate();
  if (denied) return denied;
  const id = new URL(request.url).searchParams.get("id");
  if (!validId(id)) return NextResponse.json({ error: "Invalid content item." }, { status: 400 });
  const { error } = await getSupabaseAdmin().from("content_items").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Unable to remove this checklist item." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
