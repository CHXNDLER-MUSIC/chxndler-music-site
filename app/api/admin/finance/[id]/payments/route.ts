import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

async function gate() {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();
  return null;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await gate();
  if (denied) return denied;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Choose a valid expense." }, { status: 400 });
  const { data, error } = await getSupabaseAdmin().from("finance_purchase_instances").select("*").eq("finance_record_id", id).order("purchased_on", { ascending: false, nullsFirst: false });
  if (error) return NextResponse.json({ error: "Purchase history is unavailable. Apply the finance purchase instances migration, then refresh." }, { status: 503 });
  return NextResponse.json({ payments: data || [] });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await gate();
  if (denied) return denied;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Choose a valid expense." }, { status: 400 });
  const body = await request.json();
  const amount = Number(body.amount);
  const purchasedOn = body.purchased_on || null;
  const quantity = body.quantity === "" || body.quantity == null ? null : Number(body.quantity);
  if (!Number.isFinite(amount) || amount < 0 || Math.abs(Math.round(amount * 100) - amount * 100) > 1e-6) return NextResponse.json({ error: "Enter a valid purchase amount." }, { status: 400 });
  if (purchasedOn !== null && (typeof purchasedOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(purchasedOn))) return NextResponse.json({ error: "Enter a valid purchase date." }, { status: 400 });
  if (quantity !== null && (!Number.isInteger(quantity) || quantity < 0)) return NextResponse.json({ error: "Quantity must be a whole number of zero or more." }, { status: 400 });
  const db = getSupabaseAdmin();
  const { data: parent } = await db.from("finance_records").select("id,category").eq("id", id).maybeSingle();
  if (!parent) return NextResponse.json({ error: "This expense could not be found." }, { status: 404 });
  const { data, error } = await db.from("finance_purchase_instances").insert({ finance_record_id: id, amount, purchased_on: purchasedOn, quantity, notes: typeof body.notes === "string" ? body.notes.trim().slice(0, 1000) : "" }).select("*").single();
  if (error || !data) return NextResponse.json({ error: "Unable to save this purchase." }, { status: 500 });
  return NextResponse.json({ payment: data }, { status: 201 });
}
