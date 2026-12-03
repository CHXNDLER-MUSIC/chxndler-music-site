import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { agreementTypes, validateAgreement, type AgreementType } from "@/lib/collaborationAgreements";
import { canTransitionCollaborationStatus } from "@/lib/collaborationRules.mjs";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const payload = await request.json().catch(() => ({}));
  const refreshSentLink = payload?.refreshSentLink === true;

  const db = getSupabaseAdmin();
  const { data: row, error } = await db.from("collaboration_requests")
    .select("id,song_id,invite_id,authorized_person_id,status,agreement_status,agreement_type,agreement_terms,agreement_version,agreement_approved_at,agreement_approved_version,agreement_sent_at,agreement_access_token_hash,agreement_access_expires_at,agreement_access_version,agreement_template_id,agreement_template_version,agreement_path,collaborator_signed_at")
    .eq("id", id).maybeSingle();
  if (error) { console.error("[admin/collaboration-generate-link] lookup failed", { id, code: error.code, message: error.message }); return NextResponse.json({ error: "Unable to look up this collaboration request. Refresh the request and try again." }, { status: 500 }); }
  if (!row) return NextResponse.json({ error: `Request ${id} was not found in collaboration_requests. Refresh the list to confirm it is still available.` }, { status: 404 });
  if (row.agreement_status === "signed" || row.status === "signed") return NextResponse.json({ error: "This request already has a signed agreement." }, { status: 409 });
  if (["declined", "rejected", "canceled", "cancelled", "archived"].includes(String(row.status).toLowerCase()) || ["declined", "rejected", "canceled", "cancelled"].includes(String(row.agreement_status).toLowerCase())) return NextResponse.json({ error: "This request was declined or cancelled and cannot receive an agreement link." }, { status: 409 });
  const alreadySent = ["sent", "awaiting_signature", "offer_sent"].includes(String(row.agreement_status)) || !!row.agreement_sent_at;
  if (alreadySent && !refreshSentLink) return NextResponse.json({ error: "This agreement has already been sent. Use the refresh link action to create a replacement link." }, { status: 409 });
  if (refreshSentLink && (!row.agreement_sent_at || !["awaiting_signature", "offer_sent", "sent"].includes(String(row.agreement_status)) || row.collaborator_signed_at)) return NextResponse.json({ error: "A replacement link is available only while the collaborator has not signed the sent agreement." }, { status: 409 });
  if (!refreshSentLink && row.agreement_access_token_hash && row.agreement_access_version === row.agreement_version && row.agreement_access_expires_at && Date.parse(row.agreement_access_expires_at) > Date.now()) return NextResponse.json({ error: "A private link already exists for this agreement version." }, { status: 409 });
  if (!row.agreement_approved_at || row.agreement_approved_version !== row.agreement_version) return NextResponse.json({ error: "Approve the current agreement version before generating a link." }, { status: 409 });
  if (!row.agreement_type || !agreementTypes.some(type => type.value === row.agreement_type)) return NextResponse.json({ error: "Choose an agreement type and save the draft first." }, { status: 409 });
  const terms = (row.agreement_terms || {}) as Record<string, unknown>;
  const missing = validateAgreement(row.agreement_type as AgreementType, terms, true);
  if (missing.length) return NextResponse.json({ error: `Resolve required agreement terms first: ${missing.join(", ")}.` }, { status: 409 });
  if (!refreshSentLink && row.status !== "agreement_pending" && !canTransitionCollaborationStatus(row.status, "agreement_pending")) return NextResponse.json({ error: "Approve the collaboration request before generating a contract link." }, { status: 409 });

  const { data: snapshot, error: snapshotError } = await db.from("collaboration_agreement_versions")
    .select("id").eq("request_id", id).eq("version", row.agreement_version).maybeSingle();
  if (snapshotError) return NextResponse.json({ error: "Could not verify the approved agreement version." }, { status: 500 });
  if (!snapshot) {
    const inserted = await db.from("collaboration_agreement_versions").insert({
      request_id: id, song_id: row.song_id, invite_id: row.invite_id, authorized_person_id: row.authorized_person_id,
      agreement_type: row.agreement_type, version: row.agreement_version, agreement_status: "approved",
      structured_terms: terms, agreement_template_id: row.agreement_template_id,
      agreement_template_version: row.agreement_template_version, document_path: row.agreement_path,
      created_by: auth.user.email || null,
    });
    if (inserted.error) return NextResponse.json({ error: "Could not save the approved agreement version." }, { status: 500 });
  }

  const accessToken = randomBytes(32).toString("base64url");
  const accessTokenHash = createHash("sha256").update(accessToken).digest("hex");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  let linkUpdate = db.from("collaboration_requests").update({
    agreement_access_token_hash: accessTokenHash,
    agreement_access_expires_at: expiresAt,
    agreement_access_version: row.agreement_version,
    updated_at: new Date().toISOString(),
  }).eq("id", id).eq("agreement_version", row.agreement_version)
    .eq("agreement_approved_version", row.agreement_version);
  linkUpdate = row.agreement_access_token_hash ? linkUpdate.eq("agreement_access_token_hash", row.agreement_access_token_hash) : linkUpdate.is("agreement_access_token_hash", null);
  if (refreshSentLink) linkUpdate = linkUpdate.eq("agreement_sent_at", row.agreement_sent_at).is("collaborator_signed_at", null);
  const update = await linkUpdate.select("id").maybeSingle();
  if (update.error || !update.data) return NextResponse.json({ error: "The agreement changed while creating the private link. Refresh and try again." }, { status: 409 });

  await db.from("collaboration_request_events").insert({ request_id: id, event: refreshSentLink ? "agreement_link_refreshed" : "agreement_link_generated", details: { actor: auth.user.email, version: row.agreement_version, expires_at: expiresAt, sent: !!row.agreement_sent_at, previous_link_revoked: refreshSentLink } });
  const requestOrigin = new URL(request.url).origin;
  const isLocalOrigin = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(requestOrigin).hostname);
  const base = isLocalOrigin ? requestOrigin : (process.env.NEXT_PUBLIC_SITE_URL || "https://chxndler.world").replace(/\/$/, "");
  return NextResponse.json({ ok: true, version: row.agreement_version, agreement_status: row.agreement_status, expiresAt, reviewUrl: `${base}/collab/agreement/${accessToken}` });
}
