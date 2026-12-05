import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";
const allowedStatuses = ["not_contacted", "connected", "follow_up", "active", "do_not_contact"];
const allowedFields = ["first_name", "last_name", "display_name", "email", "phone", "venue", "note", "industry_category", "categories", "role_title", "contact_type", "website_url", "social_profiles", "relationship", "referred_by", "source_url", "verified_at", "outreach_eligible", "connection_status", "last_contacted_at", "follow_up_at", "site_profile_status"] as const;
const clean = (value: unknown, limit = 300) => typeof value === "string" ? value.trim().slice(0, limit) || null : null;

async function authorize() {
  const auth = await getApiUser();
  if (!auth) return { response: unauthorized() };
  if (!isAdminUser(auth.user)) return { response: forbidden() };
  return { response: null };
}

export async function GET(request: Request) {
  const access = await authorize();
  if (access.response) return access.response;
  const query = (new URL(request.url).searchParams.get("q") || "").trim().replace(/[%,()]/g, "");
  const db = getSupabaseAdmin();
  // Keep requests bounded and page through the entire personal contact list.
  const pageSize = 50;
  const contacts: Record<string, unknown>[] = [];
  for (let from = 0; ; from += pageSize) {
    let builder = db.from("marketing_contacts").select("id,first_name,last_name,display_name,email,phone,venue,note,industry_category,categories,role_title,contact_type,website_url,social_profiles,relationship,referred_by,source_url,verified_at,outreach_eligible,connection_status,last_contacted_at,follow_up_at,site_profile_status,created_at,updated_at").order("first_name", { ascending: true }).order("id", { ascending: true }).range(from, from + pageSize - 1);
    if (query) builder = builder.or(`first_name.ilike.%${query}%,last_name.ilike.%${query}%,email.ilike.%${query}%,phone.ilike.%${query}%,venue.ilike.%${query}%,industry_category.ilike.%${query}%,relationship.ilike.%${query}%,referred_by.ilike.%${query}%`);
    const { data, error } = await builder;
    if (error) return NextResponse.json({ error: "Unable to load industry connections. Apply the contacts migrations first." }, { status: 500 });
    contacts.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return NextResponse.json({ contacts });
}

export async function POST(request: Request) {
  const access = await authorize();
  if (access.response) return access.response;
  const body = await request.json();
  if (body.follow_up_at && (typeof body.follow_up_at !== "string" || Number.isNaN(Date.parse(body.follow_up_at)))) return NextResponse.json({ error: "Invalid follow-up date." }, { status: 400 });
  const followUp = body.follow_up_at ? new Date(body.follow_up_at).toISOString() : null;
  const row: Record<string, unknown> = {
    first_name: clean(body.first_name, 120), last_name: clean(body.last_name, 120),
    email: clean(body.email, 320), phone: clean(body.phone, 60), venue: clean(body.venue, 500),
    note: clean(body.note, 5000), industry_category: clean(body.industry_category, 120) || "Other",
    categories: Array.isArray(body.categories) ? [...new Set(body.categories.filter((value: unknown): value is string => typeof value === "string").map((value: string) => value.trim()).filter(Boolean))].slice(0, 30) : [clean(body.industry_category, 120) || "Other"],
    display_name: clean(body.display_name, 240), role_title: clean(body.role_title, 240), contact_type: clean(body.contact_type, 120), website_url: clean(body.website_url, 1000), social_profiles: body.social_profiles && typeof body.social_profiles === "object" && !Array.isArray(body.social_profiles) ? body.social_profiles : {},
    source_url: clean(body.source_url, 1000), verified_at: body.verified_at || null, outreach_eligible: body.outreach_eligible !== false,
    relationship: clean(body.relationship, 500), referred_by: clean(body.referred_by, 300),
    connection_status: allowedStatuses.includes(body.connection_status) ? body.connection_status : "not_contacted",
    follow_up_at: followUp,
  };
  if (typeof row.email === "string" && row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (typeof row.email === "string") row.email = row.email.toLowerCase();
  if (!row.first_name && !row.last_name && !row.email && !row.phone) return NextResponse.json({ error: "Enter a name, email, or phone number." }, { status: 400 });
  const db = getSupabaseAdmin();
  if (typeof row.email === "string" && row.email) {
    const { data: existing } = await db.from("marketing_contacts").select("id").ilike("email", row.email).limit(1).maybeSingle();
    if (existing) return NextResponse.json({ id: existing.id, existing: true });
  }
  const { data, error } = await db.from("marketing_contacts").insert(row).select("id").single();
  if (error) return NextResponse.json({ error: "Unable to save this contact." }, { status: 500 });
  return NextResponse.json({ id: data.id });
}

export async function PATCH(request: Request) {
  const access = await authorize();
  if (access.response) return access.response;
  const body = await request.json();
  const id = typeof body.id === "string" ? body.id : "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid contact." }, { status: 400 });
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const field of allowedFields) {
    if (!(field in body)) continue;
    if (field === "connection_status") {
      if (!allowedStatuses.includes(body[field])) return NextResponse.json({ error: "Invalid connection status." }, { status: 400 });
      update[field] = body[field];
    } else if (field === "categories") {
      if (!Array.isArray(body.categories)) return NextResponse.json({ error: "Contact categories must be a list." }, { status: 400 });
      update.categories = [...new Set(body.categories.filter((value: unknown): value is string => typeof value === "string").map((value: string) => value.trim()).filter(Boolean))].slice(0, 30);
    } else if (field === "social_profiles") {
      if (!body.social_profiles || typeof body.social_profiles !== "object" || Array.isArray(body.social_profiles)) return NextResponse.json({ error: "Social profiles must be an object." }, { status: 400 });
      update.social_profiles = body.social_profiles;
    } else if (field === "site_profile_status") {
      if (!["unknown", "has_profile", "no_profile"].includes(body[field])) return NextResponse.json({ error: "Invalid site profile status." }, { status: 400 });
      update[field] = body[field];
    } else if (field === "outreach_eligible") {
      if (typeof body[field] !== "boolean") return NextResponse.json({ error: "Outreach eligibility must be true or false." }, { status: 400 });
      update[field] = body[field];
    } else if (field === "verified_at") {
      const value = body[field];
      if (value !== null && value !== "" && (typeof value !== "string" || Number.isNaN(Date.parse(value)))) return NextResponse.json({ error: "Invalid verification date." }, { status: 400 });
      update[field] = value ? new Date(value).toISOString() : null;
    } else if (field === "last_contacted_at" || field === "follow_up_at") {
      const value = body[field];
      if (value !== null && value !== "" && (typeof value !== "string" || Number.isNaN(Date.parse(value)))) return NextResponse.json({ error: "Invalid date." }, { status: 400 });
      update[field] = value ? new Date(value).toISOString() : null;
    } else update[field] = clean(body[field], field === "note" ? 5000 : field === "venue" ? 500 : 500);
  }
  const { error } = await getSupabaseAdmin().from("marketing_contacts").update(update).eq("id", id);
  if (error) return NextResponse.json({ error: "Unable to update this contact." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const access = await authorize();
  if (access.response) return access.response;
  const body = await request.json().catch(() => ({}));
  const id = typeof body.id === "string" ? body.id : "";
  if (id.startsWith("phone-signup:")) {
    const signupId = id.slice("phone-signup:".length);
    if (!/^[0-9a-f-]{36}$/i.test(signupId)) return NextResponse.json({ error: "Invalid contact." }, { status: 400 });
    const { data, error } = await getSupabaseAdmin().from("phone_signups").delete().eq("id", signupId).select("id").maybeSingle();
    if (error) return NextResponse.json({ error: "Unable to remove this phone signup." }, { status: 500 });
    if (!data) return NextResponse.json({ error: "Contact not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid contact." }, { status: 400 });
  const { data, error } = await getSupabaseAdmin().from("marketing_contacts").delete().eq("id", id).select("id").maybeSingle();
  if (error) return NextResponse.json({ error: "Unable to delete this contact." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Contact not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
