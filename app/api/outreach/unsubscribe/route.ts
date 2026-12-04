import { NextResponse } from "next/server";
import { verifyOptOutToken } from "@/lib/outreachOptOut";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function page(token: string, result = "") {
  const status = result ? `<p role="status">${result}</p>` : `<p>Confirm that you no longer want to receive CHXNDLER outreach emails.</p><form method="post"><input type="hidden" name="token" value="${token}"><button type="submit">Opt out of outreach emails</button></form>`;
  return new NextResponse(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Outreach email preferences</title></head><body style="margin:0;background:#0B0B0E;color:#F5F3F6;font:16px Arial,sans-serif"><main style="max-width:520px;margin:12vh auto;padding:28px"><p style="color:#FD52AF;font-size:12px;letter-spacing:2px">THE HEARTVERSE</p><h1 style="font-size:24px">Email preferences</h1>${status}<style>button{background:#FD52AF;color:#09090C;border:0;border-radius:7px;padding:13px 18px;font-weight:bold;cursor:pointer}p{line-height:1.6;color:#c7c3ca}</style></main></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") || "";
  if (!verifyOptOutToken(token)) return page("", "This opt-out link is invalid or expired. Please reply to the email and ask to be removed.");
  return page(token);
}

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const token = String(form?.get("token") || "");
  const contactId = verifyOptOutToken(token);
  if (!contactId) return page("", "This opt-out link is invalid or expired. Please reply to the email and ask to be removed.");
  const result = await getSupabaseAdmin().from("marketing_contacts").update({ connection_status: "do_not_contact", updated_at: new Date().toISOString() }).eq("id", contactId).select("id").maybeSingle();
  if (result.error || !result.data) return page("", "We could not update your preferences. Please reply to the email and ask to be removed.");
  return page("", "You have been opted out of future outreach emails.");
}
