import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";
const bucket = "finance-receipts";
const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

async function gate() {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();
  return null;
}

const uuidPattern = /^[0-9a-f-]{36}$/i;
// Receipts for a single payment live under this prefix inside the expense's receipt_paths.
const paymentPrefix = (recordId: string, paymentId: string) => `${recordId}/payments/${paymentId}/`;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await gate();
  if (denied) return denied;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Choose a valid expense." }, { status: 400 });
  const paymentId = new URL(request.url).searchParams.get("paymentId");
  if (paymentId !== null && !uuidPattern.test(paymentId)) return NextResponse.json({ error: "Choose a valid payment." }, { status: 400 });
  const db = getSupabaseAdmin();
  const { data: record, error } = await db.from("finance_records").select("receipt_paths").eq("id", id).maybeSingle();
  if (error || !record) return NextResponse.json({ error: "This expense could not be found." }, { status: 404 });
  const allPaths = Array.isArray(record.receipt_paths) ? record.receipt_paths as string[] : [];
  const paths = paymentId ? allPaths.filter(path => path.startsWith(paymentPrefix(id, paymentId))) : allPaths;
  const receipts = await Promise.all(paths.map(async path => {
    const { data } = await db.storage.from(bucket).createSignedUrl(path, 60 * 10, { download: path.split("/").at(-1) || "receipt" });
    return data?.signedUrl ? { path, url: data.signedUrl } : null;
  }));
  return NextResponse.json({ receipts: receipts.filter(Boolean) });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await gate();
  if (denied) return denied;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Choose a valid expense." }, { status: 400 });
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a receipt file." }, { status: 400 });
  if (!allowedTypes.has(file.type)) return NextResponse.json({ error: "Receipts must be PDF, JPG, PNG, or WebP files." }, { status: 400 });
  const paymentId = form.get("paymentId");
  if (paymentId !== null && (typeof paymentId !== "string" || !uuidPattern.test(paymentId))) return NextResponse.json({ error: "Choose a valid payment." }, { status: 400 });
  if (file.size < 1 || file.size > 10 * 1024 * 1024) return NextResponse.json({ error: "Receipt files must be 10 MB or smaller." }, { status: 400 });

  const db = getSupabaseAdmin();
  const { data: record, error: readError } = await db.from("finance_records").select("receipt_paths").eq("id", id).maybeSingle();
  if (readError || !record) return NextResponse.json({ error: "This expense could not be found." }, { status: 404 });
  if (paymentId) {
    const { data: payment, error: paymentError } = await db.from("finance_purchase_instances").select("id").eq("id", paymentId).eq("finance_record_id", id).maybeSingle();
    if (paymentError || !payment) return NextResponse.json({ error: "This payment could not be found." }, { status: 404 });
  }
  const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-100) || "receipt";
  const path = `${paymentId ? paymentPrefix(id, paymentId) : `${id}/`}${crypto.randomUUID()}-${safeName}`;
  const { error: uploadError } = await db.storage.from(bucket).upload(path, new Uint8Array(await file.arrayBuffer()), { contentType: file.type, upsert: false });
  if (uploadError) return NextResponse.json({ error: "Unable to upload the receipt. Apply the finance receipts migration and try again." }, { status: 503 });
  const paths = Array.isArray(record.receipt_paths) ? record.receipt_paths as string[] : [];
  const receiptPaths = [...paths, path];
  const { data: updated, error: updateError } = await db.from("finance_records").update({ receipt_paths: receiptPaths, updated_at: new Date().toISOString() }).eq("id", id).select("*").single();
  if (updateError || !updated) {
    await db.storage.from(bucket).remove([path]);
    return NextResponse.json({ error: "Unable to attach the receipt to this expense." }, { status: 500 });
  }
  const { data: signed } = await db.storage.from(bucket).createSignedUrl(path, 60 * 10, { download: safeName });
  return NextResponse.json({ record: updated, receipt: signed?.signedUrl ? { path, url: signed.signedUrl } : null }, { status: 201 });
}
