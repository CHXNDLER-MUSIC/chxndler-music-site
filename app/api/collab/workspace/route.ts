import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized } from "@/lib/apiAuth";
import { getCollabInviteSession } from "@/lib/collabAccess";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { sendResendEmail } from "@/lib/resendEmail";
import { canReleaseConditionalRoyalty } from "@/lib/collaborationRules.mjs";
import { songCoverPath } from "@/lib/songCover";

export const dynamic = "force-dynamic";
const BUCKET = "collaboration-workspace";
const AGREEMENT_BUCKET = "collaboration-agreements";
const ADMIN_EMAIL = process.env.COLLAB_NOTIFICATION_EMAIL || process.env.ADMIN_EMAIL || "info@chxndler-music.com";
const audioTypes = new Set(["audio/mpeg", "audio/wav", "audio/x-wav", "audio/mp4", "audio/m4a", "audio/x-m4a", "audio/aac"]);
const text = (value: unknown, max = 5000) => typeof value === "string" ? value.trim().slice(0, max) : "";
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]!));
const baseUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "https://chxndler.world").replace(/\/$/, "");

async function notify(row: any, title: string, message: string, to = row.email, key?: string) {
  if (!to) return;
  const song = Array.isArray(row.songs) ? row.songs[0] : row.songs;
  const songTitle = row.song_title || song?.title || "your collaboration";
  const url = `${baseUrl()}/collab/workspace?requestId=${encodeURIComponent(row.id)}`;
  await sendResendEmail({ to, subject: `${title} · ${songTitle}`, text: `${message}\n\nSong: ${songTitle}\nOpen your secure collaboration workspace: ${url}\n\nCHXNDLER`, html: `<div style="background:#09090c;color:#fff;padding:28px;font:15px/1.6 Arial"><h1 style="color:#FD52AF">${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p><p><b>Song:</b> ${escapeHtml(songTitle)}</p><a style="display:inline-block;background:#FD52AF;color:#09090c;padding:11px 16px;text-decoration:none;font-weight:bold" href="${escapeHtml(url)}">Open collaboration workspace</a></div>`, idempotencyKey: key });
}

async function access(requestId: string, admin: boolean) {
  const db = getSupabaseAdmin();
  const fields = "id,song_id,invite_id,artist_name,email,status,agreement_status,agreement_terms,agreement_type,agreement_version,signed_agreement_path,signed_agreement_version,master_royalty,workspace_status,delivery_deadline_override,songs(title,slug,is_released)";
  const inviteFields = `${fields},authorized_person_id,collaboration_invites(id,revoked_at,expires_at)`;
  let result = await db.from("collaboration_requests").select(admin ? fields : inviteFields).eq("id", requestId).maybeSingle();
  // Older deployments have invite sessions but predate authorized-person
  // access. Keep invite-linked workspaces usable there; admin access does not
  // need this optional column at all.
  if (!admin && result.error?.message.includes("authorized_person_id")) {
    result = await db.from("collaboration_requests").select(`${fields},collaboration_invites(id,revoked_at,expires_at)`).eq("id", requestId).maybeSingle();
  }
  const { data: row, error } = result;
  if (error || !row) return { db, row: null, role: null as null | "admin" | "collaborator", error };
  if (admin) return { db, row, role: "admin" as const, error: null };
  const invite = await getCollabInviteSession();
  const active = Array.isArray(row.collaboration_invites) ? row.collaboration_invites[0] : row.collaboration_invites;
  const validInvite = invite?.source === "invite" && invite.id === row.invite_id && !!active && !active.revoked_at && (!active.expires_at || Date.parse(active.expires_at) > Date.now());
  const validPerson = invite?.source === "authorized_person" && invite.id === row.authorized_person_id;
  if (!validInvite && !validPerson) return { db, row: null, role: null, error: new Error("Access denied") };
  return { db, row, role: "collaborator" as const, error: null };
}

async function resolveRequest(request: Request, admin: boolean, suppliedId?: string) {
  const id = suppliedId || new URL(request.url).searchParams.get("requestId") || "";
  if (id) return access(id, admin);
  if (admin) return { db: getSupabaseAdmin(), row: null, role: "admin" as const, error: null };
  const invite = await getCollabInviteSession();
  if (!invite) return { db: getSupabaseAdmin(), row: null, role: null, error: new Error("Access denied") };
  const db = getSupabaseAdmin();
  const column = invite.source === "invite" ? "invite_id" : "authorized_person_id";
  const { data: rows } = await db.from("collaboration_requests").select("id").eq(column, invite.id).order("submitted_at", { ascending: false }).limit(1);
  return rows?.[0] ? access(rows[0].id, false) : { db, row: null, role: null, error: null };
}

async function log(db: any, requestId: string, actorRole: string, actor: string, event: string, details: Record<string, unknown> = {}) {
  await db.from("collab_workspace_activity").insert({ request_id: requestId, actor_role: actorRole, actor_name: actor, event_type: event, details });
}

export async function GET(request: Request) {
  const auth = await getApiUser();
  const admin = !!auth && isAdminUser(auth.user);
  const ctx = await resolveRequest(request, admin);
  if (!ctx.row || !ctx.role) return NextResponse.json({ error: ctx.error ? "This collaboration workspace is unavailable." : "No collaboration request is linked to this invitation." }, { status: ctx.error ? 403 : 404 });
  const tab = new URL(request.url).searchParams.get("tab") || "creative";
  if (ctx.row.workspace_status === "terminated" && ctx.role === "collaborator" && tab !== "agreement") return NextResponse.json({ error: "Creative workspace access ended with this collaboration." }, { status: 410 });
  const db = ctx.db, row = ctx.row;
  if (row.workspace_status === "terminated" && ctx.role === "collaborator" && tab === "agreement") {
    const [{ data: signed }, { data: history }] = await Promise.all([
      row.signed_agreement_path ? db.storage.from(AGREEMENT_BUCKET).createSignedUrl(row.signed_agreement_path, 60 * 5, { download: `CHXNDLER-Collaboration-Agreement-v${row.signed_agreement_version || row.agreement_version}.pdf` }) : Promise.resolve({ data: null }),
      db.from("collab_workspace_activity").select("id,actor_role,actor_name,event_type,details,created_at").eq("request_id", row.id).eq("event_type", "agreement_terminated").order("created_at", { ascending: false }),
    ]);
    const song = Array.isArray(row.songs) ? row.songs[0] : row.songs;
    const currentDeadline = row.delivery_deadline_override || row.agreement_terms?.delivery_deadline || null;
    return NextResponse.json({ workspace: { id: row.id, song_id: row.song_id, song_title: song?.title || "Collaboration", artwork_url: songCoverPath(song?.slug || "", song?.title || "Collaboration"), artist_name: row.artist_name, role: ctx.role, status: "terminated", agreement_status: row.agreement_status, deadline: currentDeadline, overdue: false }, demos: [], contributions: [], feedback: [], activity: history || [], extensions: [], agreement: { type: row.agreement_type, status: row.agreement_status, version: row.agreement_version, terms: row.agreement_terms || {}, signed_agreement_url: signed?.signedUrl || null } });
  }
  const [{ data: allDemos, error: demoError }, { data: contributions }, { data: activities }, { data: extensions }] = await Promise.all([
    ctx.role === "admin"
      ? db.from("collab_demo_versions").select("id,song_id,version,storage_path,original_filename,mime_type,file_size,notes,status,allow_download,uploaded_by,uploaded_at,shared_at,draft_resolution_selections").eq("song_id", row.song_id).order("version", { ascending: false })
      : db.from("collab_demo_versions").select("id,song_id,version,storage_path,original_filename,mime_type,file_size,notes,status,allow_download,uploaded_by,uploaded_at,shared_at,collab_demo_shares!inner(request_id)").eq("song_id", row.song_id).eq("status", "shared").eq("collab_demo_shares.request_id", row.id).order("version", { ascending: false }),
    db.from("collab_contribution_versions").select("id,version,storage_path,original_filename,mime_type,file_size,notes,uploaded_by_role,uploaded_by,review_status,review_instructions,reviewed_by,reviewed_at,created_at").eq("request_id", row.id).order("version", { ascending: false }),
    db.from("collab_workspace_activity").select("id,actor_role,actor_name,event_type,details,created_at").eq("request_id", row.id).order("created_at", { ascending: false }).limit(100),
    db.from("collab_deadline_extensions").select("id,previous_deadline,proposed_deadline,reason,status,proposed_by,responded_at,created_at").eq("request_id", row.id).order("created_at", { ascending: false }),
  ]);
  if (demoError) return NextResponse.json({ error: "Workspace tables are not available. Apply the collaboration workspace migration." }, { status: 503 });
  const demos = await Promise.all((allDemos || []).map(async (demo: any) => {
    const [{ data: signed }, { data: shares }, { data: feedback }] = await Promise.all([
      db.storage.from(BUCKET).createSignedUrl(demo.storage_path, 60 * 10),
      db.from("collab_demo_shares").select("request_id").eq("demo_version_id", demo.id),
      db.from("collab_feedback").select("id,status,category,scope,start_seconds,end_seconds").eq("request_id", row.id).eq("demo_version_id", demo.id),
    ]);
    return { ...demo, allow_download: false, audio_url: signed?.signedUrl || null, download_url: null, shared_request_ids: (shares || []).map((item: any) => item.request_id), feedback_counts: { open: (feedback || []).filter((item: any) => item.status === "open").length, resolved: (feedback || []).filter((item: any) => item.status === "resolved").length } };
  }));
  const contributionRows = await Promise.all((contributions || []).map(async (item: any) => {
    const [{ data: signed }, { data: download }] = await Promise.all([
      db.storage.from(BUCKET).createSignedUrl(item.storage_path, 60 * 10),
      db.storage.from(BUCKET).createSignedUrl(item.storage_path, 60 * 10, { download: item.original_filename }),
    ]);
    return { ...item, file_url: signed?.signedUrl || null, download_url: download?.signedUrl || null };
  }));
  const { data: sharedFiles } = await db.from("collab_shared_files").select("id,storage_path,original_filename,mime_type,file_size,description,uploaded_by_role,uploaded_by,created_at").eq("request_id", row.id).order("created_at", { ascending: false });
  const sharedFileRows = await Promise.all((sharedFiles || []).map(async (item: any) => {
    const { data: signed } = await db.storage.from(BUCKET).createSignedUrl(item.storage_path, 60 * 10);
    return { ...item, file_url: signed?.signedUrl || null };
  }));
  const selectedVersion = new URL(request.url).searchParams.get("version") || demos[0]?.id;
  const visibleDemoIds = demos.map((demo: any) => demo.id);
  const feedbackRequestIds = ctx.role === "admin"
    ? ((await db.from("collaboration_requests").select("id").eq("song_id", row.song_id).in("status", ["approved", "agreement_pending", "signed", "in_progress", "completed"]).or("workspace_status.is.null,workspace_status.neq.terminated")).data || []).map((item: any) => item.id)
    : [row.id];
  const [{ data: feedback }, { data: revisionItems }, agreement] = await Promise.all([
    visibleDemoIds.length && feedbackRequestIds.length ? db.from("collab_feedback").select("*,collab_feedback_replies(*),collab_demo_versions(version)").in("request_id", feedbackRequestIds).in("demo_version_id", visibleDemoIds).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    visibleDemoIds.length ? (() => { let query = db.from("collab_demo_revision_items").select("id,demo_version_id,feedback_id,change_description,revision_start_seconds,revision_end_seconds,collab_feedback!inner(id,request_id,comment,category,scope,start_seconds,end_seconds,demo_version_id),collab_demo_versions!inner(version)").in("demo_version_id", visibleDemoIds); if (ctx.role !== "admin") query = query.eq("collab_feedback.request_id", row.id); return query; })() : Promise.resolve({ data: [] }),
    tab === "agreement" ? (async () => {
      const { data: signed } = row.signed_agreement_path ? await db.storage.from(AGREEMENT_BUCKET).createSignedUrl(row.signed_agreement_path, 60 * 5, { download: `CHXNDLER-Collaboration-Agreement-v${row.signed_agreement_version || row.agreement_version}.pdf` }) : { data: null };
      return { type: row.agreement_type, status: row.agreement_status, version: row.agreement_version, terms: row.agreement_terms || {}, signed_agreement_url: signed?.signedUrl || null };
    })() : Promise.resolve(undefined),
  ]);
  const currentDeadline = row.delivery_deadline_override || row.agreement_terms?.delivery_deadline || null;
  const derivedStatus = row.workspace_status || (row.agreement_status === "awaiting_signature" ? "awaiting_signature" : row.status === "completed" ? "completed" : row.status === "signed" || row.status === "in_progress" ? "in_progress" : "awaiting_review");
  const song = Array.isArray(row.songs) ? row.songs[0] : row.songs;
  const { data: collaborators } = ctx.role === "admin" ? await db.from("collaboration_requests").select("id,artist_name,email,workspace_status").eq("song_id", row.song_id).in("status", ["approved", "agreement_pending", "signed", "in_progress", "completed"]).or("workspace_status.is.null,workspace_status.neq.terminated").order("submitted_at", { ascending: true }) : { data: null };
  return NextResponse.json({ workspace: { id: row.id, song_id: row.song_id, song_title: song?.title || "Collaboration", artwork_url: songCoverPath(song?.slug || "", song?.title || "Collaboration"), artist_name: row.artist_name, collaborator_email: ctx.role === "admin" ? row.email : undefined, role: ctx.role, status: derivedStatus, agreement_status: row.agreement_status, deadline: currentDeadline, overdue: currentDeadline ? currentDeadline < new Date().toISOString().slice(0, 10) : false }, demos, contributions: contributionRows, shared_files: sharedFileRows, feedback: feedback || [], revision_items: revisionItems || [], activity: activities || [], extensions: extensions || [], ...(collaborators ? { collaborators } : {}), ...(agreement ? { agreement } : {}) });
}

export async function POST(request: Request) {
  const auth = await getApiUser();
  const admin = !!auth && isAdminUser(auth.user);
  const contentType = request.headers.get("content-type") || "";
  const form = contentType.includes("multipart/form-data") ? await request.formData() : null;
  const body = form ? Object.fromEntries(form.entries()) : await request.json().catch(() => ({}));
  const requestId = text(body.requestId, 80);
  const ctx = await resolveRequest(request, admin, requestId);
  if (!ctx.row || !ctx.role) return NextResponse.json({ error: "This collaboration workspace is unavailable." }, { status: 403 });
  const { db, row, role } = ctx;
  if (row.workspace_status === "terminated") return NextResponse.json({ error: "This collaboration has ended." }, { status: 410 });
  const actor = role === "admin" ? auth?.user.email || "CHXNDLER" : row.artist_name;
  const action = text(body.action, 60);
  const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
  try {
    if (action === "reserve-demo-upload") {
      if (role !== "admin") return fail("Only CHXNDLER can upload demos.", 403);
      const filename = text(body.filename, 240), mime = text(body.mimeType, 80), size = Number(body.fileSize);
      if (!filename || !audioTypes.has(mime) || !Number.isSafeInteger(size) || size < 1 || size > 150 * 1024 * 1024) return fail("Choose an MP3, WAV, or M4A file under 150 MB.");
      const { data: reserved, error } = await db.rpc("reserve_collab_demo_version", { p_song_id: row.song_id, p_original_filename: filename, p_mime_type: mime, p_file_size: size, p_notes: text(body.notes, 1000), p_uploaded_by: actor, p_allow_download: false });
      const demo = reserved?.[0];
      if (error || !demo) return fail("Could not reserve a demo version. Apply the workspace migration first.", 503);
      const signed = await db.storage.from(BUCKET).createSignedUploadUrl(demo.storage_path);
      if (signed.error || !signed.data) return fail("Could not create a secure upload URL.", 500);
      return NextResponse.json({ id: demo.id, version: demo.version, path: demo.storage_path, token: signed.data.token });
    }
    if (action === "finish-demo-upload") {
      if (role !== "admin") return fail("Only CHXNDLER can share demos.", 403);
      const demoId = text(body.demoId, 80);
      const { data: demo } = await db.from("collab_demo_versions").select("id,song_id,version,storage_path,status,file_size").eq("id", demoId).eq("song_id", row.song_id).maybeSingle();
      if (!demo) return fail("Demo version not found.", 404);
      const parts = demo.storage_path.split("/"), folder = parts.slice(0, -1).join("/"), filename = parts.at(-1) || "";
      let uploaded = false;
      for (let attempt = 0; attempt < 8; attempt++) {
        const { data: objects } = await db.storage.from(BUCKET).list(folder, { search: filename, limit: 10 });
        if (objects?.some((object: any) => object.name === filename && Number(object.metadata?.size || 0) === Number(demo.file_size))) { uploaded = true; break; }
        if (attempt < 7) await new Promise(resolve => setTimeout(resolve, 300));
      }
      if (!uploaded) return fail("The audio transfer did not finish correctly. Please retry the upload.", 409);
      const shareNow = body.shareNow === true;
      if (shareNow) {
        const ids = Array.isArray(body.requestIds) ? body.requestIds.filter((id: unknown) => typeof id === "string") : [row.id];
        const { data: targets } = await db.from("collaboration_requests").select("id,invite_id,email,artist_name,songs(title)").in("id", ids).eq("song_id", row.song_id).in("status", ["approved", "agreement_pending", "signed", "in_progress", "completed"]).or("workspace_status.is.null,workspace_status.neq.terminated");
        if (!targets?.length) return fail("Select at least one approved collaborator for sharing.");
        const { data: published, error: publishError } = await db.rpc("publish_collab_demo_version", { p_demo_id: demo.id, p_request_ids: targets.map((target: any) => target.id), p_resolutions: [], p_actor: actor });
        if (publishError) return fail("Upload finished, but sharing could not be completed. Your draft is safe; try sharing again.", 500);
        for (const target of targets) {
          if (!published?.already_shared) await log(db, target.id, "admin", actor, "demo_shared", { version: demo.version });
          try { await notify(target, `${row.song_title || "Song"} — Version ${demo.version} is ready`, `${actor} shared a new version. Listen and continue the discussion in your workspace.`, target.email, `collab-demo-${demo.id}-${target.id}`); } catch {}
        }
      } else await log(db, row.id, "admin", actor, "demo_uploaded_draft", { version: demo.version });
      return NextResponse.json({ ok: true, id: demo.id, version: demo.version });
    }
    if (action === "save-draft-checklist") {
      if (role !== "admin") return fail("Only CHXNDLER can edit a private draft.", 403);
      const demoId = text(body.demoId, 80);
      const selections = Array.isArray(body.resolutions) ? body.resolutions.filter((item: any) => item && typeof item.feedbackId === "string").map((item: any) => ({ feedback_id: text(item.feedbackId, 80), description: text(item.description, 1000), start_seconds: item.startSeconds == null ? null : Number(item.startSeconds), end_seconds: item.endSeconds == null ? null : Number(item.endSeconds) })) : [];
      const { error } = await db.from("collab_demo_versions").update({ draft_resolution_selections: selections }).eq("id", demoId).eq("song_id", row.song_id).eq("status", "draft");
      if (error) return fail("Draft checklist could not be saved. Apply the studio workspace migration.", 503);
      return NextResponse.json({ ok: true });
    }
    if (action === "reserve-contribution-upload") {
      if (role !== "collaborator") return fail("Only the collaborator can submit contribution files.", 403);
      const filename = text(body.filename, 240), mime = text(body.mimeType || "application/octet-stream", 120), size = Number(body.fileSize);
      if (!filename || !Number.isSafeInteger(size) || size < 1 || size > 150 * 1024 * 1024) return fail("Choose a file under 150 MB.");
      const { data: reserved, error } = await db.rpc("reserve_collab_contribution_version", { p_request_id: row.id, p_original_filename: filename, p_mime_type: mime, p_file_size: size, p_notes: text(body.notes, 2000), p_uploaded_by: actor });
      const contribution = reserved?.[0];
      if (error || !contribution) return fail("Could not reserve a contribution version. Apply the workspace migration first.", 503);
      const signed = await db.storage.from(BUCKET).createSignedUploadUrl(contribution.storage_path);
      if (signed.error || !signed.data) return fail("Could not create a secure upload URL.", 500);
      return NextResponse.json({ id: contribution.id, version: contribution.version, path: contribution.storage_path, token: signed.data.token });
    }
    if (action === "finish-contribution-upload") {
      if (role !== "collaborator") return fail("Only the collaborator can submit contribution files.", 403);
      const contributionId = text(body.contributionId, 80);
      const { data: contribution } = await db.from("collab_contribution_versions").select("id,version,storage_path").eq("id", contributionId).eq("request_id", row.id).maybeSingle();
      if (!contribution) return fail("Contribution version not found.", 404);
      const parts = contribution.storage_path.split("/"), folder = parts.slice(0, -1).join("/"), filename = parts.at(-1) || "";
      const { data: objects } = await db.storage.from(BUCKET).list(folder, { search: filename, limit: 10 });
      if (!objects?.some((object: any) => object.name === filename)) return fail("The file upload is not complete yet.", 409);
      await db.from("collaboration_requests").update({ workspace_status: "awaiting_review", updated_at: new Date().toISOString() }).eq("id", row.id);
      await log(db, row.id, role, actor, "contribution_submitted", { version: contribution.version });
      try { await notify(row, "Contribution submitted", `${actor} submitted contribution V${contribution.version} for review.`, ADMIN_EMAIL, `collab-contribution-${contribution.id}`); } catch {}
      return NextResponse.json({ ok: true, version: contribution.version });
    }
    if (action === "upload-supporting-file") {
      if (!form) return fail("Choose a file to upload.");
      const file = form.get("file");
      if (!(file instanceof File) || !file.size || file.size > 150 * 1024 * 1024) return fail("Choose a file under 150 MB.");
      const id = crypto.randomUUID(), filename = file.name.slice(0, 240), mime = file.type || "application/octet-stream";
      const safeName = filename.replace(/[\\/\0-\x1f]/g, "_");
      const path = `files/${row.id}/${id}/${safeName}`;
      const { error: uploadError } = await db.storage.from(BUCKET).upload(path, new Uint8Array(await file.arrayBuffer()), { contentType: mime, upsert: false });
      if (uploadError) return fail(uploadError.message || "The file could not be uploaded.", 500);
      const { error } = await db.from("collab_shared_files").insert({ id, request_id: row.id, storage_path: path, original_filename: filename, mime_type: mime, file_size: file.size, description: text(form.get("description"), 1000), uploaded_by_role: role, uploaded_by: actor });
      if (error) return fail("The file uploaded, but could not be added to Files.", 500);
      await log(db, row.id, role, actor, "supporting_file_shared", { file_id: id, filename });
      const recipient = role === "admin" ? row.email : ADMIN_EMAIL;
      try { await notify(row, "A supporting file was shared", `${actor} shared ${filename} in your collaboration workspace.`, recipient, `collab-file-${id}`); } catch {}
      return NextResponse.json({ ok: true, id });
    }
    if (action === "reserve-supporting-file") {
      const filename = text(body.filename, 240), mime = text(body.mimeType || "application/octet-stream", 160), size = Number(body.fileSize);
      if (!filename || !Number.isSafeInteger(size) || size < 1 || size > 150 * 1024 * 1024) return fail("Choose a file under 150 MB.");
      const id = crypto.randomUUID(), safeName = filename.replace(/[\\/\0-\x1f]/g, "_");
      const path = `files/${row.id}/${id}/${safeName}`;
      const signed = await db.storage.from(BUCKET).createSignedUploadUrl(path);
      if (signed.error || !signed.data) return fail("Could not create a secure upload URL.", 500);
      return NextResponse.json({ id, path, token: signed.data.token, mimeType: mime, fileSize: size, filename });
    }
    if (action === "finish-supporting-file") {
      const path = text(body.path, 500), id = text(body.id, 80), filename = text(body.filename, 240), mime = text(body.mimeType, 160) || "application/octet-stream", size = Number(body.fileSize);
      if (!path.startsWith(`files/${row.id}/`) || !filename || !Number.isSafeInteger(size) || size < 1) return fail("Supporting file details are invalid.");
      const parts = path.split("/"), folder = parts.slice(0, -1).join("/"), objectName = parts.at(-1) || "";
      const { data: objects } = await db.storage.from(BUCKET).list(folder, { search: objectName, limit: 5 });
      if (!objects?.some((object: any) => object.name === objectName && Number(object.metadata?.size || size) === size)) return fail("The file upload is not complete yet.", 409);
      const { error } = await db.from("collab_shared_files").insert({ id, request_id: row.id, storage_path: path, original_filename: filename, mime_type: mime, file_size: size, description: text(body.description, 1000), uploaded_by_role: role, uploaded_by: actor });
      if (error) return fail("The file uploaded, but could not be added to Files.", 500);
      await log(db, row.id, role, actor, "supporting_file_shared", { file_id: id, filename });
      const recipient = role === "admin" ? row.email : ADMIN_EMAIL;
      try { await notify(row, "A supporting file was shared", `${actor} shared ${filename} in your collaboration workspace.`, recipient, `collab-file-${id}`); } catch {}
      return NextResponse.json({ ok: true, id });
    }
    if (action === "upload-demo") {
      if (role !== "admin" || !form) return fail("Only CHXNDLER can upload demos.", 403);
      const file = form.get("file");
      if (!(file instanceof File) || !file.size || file.size > 150 * 1024 * 1024) return fail("Choose an audio file under 150 MB.");
      const mime = file.type || (file.name.toLowerCase().endsWith(".mp3") ? "audio/mpeg" : file.name.toLowerCase().endsWith(".wav") ? "audio/wav" : file.name.toLowerCase().endsWith(".m4a") ? "audio/mp4" : "");
      if (!audioTypes.has(mime)) return fail("Upload an MP3, WAV, or M4A audio file.");
      const shared = String(form.get("shareNow")) === "true";
      const { data: reserved, error: reserveError } = await db.rpc("reserve_collab_demo_version", { p_song_id: row.song_id, p_original_filename: file.name.slice(0, 240), p_mime_type: mime, p_file_size: file.size, p_notes: text(form.get("notes"), 1000), p_uploaded_by: actor, p_allow_download: false });
      if (reserveError || !reserved?.[0]) return fail("Could not reserve a demo version number. Apply the workspace migration first.", 503);
      const demo = reserved[0];
      const bytes = new Uint8Array(await file.arrayBuffer());
      const upload = await db.storage.from(BUCKET).upload(demo.storage_path, bytes, { contentType: mime, upsert: false });
      if (upload.error) return fail("Audio upload failed. The reserved version number remains unused.", 500);
      const selectedIds = text(form.get("requestIds"), 5000).split(",").filter(id => /^[0-9a-f-]{36}$/i.test(id));
      if (shared) {
        const targetIds = [...new Set(selectedIds.length ? selectedIds : [row.id])];
        const { data: targets } = await db.from("collaboration_requests").select("id,invite_id,song_id,email,artist_name,songs(title)").in("id", targetIds).eq("song_id", row.song_id).in("status", ["approved", "agreement_pending", "signed", "in_progress", "completed"]).or("workspace_status.is.null,workspace_status.neq.terminated");
        if (!targets?.length) return fail("Select at least one active collaborator for sharing.");
        const sharing = await db.from("collab_demo_shares").insert(targets.map((target: any) => ({ demo_version_id: demo.id, request_id: target.id, invite_id: target.invite_id })));
        if (sharing.error) return fail("Demo uploaded, but sharing could not be saved.", 500);
        await db.from("collab_demo_versions").update({ status: "shared", shared_at: new Date().toISOString() }).eq("id", demo.id);
        for (const target of targets) {
          await log(db, target.id, "admin", actor, "demo_shared", { version: demo.version });
          try { await notify(target, `New demo V${demo.version} shared`, "A new song demo is ready to hear.", target.email, `collab-demo-${demo.id}-${target.id}`); } catch (error) { console.error("[collab-workspace] demo email failed", error); }
        }
      } else await log(db, row.id, "admin", actor, "demo_uploaded_draft", { version: demo.version });
      return NextResponse.json({ ok: true, id: demo.id, version: demo.version });
    }
    if (action === "share-demo") {
      if (role !== "admin") return fail("Only CHXNDLER can share a demo.", 403);
      const demoId = text(body.demoId, 80), ids = Array.isArray(body.requestIds) ? body.requestIds.filter((id: unknown) => typeof id === "string") : [row.id];
      const { data: demo } = await db.from("collab_demo_versions").select("id,song_id,version,status,storage_path").eq("id", demoId).eq("song_id", row.song_id).maybeSingle();
      const { data: targets } = await db.from("collaboration_requests").select("id,invite_id,email,artist_name,songs(title)").in("id", ids).eq("song_id", row.song_id).in("status", ["approved", "agreement_pending", "signed", "in_progress", "completed"]).or("workspace_status.is.null,workspace_status.neq.terminated");
      if (!demo || !targets?.length) return fail("Select an available demo and active collaborator.");
      const parts = demo.storage_path.split("/"), filename = parts.at(-1) || "", folder = parts.slice(0, -1).join("/");
      const { data: objects } = await db.storage.from(BUCKET).list(folder, { search: filename, limit: 10 });
      if (!objects?.some((object: any) => object.name === filename)) return fail("The audio upload is not complete yet.", 409);
      const { data: published, error: publishError } = await db.rpc("publish_collab_demo_version", { p_demo_id: demo.id, p_request_ids: targets.map((target: any) => target.id), p_resolutions: [], p_actor: actor });
      if (publishError) return fail("The version could not be shared. The draft and feedback checklist are safe; try again.", 500);
      for (const target of targets) {
        if (!published?.already_shared) await log(db, target.id, "admin", actor, "demo_shared", { version: demo.version });
        try { await notify(target, `${target.songs?.title || row.song_title || "Song"} — Version ${demo.version} is ready`, `${actor} shared a new version. Listen and continue the discussion in your workspace.`, target.email, `collab-demo-${demo.id}-${target.id}`); } catch {}
      }
      return NextResponse.json({ ok: true, version: demo.version });
    }
    if (action === "unshare-demo") {
      if (role !== "admin") return fail("Only CHXNDLER can change demo sharing.", 403);
      const demoId = text(body.demoId, 80), targetId = text(body.targetRequestId, 80);
      const { data: demo } = await db.from("collab_demo_versions").select("id,song_id,version").eq("id", demoId).eq("song_id", row.song_id).maybeSingle();
      const { data: target } = await db.from("collaboration_requests").select("id").eq("id", targetId).eq("song_id", row.song_id).maybeSingle();
      if (!demo || !target) return fail("Demo version or collaborator not found.", 404);
      const { error } = await db.from("collab_demo_shares").delete().eq("demo_version_id", demoId).eq("request_id", targetId);
      if (error) return fail("Demo access could not be revoked.", 500);
      await log(db, targetId, role, actor, "demo_access_revoked", { demo_id: demoId, version: demo.version });
      return NextResponse.json({ ok: true });
    }
    if (action === "feedback") {
      const demoId = text(body.demoId, 80), scope = text(body.scope, 20), comment = text(body.comment, 5000);
      const allowedCategories = ["Lyrics", "Vocals", "Music", "Production", "General"];
      const categories = Array.isArray(body.categories) ? [...new Set(body.categories.filter((value: unknown) => typeof value === "string" && allowedCategories.includes(value)))] : [];
      const category = categories[0] || (allowedCategories.includes(text(body.category, 30)) ? text(body.category, 30) : "General");
      if (!comment || !["moment", "section", "song"].includes(scope)) return fail("Add a comment and select a timestamp, range, or whole song.");
      const { data: share } = await db.from("collab_demo_shares").select("demo_version_id").eq("request_id", row.id).eq("demo_version_id", demoId).maybeSingle();
      if (role !== "admin" && !share) return fail("This demo is not shared with you.", 403);
      const start = scope === "song" ? null : Number(body.startSeconds), end = scope === "section" ? Number(body.endSeconds) : null;
      if (scope !== "song" && (start === null || !Number.isFinite(start) || start < 0) || scope === "section" && (end === null || !Number.isFinite(end) || end <= Number(start))) return fail("Choose valid feedback timestamps.");
      const { data: note, error } = await db.from("collab_feedback").insert({ request_id: row.id, demo_version_id: demoId, author_role: role, author_name: actor, category, categories: categories.length ? categories : [category], scope, comment, start_seconds: start, end_seconds: end }).select("id").single();
      if (error) return fail("Feedback could not be saved.", 500);
      await log(db, row.id, role, actor, "feedback_submitted", { feedback_id: note.id, category });
      const adminEmail = ADMIN_EMAIL;
      try { await notify(row, "New demo feedback", `${actor} left ${category.toLowerCase()} feedback: ${comment}`, role === "admin" ? row.email : adminEmail, `collab-feedback-${note.id}`); } catch (error) { console.error("[collab-workspace] feedback email failed", error); }
      return NextResponse.json({ ok: true, id: note.id });
    }
    if (action === "reply") {
      const feedbackId = text(body.feedbackId, 80), comment = text(body.comment, 3000);
      if (!comment) return fail("Write a reply first.");
      const { data: note } = await db.from("collab_feedback").select("id,request_id,author_role,category,deleted_at").eq("id", feedbackId).eq("request_id", row.id).maybeSingle();
      if (!note || note.deleted_at) return fail("Feedback note not found.", 404);
      const { data: reply, error } = await db.from("collab_feedback_replies").insert({ feedback_id: feedbackId, author_role: role, author_name: actor, comment }).select("id").single();
      if (error) return fail("Reply could not be saved.", 500);
      await log(db, row.id, role, actor, "feedback_reply", { feedback_id: feedbackId });
      const recipient = role === "admin" ? row.email : ADMIN_EMAIL;
      try { await notify(row, "New feedback reply", `${actor} replied: ${comment}`, recipient, `collab-feedback-reply-${reply.id}`); } catch {}
      return NextResponse.json({ ok: true });
    }
    if (action === "feedback-edit") {
      const feedbackId = text(body.feedbackId, 80), comment = text(body.comment, 5000);
      if (!comment) return fail("Write a comment first.");
      const { data: existing } = await db.from("collab_feedback").select("id,author_role,comment,revision_history,deleted_at").eq("id", feedbackId).eq("request_id", row.id).maybeSingle();
      if (!existing || existing.deleted_at) return fail("This feedback thread is unavailable.", 404);
      if (existing.author_role !== role) return fail("You can edit only comments you wrote.", 403);
      const allowedCategories = ["Lyrics", "Vocals", "Music", "Production", "General"];
      const categories = Array.isArray(body.categories) ? [...new Set(body.categories.filter((value: unknown) => typeof value === "string" && allowedCategories.includes(value)))] : null;
      const history = Array.isArray(existing.revision_history) ? existing.revision_history : [];
      const update: Record<string, unknown> = { comment, edited_at: new Date().toISOString(), revision_history: [...history, { comment: existing.comment, edited_at: new Date().toISOString(), edited_by: actor }] };
      if (categories) { update.categories = categories; update.category = categories[0] || "General"; }
      const { error } = await db.from("collab_feedback").update(update).eq("id", feedbackId);
      if (error) return fail("Feedback could not be edited.", 500);
      await log(db, row.id, role, actor, "feedback_edited", { feedback_id: feedbackId });
      return NextResponse.json({ ok: true });
    }
    if (action === "feedback-delete") {
      const feedbackId = text(body.feedbackId, 80);
      const { data: existing } = await db.from("collab_feedback").select("id,author_role,comment,revision_history,deleted_at").eq("id", feedbackId).eq("request_id", row.id).maybeSingle();
      if (!existing || existing.deleted_at) return fail("This feedback thread is unavailable.", 404);
      if (existing.author_role !== role) return fail("You can remove only comments you wrote.", 403);
      const history = Array.isArray(existing.revision_history) ? existing.revision_history : [];
      const { error } = await db.from("collab_feedback").update({ deleted_at: new Date().toISOString(), revision_history: [...history, { comment: existing.comment, deleted_at: new Date().toISOString(), deleted_by: actor }] }).eq("id", feedbackId);
      if (error) return fail("Feedback could not be removed.", 500);
      await log(db, row.id, role, actor, "feedback_deleted", { feedback_id: feedbackId });
      return NextResponse.json({ ok: true });
    }
    if (action === "feedback-status") {
      const status = body.status === "resolved" ? "resolved" : body.status === "open" ? "open" : "";
      if (!status) return fail("Choose open or resolved.");
      const feedbackId = text(body.feedbackId, 80);
      const { data: existing } = await db.from("collab_feedback").select("id,status,author_role,demo_version_id,deleted_at").eq("id", feedbackId).eq("request_id", row.id).maybeSingle();
      if (!existing || existing.deleted_at) return fail("Feedback thread not found.", 404);
      const updateValues = status === "resolved" ? { status, resolved_by: actor, resolved_at: new Date().toISOString(), resolution_demo_version_id: null } : { status, resolved_by: null, resolved_at: null, resolution_demo_version_id: null };
      const { error } = await db.from("collab_feedback").update(updateValues).eq("id", feedbackId).eq("request_id", row.id);
      if (error) return fail("Feedback status could not be updated.", 500);
      await log(db, row.id, role, actor, status === "resolved" ? "feedback_resolved" : "feedback_reopened", { feedback_id: feedbackId, resolved_at: status === "resolved" ? updateValues.resolved_at : null });
      return NextResponse.json({ ok: true });
    }
    if (action === "download-permission") {
      if (role !== "admin") return fail("Only CHXNDLER can change download permissions.", 403);
      const { error } = await db.from("collab_demo_versions").update({ allow_download: false }).eq("id", text(body.demoId, 80)).eq("song_id", row.song_id);
      if (error) return fail("Download permission could not be updated.", 500);
      await log(db, row.id, role, actor, "demo_download_permission_updated", { demo_id: body.demoId, allow_download: false });
      return NextResponse.json({ ok: true });
    }
    if (action === "upload-contribution") {
      if (role !== "collaborator" || !form) return fail("Only the collaborator can submit contribution files.", 403);
      const file = form.get("file");
      if (!(file instanceof File) || !file.size || file.size > 150 * 1024 * 1024) return fail("Choose a file under 150 MB.");
      const mime = file.type || "application/octet-stream", notes = text(form.get("notes"), 2000);
      const { data: reserved, error: reserveError } = await db.rpc("reserve_collab_contribution_version", { p_request_id: row.id, p_original_filename: file.name.slice(0, 240), p_mime_type: mime, p_file_size: file.size, p_notes: notes, p_uploaded_by: actor });
      if (reserveError || !reserved?.[0]) return fail("Could not reserve a contribution version. Apply the workspace migration first.", 503);
      const { version, storage_path: path, id } = reserved[0];
      const upload = await db.storage.from(BUCKET).upload(path, new Uint8Array(await file.arrayBuffer()), { contentType: mime, upsert: false });
      if (upload.error) return fail("Contribution upload failed.", 500);
      await db.from("collaboration_requests").update({ workspace_status: "awaiting_review", updated_at: new Date().toISOString() }).eq("id", row.id);
      await log(db, row.id, role, actor, "contribution_submitted", { version });
      try { await notify(row, "Contribution submitted", `${actor} submitted contribution V${version} for review.`, ADMIN_EMAIL, `collab-contribution-${id}`); } catch {}
      return NextResponse.json({ ok: true, version });
    }
    if (action === "review-contribution") {
      if (role !== "admin") return fail("Only CHXNDLER can review contributions.", 403);
      const contributionId = text(body.contributionId, 80), status = body.status === "approved" ? "approved" : body.status === "revision_requested" ? "revision_requested" : "";
      if (!status) return fail("Choose approve or request revisions.");
      const instructions = text(body.instructions, 3000);
      if (status === "revision_requested" && !instructions) return fail("Add revision instructions.");
      const { data: item, error } = await db.from("collab_contribution_versions").update({ review_status: status, review_instructions: instructions, reviewed_by: actor, reviewed_at: new Date().toISOString() }).eq("id", contributionId).eq("request_id", row.id).select("version").maybeSingle();
      if (error || !item) return fail("Contribution could not be updated.", 500);
      await db.from("collaboration_requests").update({ workspace_status: status === "approved" ? "approved" : "revisions_requested", updated_at: new Date().toISOString() }).eq("id", row.id);
      await log(db, row.id, role, actor, status === "approved" ? "contribution_approved" : "revisions_requested", { version: item.version, instructions });
      try { await notify(row, status === "approved" ? "Contribution approved" : "Revisions requested", status === "approved" ? `Your contribution V${item.version} is approved.` : `Please revise contribution V${item.version}: ${instructions}`); } catch {}
      return NextResponse.json({ ok: true });
    }
    if (action === "deadline-propose") {
      if (role !== "admin") return fail("Only CHXNDLER can propose a deadline extension.", 403);
      const date = text(body.proposedDeadline, 20), reason = text(body.reason, 1000);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date <= new Date().toISOString().slice(0, 10)) return fail("Choose a future delivery deadline.");
      const previous = row.delivery_deadline_override || row.agreement_terms?.delivery_deadline || null;
      await db.from("collab_deadline_extensions").update({ status: "declined", responded_at: new Date().toISOString() }).eq("request_id", row.id).eq("status", "pending");
      const { data: extension, error } = await db.from("collab_deadline_extensions").insert({ request_id: row.id, previous_deadline: previous, proposed_deadline: date, reason, proposed_by: actor }).select("id").single();
      if (error) return fail("Deadline extension could not be recorded.", 500);
      await log(db, row.id, role, actor, "deadline_extension_proposed", { extension_id: extension.id, proposed_deadline: date, reason });
      try { await notify(row, "Delivery deadline extension requested", `CHXNDLER proposes ${date}.${reason ? ` Reason: ${reason}` : ""} Sign in to your collaboration workspace to accept or decline.`, row.email, `collab-deadline-${extension.id}`); } catch {}
      return NextResponse.json({ ok: true });
    }
    if (action === "deadline-respond") {
      if (role !== "collaborator") return fail("Only the collaborator can respond to this extension.", 403);
      const accepted = body.accepted === true, extensionId = text(body.extensionId, 80);
      const { data: extension } = await db.from("collab_deadline_extensions").select("id,proposed_deadline,status").eq("id", extensionId).eq("request_id", row.id).eq("status", "pending").maybeSingle();
      if (!extension) return fail("This deadline request is no longer pending.", 409);
      const { error } = await db.from("collab_deadline_extensions").update({ status: accepted ? "accepted" : "declined", responded_at: new Date().toISOString() }).eq("id", extension.id).eq("status", "pending");
      if (error) return fail("Your response could not be saved.", 500);
      if (accepted) await db.from("collaboration_requests").update({ delivery_deadline_override: extension.proposed_deadline }).eq("id", row.id);
      await log(db, row.id, role, actor, accepted ? "deadline_extension_accepted" : "deadline_extension_declined", { extension_id: extension.id, proposed_deadline: extension.proposed_deadline });
      try { await notify(row, accepted ? "Deadline extension accepted" : "Deadline extension declined", `${actor} ${accepted ? "accepted" : "declined"} the proposed deadline of ${extension.proposed_deadline}.`, ADMIN_EMAIL, `collab-deadline-response-${extension.id}`); } catch {}
      return NextResponse.json({ ok: true });
    }
    if (action === "reminder") {
      if (role !== "admin") return fail("Only CHXNDLER can send a reminder.", 403);
      await log(db, row.id, role, actor, "reminder_sent");
      try { await notify(row, "Collaboration reminder", "A quick reminder to check your collaboration workspace for the latest demo, feedback, or next steps.", row.email, `collab-reminder-${row.id}-${new Date().toISOString().slice(0, 10)}`); } catch { return fail("Reminder email failed to send. Check Resend configuration.", 502); }
      return NextResponse.json({ ok: true });
    }
    if (action === "submit-for-feedback") {
      if (role !== "admin") return fail("Only CHXNDLER can submit a workspace for feedback.", 403);
      if (!row.email) return fail("This collaborator does not have an email address on file.");
      const workspaceUrl = `${baseUrl()}/collab/workspace?requestId=${encodeURIComponent(row.id)}`;
      try {
        await notify(row, "Your collaboration demo is ready for feedback", "A new demo is ready for you to review. Open your private collaboration workspace to listen and leave feedback.", row.email, `collab-submit-feedback-${row.id}-${new Date().toISOString().slice(0, 10)}`);
      } catch { return fail("The collaborator email could not be sent. Check Resend configuration.", 502); }
      const { error } = await db.from("collaboration_requests").update({ workspace_status: "awaiting_review", updated_at: new Date().toISOString() }).eq("id", row.id);
      if (error) return fail("The email was sent, but the workspace status could not be updated.", 500);
      await log(db, row.id, role, actor, "workspace_submitted_for_feedback", { workspace_url: workspaceUrl });
      return NextResponse.json({ ok: true, workspaceUrl });
    }
    if (action === "terminate") {
      if (role !== "admin") return fail("Only CHXNDLER can terminate this agreement.", 403);
      const notice = text(body.notice, 3000);
      if (body.confirmed !== true || notice.length < 10) return fail("Confirm termination and provide written notice to the collaborator.");
      const song = Array.isArray(row.songs) ? row.songs[0] : row.songs;
      if (row.agreement_status !== "signed" || !row.signed_agreement_path) return fail("Termination is available after the signed agreement is stored.", 409);
      if (song?.is_released === true) return fail("This agreement's termination clause applies before release only.", 409);
      const signedTemplateVersion = Number(row.agreement_terms?.template_version || 0);
      const canRelease = canReleaseConditionalRoyalty({ agreementStatus: row.agreement_status, signedTemplateVersion, songReleased: song?.is_released === true });
      const releasePercent = canRelease ? Number(row.master_royalty ?? row.agreement_terms?.master_royalty ?? 0) : 0;
      try { await notify(row, "Collaboration agreement terminated", notice, row.email, `collab-termination-${row.id}-${row.agreement_version || 0}`); } catch (error) { console.error("[collab-workspace] termination notice delivery failed", error); return fail("Written notice email failed. The agreement has not been terminated.", 502); }
      const updateValues: Record<string, unknown> = { workspace_status: "terminated", updated_at: new Date().toISOString() };
      if (releasePercent > 0) updateValues.master_royalty = 0;
      const update = await db.from("collaboration_requests").update(updateValues).eq("id", row.id).eq("agreement_status", "signed").eq("signed_agreement_path", row.signed_agreement_path).select("id").maybeSingle();
      if (update.error || !update.data) return fail("Notice was sent, but the termination record could not be saved. Contact support before retrying.", 500);
      await log(db, row.id, role, actor, "agreement_terminated", { written_notice: notice, signed_agreement_version: row.signed_agreement_version || row.agreement_version, released_recording_royalty_percent: releasePercent, terminated_at: new Date().toISOString() });
      return NextResponse.json({ ok: true });
    }
    if (action === "status") {
      if (role !== "admin") return fail("Only CHXNDLER can update collaboration status.", 403);
      const status = text(body.status, 40);
      if (!["in_progress", "awaiting_review", "approved", "completed"].includes(status)) return fail("Choose a valid collaboration status.");
      await db.from("collaboration_requests").update({ workspace_status: status, updated_at: new Date().toISOString() }).eq("id", row.id);
      await log(db, row.id, role, actor, "status_updated", { status });
      if (status === "completed") try { await notify(row, "Collaboration completed", "The collaboration has been marked complete."); } catch {}
      return NextResponse.json({ ok: true });
    }
    return fail("Unknown workspace action.");
  } catch (error) {
    console.error("[collab-workspace] action failed", error);
    return fail("The workspace action could not be completed.", 500);
  }
}
