import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getCardImageFilename } from "@/lib/supabaseCardUrl";
import { syncCardTaskWithSteps } from "@/lib/chxndlerCardTask";
import { CARD_COLUMNS, CARD_COPY_TASK_KEY, CARD_ELEMENTS, findCardRow, isCardCopyComplete, nextCopyTaskStatus, toChxndlerCard, type CardCopyTask, type CardRow } from "@/lib/chxndlerCard";

export const runtime = "nodejs";

const textLimits = { oneLiner: 500, power1Name: 80, power1Description: 500, power2Name: 80, power2Description: 500 } as const;
type TextField = keyof typeof textLimits;

/** Saves a song's card, creating it if needed, then updates its card copy task. */
export async function PUT(request: Request) {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();

  const body = await request.json().catch(() => null);
  if (!body || typeof body.songId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.songId)) return NextResponse.json({ error: "Invalid song." }, { status: 400 });
  if (!CARD_ELEMENTS.includes(body.element)) return NextResponse.json({ error: "Choose an element." }, { status: 400 });
  const text = {} as Record<TextField, string>;
  for (const [field, limit] of Object.entries(textLimits) as Array<[TextField, number]>) {
    const value = typeof body[field] === "string" ? body[field].trim() : null;
    if (value === null || value.length > limit) return NextResponse.json({ error: `Card text is missing or too long (limit ${limit} characters).` }, { status: 400 });
    text[field] = value;
  }

  const db = getSupabaseAdmin();
  const [{ data: song, error: songError }, { data: rows, error: cardsError }] = await Promise.all([
    db.from("songs").select("id,title,element").eq("id", body.songId).maybeSingle(),
    db.from("cards").select(CARD_COLUMNS),
  ]);
  if (songError || cardsError) return NextResponse.json({ error: "Unable to load this card." }, { status: 503 });
  if (!song) return NextResponse.json({ error: "Song not found." }, { status: 404 });

  const existing = findCardRow(rows as CardRow[], song.title);
  const values = {
    element: body.element, description: text.oneLiner || null,
    power_1_name: text.power1Name || null, power_1_description: text.power1Description || null,
    power_2_name: text.power2Name || null, power_2_description: text.power2Description || null,
  };
  // New cards use the catalog's standard pricing and stay unreleased.
  const query = existing
    ? db.from("cards").update(values).eq("id", existing.id)
    : db.from("cards").insert({
        ...values, card_name: song.title, rarity: "COMMON", artwork_url: `/cards/${getCardImageFilename(song.title)}`, is_released: false,
        price_heartcoins: 5, physical_price_heartcoins: 20, cost_physical_heartcoins: 20,
      });
  const { data: saved, error: saveError } = await query.select(CARD_COLUMNS).single();
  if (saveError || !saved) return NextResponse.json({ error: "Unable to save this card." }, { status: 500 });
  const card = toChxndlerCard(saved as CardRow);

  const warnings: string[] = [];
  // Songs and cards each store the element; keep them matching.
  if (song.element !== body.element) {
    const { error } = await db.from("songs").update({ element: body.element }).eq("id", song.id);
    if (error) warnings.push("the song's element could not be updated");
  }

  const { data: task, error: taskError } = await db.from("admin_tasks").select("id,status,parent_task_id").eq("song_id", song.id).eq("song_workflow_key", CARD_COPY_TASK_KEY).limit(1).maybeSingle();
  let copyTask = task && { id: task.id, status: task.status };
  let cardTask: CardCopyTask | null = null;
  if (taskError) warnings.push("the card task could not be updated");
  else if (task) {
    const status = nextCopyTaskStatus(task.status, isCardCopyComplete(toChxndlerCard(existing)), isCardCopyComplete(card));
    if (status) {
      const { error } = await db.from("admin_tasks").update({ status, updated_at: new Date().toISOString() }).eq("id", task.id);
      if (error) warnings.push("the card task could not be updated");
      else {
        copyTask = { id: task.id, status };
        const synced = await syncCardTaskWithSteps(db, { parentTaskId: task.parent_task_id, from: task.status, to: status });
        cardTask = synced.changed;
        if (synced.failed) warnings.push("the main card task could not be updated");
      }
    }
  }
  return NextResponse.json({ card, copyTask, cardTask, warning: warnings.length ? `Card saved, but ${warnings.join(" and ")}. Check it in Tasks.` : "" });
}
