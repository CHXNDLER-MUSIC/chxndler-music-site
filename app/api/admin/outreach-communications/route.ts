import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

async function gate() {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();
  return null;
}

export async function GET(request: Request) {
  const denied = await gate(); if (denied) return denied;
  const id = new URL(request.url).searchParams.get("opportunity");
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Choose an opportunity." }, { status: 400 });
  const db = getSupabaseAdmin();
  const [history, activity] = await Promise.all([
    db.from("outreach_communications").select("id,channel,occurred_at,summary").eq("outreach_record_id", id).order("occurred_at", { ascending: false }),
    db.from("playlist_outreach_activity").select("id,event_type,happened_at,details").eq("outreach_record_id", id).order("happened_at", { ascending: false }),
  ]);
  const error = history.error || activity.error;
  if (error) return NextResponse.json({ error: "Unable to load communication history. Apply the outreach workflow migration first." }, { status: 503 });
  const labels: Record<string, string> = { invitation_created: "Private invitation created", invitation_viewed: "Invitation viewed", playback_started: "Song played", recipient_response: "Recipient replied", manual_response: "Response manually logged", pitch_sent: "Initial pitch sent", follow_up_sent: "Follow-up sent", manual_outreach: "External outreach logged", status_changed: "Status changed" };
  const events = (activity.data || []).map((row: any) => ({ id: row.id, channel: "activity", occurred_at: row.happened_at, summary: `${labels[row.event_type] || row.event_type}${row.details?.from || row.details?.to ? ` · ${row.details.from || "—"} → ${row.details.to || "—"}` : ""}${row.details?.response ? ` · ${row.details.response}` : ""}${row.details?.summary ? `\n${row.details.summary}` : ""}${row.details?.message ? `\n${row.details.message}` : ""}`, event_type: row.event_type }));
  return NextResponse.json({ communications: [...(history.data || []).map(row => ({ ...row, event_type: null })), ...events].sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at)) });
}

export async function POST(request: Request) {
  const denied = await gate(); if (denied) return denied;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid communication entry." }, { status: 400 }); }
  const id = typeof body.opportunityId === "string" ? body.opportunityId : "";
  const requestedChannel = typeof body.channel === "string" ? body.channel : "";
  const channel = requestedChannel === "response" ? "note" : requestedChannel;
  const summary = typeof body.summary === "string" ? body.summary.trim().slice(0, 4000) : "";
  const occurredAt = typeof body.occurredAt === "string" ? new Date(body.occurredAt) : new Date();
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["email", "dm", "call", "meeting", "note", "response"].includes(requestedChannel) || Number.isNaN(occurredAt.getTime())) return NextResponse.json({ error: "Choose a valid channel and date." }, { status: 400 });
  const db = getSupabaseAdmin();
  const { data: record, error: recordError } = await db.from("outreach_records").select("contact_id,status").eq("id", id).maybeSingle();
  if (recordError || !record) return NextResponse.json({ error: "Opportunity not found." }, { status: 404 });
  const { data, error } = await db.from("outreach_communications").insert({ outreach_record_id: id, channel, occurred_at: occurredAt.toISOString(), summary }).select("id,channel,occurred_at,summary").single();
  if (error) return NextResponse.json({ error: "Unable to save communication history." }, { status: 500 });
  if (requestedChannel === "response") {
    await db.from("outreach_records").update({ status: "In Discussion", updated_at: new Date().toISOString() }).eq("id", id).in("status", ["Sent", "Contacted"]);
    await db.from("playlist_outreach_activity").insert({ opportunity_id: null, outreach_record_id: id, event_type: "manual_response", details: { summary } });
    return NextResponse.json({ communication: data }, { status: 201 });
  }
  if (channel !== "note") {
    const patch: Record<string, unknown> = { sent_at: occurredAt.toISOString().slice(0, 10), last_contacted_at: occurredAt.toISOString(), updated_at: new Date().toISOString() };
    if (!record.status || record.status === "Planned") patch.status = "Sent";
    const { data: current } = await db.from("outreach_records").select("follow_up_at").eq("id", id).maybeSingle();
    if (!current?.follow_up_at && (!record.status || record.status === "Planned")) patch.follow_up_at = new Date(new Date(occurredAt).getTime() + 7 * 86400000).toISOString().slice(0, 10);
    await db.from("outreach_records").update(patch).eq("id", id);
    if (record.contact_id) {
      await db.from("marketing_contacts").update({ last_contacted_at: occurredAt.toISOString(), updated_at: new Date().toISOString() }).eq("id", record.contact_id);
    }
    await db.from("playlist_outreach_activity").insert({ opportunity_id: null, outreach_record_id: id, event_type: "manual_outreach", details: { channel, summary } });
  }
  return NextResponse.json({ communication: data }, { status: 201 });
}
