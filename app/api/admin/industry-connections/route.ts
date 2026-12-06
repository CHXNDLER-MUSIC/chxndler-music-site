import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";
const allowedStatuses = ["not_contacted", "connected", "follow_up", "active", "do_not_contact"];
const allowedFields = ["first_name", "last_name", "display_name", "email", "phone", "venue", "note", "industry_category", "categories", "role_title", "contact_type", "website_url", "social_profiles", "curator_profile_url", "curator_public_links", "curator_social_handles", "curator_data_source", "curator_data_retrieved_at", "relationship", "referred_by", "source_url", "verified_at", "outreach_eligible", "connection_status", "last_contacted_at", "follow_up_at", "site_profile_status", "profile_image_url", "biography", "department", "location", "territory", "additional_emails", "preferred_contact_method", "submission_url", "responsibilities", "specializations", "genres_of_interest", "musical_preferences", "artists_supported", "companies_represented", "projects", "submission_requirements", "professional_affiliations", "career_history", "research_notes", "research_status", "research_confidence", "missing_information", "next_research_action", "company_id"] as const;
const clean = (value: unknown, limit = 300) => typeof value === "string" ? value.trim().slice(0, limit) || null : null;
const arrayFields = new Set(["categories", "additional_emails", "curator_public_links", "curator_social_handles", "responsibilities", "specializations", "genres_of_interest", "musical_preferences", "artists_supported", "companies_represented", "projects", "professional_affiliations", "career_history", "missing_information"]);
const researchStatuses = ["verified", "partially_verified", "needs_research", "unverified", "outdated"];
const validUrl = (value: unknown) => typeof value === "string" && /^https?:\/\//i.test(value);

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
    let builder = db.from("marketing_contacts").select("id,first_name,last_name,display_name,email,phone,venue,note,industry_category,categories,role_title,contact_type,website_url,social_profiles,curator_profile_url,curator_public_links,curator_social_handles,curator_data_source,curator_data_retrieved_at,relationship,referred_by,source_url,verified_at,outreach_eligible,connection_status,last_contacted_at,follow_up_at,site_profile_status,created_at,updated_at").order("first_name", { ascending: true }).order("id", { ascending: true }).range(from, from + pageSize - 1);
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
    display_name: clean(body.display_name, 240), role_title: clean(body.role_title, 240), contact_type: clean(body.contact_type, 120), website_url: clean(body.website_url, 1000), curator_profile_url: clean(body.curator_profile_url, 1000), curator_public_links: Array.isArray(body.curator_public_links) ? body.curator_public_links : [], curator_social_handles: Array.isArray(body.curator_social_handles) ? body.curator_social_handles : [], curator_data_source: clean(body.curator_data_source, 500), curator_data_retrieved_at: body.curator_data_retrieved_at || null, social_profiles: body.social_profiles && typeof body.social_profiles === "object" && !Array.isArray(body.social_profiles) ? body.social_profiles : {},
    source_url: clean(body.source_url, 1000), verified_at: body.verified_at || null,
    relationship: clean(body.relationship, 500), referred_by: clean(body.referred_by, 300),
    connection_status: allowedStatuses.includes(body.connection_status) ? body.connection_status : "not_contacted",
    follow_up_at: followUp,
    outreach_eligible: body.outreach_eligible === true && Boolean(body.verified_at && (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.email || "")) || validUrl(body.submission_url))),
    profile_image_url: clean(body.profile_image_url, 1000), biography: clean(body.biography, 6000), department: clean(body.department, 240),
    location: clean(body.location, 240), territory: clean(body.territory, 240),
    additional_emails: Array.isArray(body.additional_emails) ? [...new Set(body.additional_emails.filter((value: unknown): value is string => typeof value === "string").map((value: string) => value.trim().toLowerCase()).filter((value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)))] : [],
    preferred_contact_method: clean(body.preferred_contact_method, 100), submission_url: clean(body.submission_url, 1000),
    responsibilities: Array.isArray(body.responsibilities) ? body.responsibilities : [], specializations: Array.isArray(body.specializations) ? body.specializations : [],
    genres_of_interest: Array.isArray(body.genres_of_interest) ? body.genres_of_interest : [], musical_preferences: Array.isArray(body.musical_preferences) ? body.musical_preferences : [],
    artists_supported: Array.isArray(body.artists_supported) ? body.artists_supported : [], companies_represented: Array.isArray(body.companies_represented) ? body.companies_represented : [], projects: Array.isArray(body.projects) ? body.projects : [],
    submission_requirements: clean(body.submission_requirements, 3000), professional_affiliations: Array.isArray(body.professional_affiliations) ? body.professional_affiliations : [],
    career_history: Array.isArray(body.career_history) ? body.career_history : [], research_notes: clean(body.research_notes, 5000),
    research_status: researchStatuses.includes(body.research_status) ? body.research_status : "needs_research",
    research_confidence: body.research_confidence == null || body.research_confidence === "" ? null : Number(body.research_confidence),
    missing_information: Array.isArray(body.missing_information) ? body.missing_information : [], next_research_action: clean(body.next_research_action, 1000),
    company_id: typeof body.company_id === "string" && /^[0-9a-f-]{36}$/i.test(body.company_id) ? body.company_id : null,
  };
  if (typeof row.email === "string" && row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (typeof row.email === "string") row.email = row.email.toLowerCase();
  if (row.submission_url && !validUrl(row.submission_url)) return NextResponse.json({ error: "Enter a complete http:// or https:// submission URL." }, { status: 400 });
  if (typeof row.research_confidence === "number" && (!Number.isFinite(row.research_confidence) || row.research_confidence < 0 || row.research_confidence > 1)) return NextResponse.json({ error: "Research confidence must be between 0 and 1." }, { status: 400 });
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
    } else if (arrayFields.has(field)) {
      if (!Array.isArray(body[field])) return NextResponse.json({ error: `${field.replaceAll("_", " ")} must be a list.` }, { status: 400 });
      const cleaned = [...new Set(body[field].filter((value: unknown): value is string => typeof value === "string").map((value: string) => value.trim()).filter(Boolean))].slice(0, field === "categories" ? 30 : 100);
      if (field === "additional_emails" && cleaned.some((value: string) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))) return NextResponse.json({ error: "Additional emails must be valid addresses." }, { status: 400 });
      update[field] = field === "additional_emails" ? cleaned.map((value: string) => value.toLowerCase()) : cleaned;
    } else if (field === "social_profiles") {
      if (!body.social_profiles || typeof body.social_profiles !== "object" || Array.isArray(body.social_profiles)) return NextResponse.json({ error: "Social profiles must be an object." }, { status: 400 });
      update.social_profiles = body.social_profiles;
    } else if (field === "site_profile_status") {
      if (!["unknown", "has_profile", "no_profile"].includes(body[field])) return NextResponse.json({ error: "Invalid site profile status." }, { status: 400 });
      update[field] = body[field];
    } else if (field === "outreach_eligible") {
      if (typeof body[field] !== "boolean") return NextResponse.json({ error: "Outreach eligibility must be true or false." }, { status: 400 });
      update[field] = body[field];
    } else if (field === "research_status") {
      if (!researchStatuses.includes(body[field])) return NextResponse.json({ error: "Invalid research status." }, { status: 400 });
      update[field] = body[field];
    } else if (field === "research_confidence") {
      if (body[field] !== null && (!Number.isFinite(Number(body[field])) || Number(body[field]) < 0 || Number(body[field]) > 1)) return NextResponse.json({ error: "Research confidence must be between 0 and 1." }, { status: 400 });
      update[field] = body[field] === null || body[field] === "" ? null : Number(body[field]);
    } else if (field === "company_id") {
      if (body[field] !== null && (typeof body[field] !== "string" || !/^[0-9a-f-]{36}$/i.test(body[field]))) return NextResponse.json({ error: "Invalid company." }, { status: 400 });
      update[field] = body[field];
    } else if (field === "verified_at") {
      const value = body[field];
      if (value !== null && value !== "" && (typeof value !== "string" || Number.isNaN(Date.parse(value)))) return NextResponse.json({ error: "Invalid verification date." }, { status: 400 });
      update[field] = value ? new Date(value).toISOString() : null;
    } else if (field === "last_contacted_at" || field === "follow_up_at") {
      const value = body[field];
      if (value !== null && value !== "" && (typeof value !== "string" || Number.isNaN(Date.parse(value)))) return NextResponse.json({ error: "Invalid date." }, { status: 400 });
      update[field] = value ? new Date(value).toISOString() : null;
    } else {
      update[field] = clean(body[field], ["note", "research_notes", "biography"].includes(field) ? 6000 : ["venue", "submission_url", "website_url", "profile_image_url", "source_url"].includes(field) ? 1000 : 500);
      if (["submission_url", "website_url", "source_url", "profile_image_url"].includes(field) && update[field] && !validUrl(update[field])) return NextResponse.json({ error: `${field.replaceAll("_", " ")} must be an http:// or https:// URL.` }, { status: 400 });
    }
  }
  if (update.outreach_eligible === true) {
    const current = await getSupabaseAdmin().from("marketing_contacts").select("email,verified_at,submission_url").eq("id", id).maybeSingle();
    if (current.error || !current.data) return NextResponse.json({ error: "Contact could not be verified." }, { status: 404 });
    const candidate = { ...current.data, ...update };
    if (!candidate.verified_at || !(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate.email || "") || validUrl(candidate.submission_url))) return NextResponse.json({ error: "Verify a professional email or submission URL before enabling outreach." }, { status: 409 });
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
