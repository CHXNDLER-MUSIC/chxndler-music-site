import { createHash, randomBytes } from "node:crypto";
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
  const [contacts, songs] = await Promise.all([
    db.from("marketing_contacts").select("id,first_name,last_name,display_name,email,phone,venue,industry_category,categories,role_title,relationship,connection_status,last_contacted_at,follow_up_at,website_url,source_url,verified_at,outreach_eligible,company_id,sync_organization,sync_research,musical_preferences,genres_of_interest,artists_supported,specializations,submission_requirements,research_notes,research_confidence,research_status,biography").or("industry_category.eq.Sync,categories.cs.{Sync},sync_organization.not.is.null,sync_research.not.is.null").order("first_name").limit(5000),
    db.from("songs").select("id,title,slug,genre,sub_genre,sub_genre_2,meaning,is_released,release_date,spotify_url,apple_music_url,bpm,metadata_provenance").order("title").limit(2000),
  ]);
  if (contacts.error || songs.error) return NextResponse.json({ error: "Contacts and songs could not be loaded." }, { status: 500 });
  const [productions, links, pitches, catalog, syncOpportunities, opportunityContacts, legacyOutreach, placements, companies] = await Promise.all([
    db.from("sync_productions").select("*").order("title").limit(5000),
    db.from("sync_production_contacts").select("*"),
    db.from("sync_pitches").select("id,pitch_type,contact_id,production_id,sync_opportunity_id,title,message,status,sent_at,reply,follow_up_at,private_token,updated_at,sync_productions(title,production_type),marketing_contacts(first_name,last_name,email,venue),sync_pitch_songs(song_id,songs(id,title,slug,genre)),sync_pitch_responses(id,song_id,sender_name,sender_email,message,created_at)").order("updated_at", { ascending: false }).limit(1000),
    db.from("sync_catalog_songs").select("song_id,display_order,note,songs(id,title,slug,genre,meaning,is_released)").order("display_order"),
    db.from("sync_opportunities").select("id,contact_id,project_name,organization,contact_name,contact_email,media_type,status,submitted_at,follow_up_at,opportunity_url,notes,song_id,potential_fee,opportunity_type,opportunity_stage,submission_method,submission_guidelines,musical_preferences,research_sources,season,artwork_url,production_genre,network,studio,expected_release_date,music_lock_date,deadline,created_at,updated_at").order("updated_at", { ascending: false }).limit(5000),
    db.from("sync_opportunity_contacts").select("*") ,
    db.from("outreach_records").select("id,contact_id,sync_opportunity_id,song_id,song_title,contact_name,contact_email,organization,target_name,project_type,opportunity_url,category,status,sent_at,last_contacted_at,follow_up_at,pitch,email_subject,result,notes,updated_at").eq("record_type", "opportunity").ilike("category", "%sync%").order("updated_at", { ascending: false }).limit(5000),
    db.from("sync_placements").select("id,song_id,project_name,media_type,usage_details,territory,term,agreement_reference,placement_date,created_at").order("placement_date", { ascending: false, nullsFirst: false }).limit(2000),
    db.from("industry_companies").select("id,name,website_url,linkedin_url,industry,description,source_url,verification_status,verified_at").limit(5000),
  ]);
  const result = [contacts, songs, productions, links, pitches, catalog, syncOpportunities, opportunityContacts, legacyOutreach, placements, companies].find(item => item.error);
  const schemaReady = !result;
  const companyById = new Map((companies.data || []).map(company => [company.id, company]));
  const contactRows = (contacts.data || []).map(contact => ({ ...contact, company: contact.company_id ? companyById.get(contact.company_id) || null : null }));
  return NextResponse.json({ contacts: contactRows, songs: songs.data || [], productions: productions.data || [], productionContacts: links.data || [], pitches: pitches.data || [], catalog: catalog.data || [], syncOpportunities: syncOpportunities.data || [], opportunityContacts: opportunityContacts.data || [], legacyOutreach: legacyOutreach.data || [], placements: placements.data || [], schemaReady }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const denied = await gate(); if (denied) return denied;
  const body = await request.json();
  const db = getSupabaseAdmin();
  if (body.action === "save-opportunity") {
    const title = typeof body.project_name === "string" ? body.project_name.trim().slice(0, 240) : "";
    if (!title) return NextResponse.json({ error: "Enter an opportunity name." }, { status: 400 });
    const type = body.opportunity_type === "catalog" ? "catalog" : body.opportunity_type === "project" ? "project" : null;
    const contacts = [...new Set((Array.isArray(body.contact_ids) ? body.contact_ids : []).filter((id: unknown) => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)))];
    let existing: any = null;
    const normalizedOpportunityUrl = validUrl(body.opportunity_url);
    if (!body.id && normalizedOpportunityUrl) {
      const match = await db.from("sync_opportunities").select("id").eq("opportunity_url", normalizedOpportunityUrl).limit(1).maybeSingle();
      if (match.error) return NextResponse.json({ error: "Opportunity could not be checked for duplicates." }, { status: 500 });
      existing = match.data;
    }
    if (!body.id && !existing) {
      const match = await db.from("sync_opportunities").select("id").ilike("project_name", title).ilike("organization", clean(body.organization, 240) || "").limit(1).maybeSingle();
      if (!match.error) existing = match.data;
    }
    const id = body.id || existing?.id;
    const row = { project_name: title, organization: clean(body.organization, 240) || "", media_type: clean(body.media_type, 80) || "", opportunity_type: type, opportunity_stage: clean(body.opportunity_stage, 80), status: clean(body.status, 80) || "Researching", opportunity_url: normalizedOpportunityUrl || "", submission_method: clean(body.submission_method, 80), submission_guidelines: clean(body.submission_guidelines, 5000), ...(Object.hasOwn(body,"artwork_url")?{artwork_url:validUrl(body.artwork_url)}:{}), ...(Object.hasOwn(body,"contact_email")?{contact_email:clean(body.contact_email,320)}:{}), ...(Object.hasOwn(body,"deadline")?{deadline:body.deadline||null}:{}), ...(Object.hasOwn(body,"potential_fee")?{potential_fee:clean(body.potential_fee,120)}:{}), ...(Object.hasOwn(body, "musical_preferences") ? { musical_preferences: body.musical_preferences && typeof body.musical_preferences === "object" ? body.musical_preferences : null } : {}), ...(Array.isArray(body.research_sources) ? { research_sources: body.research_sources } : {}), ...Object.fromEntries(["season","production_genre","network","studio","expected_release_date","music_lock_date"].filter(key=>Object.hasOwn(body,key)).map(key=>[key,body[key] || null])), notes: clean(body.notes, 10000) || "", follow_up_at: clean(body.follow_up_at, 30), updated_at: new Date().toISOString(), ...(contacts.length ? { contact_id: contacts[0] } : { contact_id: null }) };
    const saved = id ? await db.from("sync_opportunities").update(row).eq("id", id).select("id").single() : await db.from("sync_opportunities").insert(row).select("id").single();
    if (saved.error) return NextResponse.json({ error: "Opportunity could not be saved." }, { status: 500 });
    if (Array.isArray(body.contact_ids)) {
      const removed = await db.from("sync_opportunity_contacts").delete().eq("opportunity_id", saved.data.id);
      if (removed.error) return NextResponse.json({ error: "Opportunity saved, but contact links could not be updated." }, { status: 500 });
      if (contacts.length) { const linked = await db.from("sync_opportunity_contacts").insert(contacts.map((contact_id: string) => ({ opportunity_id: saved.data.id, contact_id }))); if (linked.error) return NextResponse.json({ error: "Opportunity saved, but contact links could not be saved." }, { status: 500 }); }
    }
    return NextResponse.json({ id: saved.data.id, updated: Boolean(id) });
  }
  if (body.action === "save-production") {
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 240) : "";
    if (!title) return NextResponse.json({ error: "Enter a production title." }, { status: 400 });
    const row = { title, production_type: clean(body.production_type, 80), organization: clean(body.organization, 240), source_url: validUrl(body.source_url), external_id: clean(body.external_id, 240), ...(Object.hasOwn(body, "description") ? { description: clean(body.description, 4000) } : {}), ...(Object.hasOwn(body,"artwork_url")?{artwork_url:validUrl(body.artwork_url)}:{}), ...(Array.isArray(body.soundtrack_references) ? { soundtrack_references: body.soundtrack_references } : {}), ...(Object.hasOwn(body, "research_notes") ? { research_notes: clean(body.research_notes, 5000) } : {}), opportunity_stage: clean(body.opportunity_stage, 80), submission_method: clean(body.submission_method, 80), submission_guidelines: clean(body.submission_guidelines, 5000), ...(Object.hasOwn(body, "musical_preferences") ? { musical_preferences: body.musical_preferences && typeof body.musical_preferences === "object" ? body.musical_preferences : null } : {}), ...(Array.isArray(body.research_sources) ? { research_sources: body.research_sources } : {}), ...Object.fromEntries(["season","production_genre","network","studio","expected_release_date","music_lock_date"].filter(key=>Object.hasOwn(body,key)).map(key=>[key,body[key] || null])), updated_at: new Date().toISOString() };
    let productionId = body.id;
    if (!productionId && row.external_id) { const match = await db.from("sync_productions").select("id").eq("external_id", row.external_id).maybeSingle(); productionId = match.data?.id; }
    if (!productionId && row.source_url) { const match = await db.from("sync_productions").select("id").eq("source_url", row.source_url).maybeSingle(); productionId = match.data?.id; }
    const saved = productionId ? await db.from("sync_productions").update(row).eq("id", productionId).select("id").single() : await db.from("sync_productions").insert(row).select("id").single();
    if (saved.error) return NextResponse.json({ error: "Production could not be saved." }, { status: 500 });
    if (Array.isArray(body.contact_ids)) {
      await db.from("sync_production_contacts").delete().eq("production_id", saved.data.id);
      const ids = [...new Set(body.contact_ids.filter((id: unknown) => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)))];
      if (ids.length) { const linked = await db.from("sync_production_contacts").insert(ids.map((contact_id: string) => ({ production_id: saved.data.id, contact_id }))); if (linked.error) return NextResponse.json({ error: "Production saved, but contact links could not be saved." }, { status: 500 }); }
    }
    return NextResponse.json({ id: saved.data.id });
  }
  if (body.action === "save-catalog") {
    if (body.rights_confirmed !== true) return NextResponse.json({ error: "Confirm that every selected song has been checked for rights and licensing eligibility." }, { status: 400 });
    const ids = [...new Set((Array.isArray(body.song_ids) ? body.song_ids : []).filter((id: unknown) => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)))];
    const existing = await db.from("sync_catalog_songs").select("song_id,note");
    const existingById = new Map((existing.data || []).map(item => [item.song_id, item.note || ""]));
    const existingIds = new Set(existingById.keys());
    const remove = [...existingIds].filter(id => !ids.includes(id));
    if (remove.length) { const removed = await db.from("sync_catalog_songs").delete().in("song_id", remove); if (removed.error) return NextResponse.json({ error: "Catalog could not be updated." }, { status: 500 }); }
    const today = new Date().toISOString().slice(0,10);
    const rows = ids.map((song_id, display_order) => { const note = existingById.get(song_id) || ""; const attestation = `Rights reviewed ${today}`; return { song_id, display_order, note: /rights reviewed/i.test(note) ? note : [note, attestation].filter(Boolean).join("\n") }; });
    if (rows.length) { const inserted = await db.from("sync_catalog_songs").upsert(rows, { onConflict: "song_id" }); if (inserted.error) return NextResponse.json({ error: "Catalog could not be updated." }, { status: 500 }); }
    return NextResponse.json({ ok: true });
  }
  if (!['project','catalog'].includes(body.pitch_type) || typeof body.contact_id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.contact_id)) return NextResponse.json({ error: "Choose a contact and pitch type." }, { status: 400 });
  const songIds = [...new Set((Array.isArray(body.song_ids) ? body.song_ids : []).filter((id: unknown) => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)))];
  const opportunityId = typeof body.sync_opportunity_id === "string" && /^[0-9a-f-]{36}$/i.test(body.sync_opportunity_id) ? body.sync_opportunity_id : null;
  if (body.pitch_type === "project" && ((!body.production_id && !opportunityId) || !songIds.length)) return NextResponse.json({ error: "Project pitches require an opportunity and at least one song." }, { status: 400 });
  if (body.pitch_type === "catalog" && !songIds.length) return NextResponse.json({ error: "Choose at least one song for this catalog pitch." }, { status: 400 });
  if (!songIds.length) return NextResponse.json({ error: "Select at least one rights-cleared song." }, { status: 400 });
  const eligible = await db.from("sync_catalog_songs").select("song_id,note").in("song_id", songIds);
  if (eligible.error || (eligible.data || []).length !== songIds.length || (eligible.data || []).some(row => !/rights reviewed/i.test(row.note || ""))) return NextResponse.json({ error: "Only songs with a documented rights review in the sync-ready catalog can be shared. Review song rights and licensing eligibility before approving the catalog." }, { status: 400 });
  const contact = await db.from("marketing_contacts").select("id").eq("id", body.contact_id).maybeSingle();
  if (!contact.data) return NextResponse.json({ error: "Contact was not found." }, { status: 400 });
  const token = randomBytes(32).toString("base64url");
  const saved = await db.from("sync_pitches").insert({ pitch_type: body.pitch_type, contact_id: body.contact_id, production_id: body.pitch_type === "project" ? body.production_id || null : null, sync_opportunity_id: opportunityId, title: clean(body.title, 240) || (body.pitch_type === "catalog" ? "CHXNDLER Sync Catalog" : "Project pitch"), message: clean(body.message, 5000), private_token: token, private_token_hash: createHash("sha256").update(token).digest("hex") }).select("id").single();
  if (saved.error) return NextResponse.json({ error: "Pitch could not be created." }, { status: 500 });
  const linked = await db.from("sync_pitch_songs").insert(songIds.map(song_id => ({ pitch_id: saved.data.id, song_id })));
  if (linked.error) { await db.from("sync_pitches").delete().eq("id", saved.data.id); return NextResponse.json({ error: "Pitch songs could not be saved." }, { status: 500 }); }
  if (body.pitch_type === "project" && body.production_id) {
    const association = await db.from("sync_production_contacts").upsert({ production_id: body.production_id, contact_id: body.contact_id, relationship: "Pitch contact" }, { onConflict: "production_id,contact_id", ignoreDuplicates: true });
    if (association.error) { await db.from("sync_pitches").delete().eq("id", saved.data.id); return NextResponse.json({ error: "Production contact association could not be saved." }, { status: 500 }); }
  }
  if (opportunityId) {
    const association = await db.from("sync_opportunity_contacts").upsert({ opportunity_id: opportunityId, contact_id: body.contact_id, relationship: "Pitch contact" }, { onConflict: "opportunity_id,contact_id", ignoreDuplicates: true });
    if (association.error) { await db.from("sync_pitches").delete().eq("id", saved.data.id); return NextResponse.json({ error: "Opportunity contact association could not be saved." }, { status: 500 }); }
  }
  const origin = new URL(request.url).origin;
  return NextResponse.json({ id: saved.data.id, private_url: `${origin}/sync-pitch/${token}`, token }, { status: 201 });
}

export async function PATCH(request: Request) {
  const denied = await gate(); if (denied) return denied;
  const body = await request.json();
  if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id)) return NextResponse.json({ error: "Choose a valid pitch." }, { status: 400 });
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const field of ["message", "title", "reply", "follow_up_at", "status"]) if (field in body) update[field] = body[field] === "" ? null : body[field];
  if (update.status && !["Draft","Sent","Replied","Follow-up","Licensed","Declined","Closed"].includes(String(update.status))) return NextResponse.json({ error: "Choose a valid pitch status." }, { status: 400 });
  if (body.mark_sent === true) { update.status = "Sent"; update.sent_at = body.sent_at || new Date().toISOString(); }
  if (Array.isArray(body.song_ids)) {
    const ids = [...new Set(body.song_ids.filter((id: unknown) => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)))];
    await getSupabaseAdmin().from("sync_pitch_songs").delete().eq("pitch_id", body.id);
    if (ids.length) { const songs = await getSupabaseAdmin().from("sync_pitch_songs").insert(ids.map(song_id => ({ pitch_id: body.id, song_id }))); if (songs.error) return NextResponse.json({ error: "Selected songs could not be updated." }, { status: 500 }); }
  }
  const saved = await getSupabaseAdmin().from("sync_pitches").update(update).eq("id", body.id);
  if (saved.error) return NextResponse.json({ error: "Pitch could not be updated." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

function clean(value: unknown, max: number) { return typeof value === "string" ? value.trim().slice(0, max) || null : null; }
function validUrl(value: unknown) { if (typeof value !== "string" || !value.trim()) return null; try { const url = new URL(value); return ["http:","https:"].includes(url.protocol) ? url.toString().slice(0, 2000) : null; } catch { return null; } }
