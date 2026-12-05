import { NextResponse } from "next/server";
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { sendResendEmail } from "@/lib/resendEmail";
import { composeOutreachMessage, publicSiteUrl, renderOutreachEmailHtml, renderOutreachEmailText, resolvePublicAsset } from "@/lib/outreachEmail";
import { songCoverPath } from "@/lib/songCover";
import { createOptOutToken } from "@/lib/outreachOptOut";
import { playlistOutreachTemplates } from "@/lib/playlistOutreachTemplates";

export const runtime = "nodejs";
const statuses = ["Suggested", "Sent", "Replied", "Accepted", "Placed", "Declined", "Planned", "Contacted", "In Discussion", "In Conversation", "Completed", "Closed"];
const fields = ["song_id", "contact_id", "playlist_id", "sync_idea_id", "target_name", "project_type", "opportunity_url", "contact_method", "record_type", "playlist_name", "platform", "playlist_genre", "link", "category", "contact_name", "organization", "contact_email", "pitch", "email_subject", "follow_up_subject", "follow_up_message", "sent_at", "status", "follow_up_at", "notes", "result"] as const;
type Dict = Record<string, any>;
const text = (value: unknown, max = 10000) => typeof value === "string" ? value.trim().slice(0, max) : "";
const uuid = (value: unknown) => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const tokenKey = () => createHash("sha256").update(process.env.SUPABASE_SERVICE_ROLE_KEY || "").digest();
function sealToken(token: string) { const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", tokenKey(), iv), encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]); return `${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${encrypted.toString("base64url")}`; }
function revealToken(value: string | null) { if (!value || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null; try { const [iv, tag, encrypted] = value.split("."), dec = createDecipheriv("aes-256-gcm", tokenKey(), Buffer.from(iv, "base64url")); dec.setAuthTag(Buffer.from(tag, "base64url")); return Buffer.concat([dec.update(Buffer.from(encrypted, "base64url")), dec.final()]).toString("utf8"); } catch { return null; } }
async function gate() { const auth = await getApiUser(); if (!auth) return unauthorized(); if (!isAdminUser(auth.user)) return forbidden(); return null; }
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

function clean(body: Dict) {
  const row: Dict = {};
  for (const field of fields) if (field in body) {
    const value = body[field];
    if (["song_id", "contact_id", "playlist_id", "sync_idea_id"].includes(field)) {
      if (value && !uuid(value)) throw new Error(field === "song_id" ? "Choose a valid song." : "Choose a valid contact.");
      row[field] = value || null;
    } else if (field === "sent_at" || field === "follow_up_at") {
      if (value && (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00`)))) throw new Error("Enter a valid date.");
      row[field] = value || null;
    } else {
      if (value !== null && typeof value !== "string") throw new Error(`Invalid ${field.replaceAll("_", " ")}.`);
      if ((field === "opportunity_url" || field === "link") && value) { try { if (!["http:", "https:"].includes(new URL(String(value)).protocol)) throw new Error(); } catch { throw new Error("Enter a valid page URL starting with http or https."); } }
      const cleaned = text(value, field === "pitch" || field === "follow_up_message" || field === "notes" ? 10000 : field === "email_subject" || field === "follow_up_subject" ? 500 : 1000);
      row[field] = cleaned || ["opportunity_url", "contact_method", "record_type", "result"].includes(field) ? cleaned : null;
    }
  }
  if (row.status && !statuses.includes(row.status)) throw new Error("Choose a valid outreach status.");
  if (row.record_type && !["prospect", "opportunity"].includes(row.record_type)) throw new Error("Choose a valid opportunity type.");
  return row;
}

async function ensureInvite(db: ReturnType<typeof getSupabaseAdmin>, recordId: string, requestOrigin = "") {
  const base = publicSiteUrl();
  const { data: record } = await db.from("outreach_records").select("id,song_id,contact_name,playlist_name,target_name,organization,platform,category,opportunity_url,link,pitch,songs(id,is_released,slug)").eq("id", recordId).maybeSingle();
  if (!record?.song_id) return { link: null as string | null, invitationId: null as string | null };
  const { data: existing } = await db.from("playlist_invitations").select("id,token_ciphertext,song_id").eq("outreach_record_id", recordId).eq("status", "active").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (existing) {
    const token = revealToken(existing.token_ciphertext);
    if (token) {
      let demoId: string | null = null;
      if (!(record.songs as any)?.is_released) {
        const { data: demo } = await db.from("collab_demo_versions").select("id").eq("song_id", record.song_id).eq("status", "shared").order("version", { ascending: false }).limit(1).maybeSingle();
        if (!demo) return { link: null, invitationId: null };
        demoId = demo.id;
      }
      if (existing.song_id !== record.song_id) await db.from("playlist_invitations").update({ song_id: record.song_id, recording_key: demoId || "primary", demo_version_id: demoId }).eq("id", existing.id);
      return { link: `${base}/playlist-invite/${token}`, invitationId: existing.id };
    }
  }
  let demo: Dict | null = null;
  if (!(record.songs as any)?.is_released) {
    const { data } = await db.from("collab_demo_versions").select("id,version").eq("song_id", record.song_id).eq("status", "shared").order("version", { ascending: false }).limit(1).maybeSingle();
    demo = data;
    if (!demo) return { link: null, invitationId: null };
  }
  const token = randomBytes(32).toString("base64url");
  const created = await db.from("playlist_invitations").insert({ opportunity_id: null, outreach_record_id: recordId, curator_id: null, song_id: record.song_id, recording_key: demo?.id || "primary", demo_version_id: demo?.id || null, token_hash: hash(token), token_ciphertext: sealToken(token) }).select("id").single();
  if (created.error) {
    const { data: raced } = await db.from("playlist_invitations").select("id,token_ciphertext").eq("outreach_record_id", recordId).eq("status", "active").maybeSingle();
    const racedToken = revealToken(raced?.token_ciphertext || null);
    if (raced && racedToken) return { link: `${base}/playlist-invite/${racedToken}`, invitationId: raced.id };
    throw new Error("Private invitation could not be created. Check the invitation migration and shared recording access.");
  }
  await db.from("playlist_outreach_activity").insert({ opportunity_id: null, outreach_record_id: recordId, invitation_id: created.data.id, event_type: "invitation_created", details: {} });
  return { link: `${base}/playlist-invite/${token}`, invitationId: created.data.id };
}

export async function GET(request: Request) {
  const denied = await gate(); if (denied) return denied;
  const db = getSupabaseAdmin();
  const [records, songs, contacts, invites] = await Promise.all([
    db.from("outreach_records").select("id,song_id,contact_id,playlist_id,sync_idea_id,target_name,project_type,opportunity_url,contact_method,record_type,playlist_name,platform,playlist_genre,link,song_title,category,contact_name,organization,contact_email,pitch,email_subject,follow_up_subject,follow_up_message,sent_at,status,follow_up_at,notes,result,created_at,updated_at").order("updated_at", { ascending: false }),
    db.from("songs").select("id,title,slug,is_released,release_date,meaning").order("title"),
    db.from("marketing_contacts").select("id,first_name,last_name,email,venue,industry_category,connection_status,last_contacted_at").order("first_name"),
    db.from("playlist_invitations").select("id,outreach_record_id,token_ciphertext,status").not("outreach_record_id", "is", null).eq("status", "active"),
  ]);
  if (records.error) return fail("Unable to load outreach records.", 503);
  const songMap = new Map((songs.data || []).map(song => [song.id, song]));
  const base = publicSiteUrl();
  const inviteMap = new Map((invites.data || []).map(invite => [invite.outreach_record_id, invite]));
  const result = (records.data || []).map(row => {
    const invite = inviteMap.get(row.id), token = revealToken(invite?.token_ciphertext || null);
    return { ...row, song_title: songMap.get(row.song_id)?.title || row.song_title || "", song_slug: songMap.get(row.song_id)?.slug || null, release_date: songMap.get(row.song_id)?.release_date || null, invitation_link: token ? `${base}/playlist-invite/${token}` : null, invitation_id: invite?.id || null };
  });
  return NextResponse.json({ songs: songs.data || [], contacts: contacts.data || [], records: result });
}

async function sendLegacy(request: Request, body: Dict) {
  const id = text(body.id, 80), followUp = body.action === "send-follow-up", idempotency = text(body.idempotencyKey, 100);
  if (!uuid(id) || !/^[A-Za-z0-9_-]{16,100}$/.test(idempotency)) return fail("Invalid send request.");
  const db = getSupabaseAdmin(), { data: record } = await db.from("outreach_records").select("*").eq("id", id).maybeSingle();
  if (!record) return fail("Opportunity not found.", 404);
  if (["Completed", "Declined", "Closed"].includes(record.status || "")) return fail("Reopen this opportunity before sending another message.", 409);
  if (followUp ? !record.sent_at : !!record.sent_at) return fail(followUp ? "Send an initial pitch before a follow-up." : "An initial pitch was already sent. Use Send Follow-up instead.", 409);
  const { data: currentContact } = record.contact_id ? await db.from("marketing_contacts").select("first_name,last_name,email,venue,connection_status").eq("id", record.contact_id).maybeSingle() : { data: null };
  const email = text(currentContact?.email || record.contact_email, 320);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Add a valid recipient email address before sending.");
  const { data: song } = record.song_id ? await db.from("songs").select("title,slug,is_released,release_date").eq("id", record.song_id).maybeSingle() : { data: null };
  const pitch = text(body.pitch, 10000);
  if (!followUp && !pitch) return fail("Add the personalized pitch before sending. Explain why this song is relevant to this recipient.");
  const saved = await db.from("outreach_records").update({
    email_subject: text(body.email_subject, 500) || null,
    pitch: text(body.pitch, 10000) || null,
    follow_up_subject: text(body.follow_up_subject, 500) || null,
    follow_up_message: text(body.follow_up_message, 10000) || null,
    updated_at: new Date().toISOString(),
  }).eq("id", id);
  if (saved.error) return fail("Pitch draft could not be saved.", 500);
  const currentContactName = currentContact ? [currentContact.first_name, currentContact.last_name].filter(Boolean).join(" ") : "";
  const recipientContactName = currentContactName || record.contact_name || "";
  const subjectName = text(recipientContactName, 180).split(/\s+/)[0];
  const targetName = record.target_name || record.playlist_name || record.organization || record.company_music_supervisor;
  const subject = followUp ? text(body.follow_up_subject, 500) || `Following up: ${text(body.email_subject, 500) || targetName || recipientContactName}` : text(body.email_subject, 500) || (song?.is_released === false ? `${subjectName ? `${subjectName}, ` : ""}an early listen to ${song.title || "my upcoming song"}` : `${subjectName ? `${subjectName}, ` : ""}a song for ${targetName || "you"}`);
  const message = followUp ? text(body.follow_up_message, 10000) : pitch;
  if (!message) return fail("Write a message before sending.");
  const invitation = await ensureInvite(db, id, new URL(request.url).origin);
  if (!invitation.link) return fail("Choose a released song or share an approved recording before creating the private invitation.", 409);
  const recipient = text(recipientContactName || targetName, 180) || "friend";
  const firstName = text(recipientContactName, 180).trim().split(/\s+/)[0] || "there";
  const songTitle = text(song?.title || record.song_title, 250) || "my song";
  const resolvedPitch = pitch.replace(/{{\s*(recipient_first_name|first_name)\s*}}/gi, firstName).replace(/{{\s*(recipient_display_name|contact_name)\s*}}/gi, recipient).replace(/{{\s*song_title\s*}}/gi, songTitle).replace(/{{\s*(playlist_name|playlist_names)\s*}}/gi, text(record.playlist_name || "", 200)).replace(/{{\s*artist_name\s*}}/gi, "CHXNDLER");
  const emailMessage = followUp ? message : composeOutreachMessage(resolvedPitch, firstName, songTitle, song?.is_released !== false, song?.release_date);
  const coverUrl = song?.slug ? resolvePublicAsset(songCoverPath(song.slug, songTitle)) : "";
  const optOutUrl = record.contact_id ? `${publicSiteUrl()}/api/outreach/unsubscribe?token=${encodeURIComponent(createOptOutToken(record.contact_id))}` : null;
  const emailData = { recipientName: recipient, recipientFirstName: firstName, songTitle, coverUrl, invitationUrl: invitation.link, message: emailMessage, subject, previewText: song?.is_released === false ? "A private invitation to hear my upcoming release." : "A private listening experience, prepared for you.", ctaText: "Open Your Private Invitation →", optOutUrl };
  const html = renderOutreachEmailHtml(emailData);
  const plain = renderOutreachEmailText(emailData);
  try {
    if (currentContact?.connection_status === "do_not_contact") return fail("This contact is marked do not contact.", 409);
    const delivery = await sendResendEmail({ to: email, subject, html, text: plain, idempotencyKey: followUp ? `outreach-${id}-followup-${idempotency}` : `outreach-${id}-initial` });
    const now = new Date(), date = now.toISOString().slice(0, 10), followUpDate = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);
    const patch: Dict = { sent_at: date, last_contacted_at: now.toISOString(), sent_recipient_email: email, sent_email_subject: subject, sent_email_body: emailMessage, status: record.status === "Planned" || !record.status ? "Sent" : record.status, updated_at: now.toISOString() };
    if (!record.follow_up_at) patch.follow_up_at = followUpDate;
    const update = await db.from("outreach_records").update(patch).eq("id", id);
    if (update.error) return fail("Email was accepted but outreach activity could not be saved. Contact history needs reconciliation.", 500);
    const label = followUp ? "Follow-up email sent" : "Initial pitch email sent";
    const history = await db.from("outreach_communications").insert({ outreach_record_id: id, channel: "email", occurred_at: now.toISOString(), recipient_email: email, subject, message: emailMessage, summary: `${label} · ${subject}\n${message}\nInvitation: ${invitation.link}\nProvider ID: ${delivery.id}` });
    await db.from("playlist_outreach_activity").insert({ opportunity_id: null, outreach_record_id: id, invitation_id: invitation.invitationId, event_type: followUp ? "follow_up_sent" : "pitch_sent", details: { provider: "resend", provider_id: delivery.id, subject } });
    if (record.contact_id) await db.from("marketing_contacts").update({ last_contacted_at: now.toISOString(), updated_at: now.toISOString() }).eq("id", record.contact_id);
    if (history.error) return fail("Email was sent, but its communication entry could not be saved.", 500);
    return NextResponse.json({ ok: true, invitationLink: invitation.link, sentAt: date, followUpAt: patch.follow_up_at || record.follow_up_at || followUpDate, status: patch.status });
  } catch (error) { return fail(error instanceof Error ? error.message : "Email could not be sent.", 502); }
}

async function send(request: Request, body: Dict) {
  const id = text(body.id, 80), followUp = body.action === "send-follow-up";
  if (!uuid(id)) return fail("Choose a valid outreach target.");
  const db = getSupabaseAdmin();
  const { data: record, error: recordError } = await db.from("outreach_records").select("*").eq("id", id).maybeSingle();
  if (recordError || !record) return fail("Outreach target not found.", 404);
  const isPlaylist = ["Playlists", "PLAYLIST", "PLAYLISTS"].includes(record.category || "");
  if (["Placed", "Completed", "Declined", "Closed"].includes(record.status || "")) return fail("Reopen this target before sending another message.", 409);
  if (followUp ? !record.sent_at : !!record.sent_at) return fail(followUp ? "Send an initial pitch before a follow-up." : "This pitch was already sent. Open it to follow up.", 409);
  if (!record.song_id) return fail("Needs Info: assign a song before sending.");
  if (isPlaylist && record.contact_method && !String(record.contact_method).toLowerCase().includes("email")) return fail("This target uses an external submission channel, not email.", 409);

  const [{ data: contact }, { data: song }] = await Promise.all([
    record.contact_id ? db.from("marketing_contacts").select("id,first_name,last_name,email,venue,role_title,industry_category,categories,connection_status,outreach_eligible").eq("id", record.contact_id).maybeSingle() : Promise.resolve({ data: null }),
    db.from("songs").select("id,title,slug,is_released,release_date").eq("id", record.song_id).maybeSingle(),
  ]);
  if (!song) return fail("Needs Info: the assigned song could not be found.");
  if (contact?.connection_status === "do_not_contact") return fail("This contact is marked do not contact.", 409);
  if (contact?.outreach_eligible === false) return fail("This contact is marked ineligible for outreach.", 409);
  if (isPlaylist && contact && ![...(Array.isArray(contact.categories) ? contact.categories : []), contact.industry_category || ""].some(value => String(value).trim().toLowerCase() === "playlist")) return fail("Needs Info: the selected contact must be tagged Playlist.");

  let playlist: Dict | null = null;
  if (isPlaylist && record.playlist_id) {
    const { data: playlistRow } = await db.from("playlists").select("id,playlist_name,platform,playlist_url,submission_email,submission_url,submission_method,accepts_unsolicited,availability_status").eq("id", record.playlist_id).maybeSingle();
    playlist = playlistRow;
    if (!playlist) return fail("Needs Info: the target playlist could not be found.");
    if (contact) {
      const { data: link } = await db.from("playlist_contacts").select("playlist_id").eq("playlist_id", record.playlist_id).eq("contact_id", record.contact_id).maybeSingle();
      if (!link) return fail("Needs Info: link this playlist to the selected contact in Contacts.");
    } else if (!playlist.submission_email) return fail("Needs Info: add a verified playlist submission email.");
    if (playlist.accepts_unsolicited === "no") return fail("This playlist is marked as not accepting unsolicited submissions.", 409);
    if (["paused", "closed"].includes(playlist.availability_status || "")) return fail("This playlist is not accepting submissions right now.", 409);
  }
  const email = text(contact?.email || record.contact_email || playlist?.submission_email, 320);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Needs Info: add a verified recipient email address.");
  const contactName = [contact?.first_name, contact?.last_name].filter(Boolean).join(" ");
  const firstName = contact?.first_name || contact?.venue || playlist?.playlist_name || "there";
  const songTitle = text(song.title, 250);
  const targetName = playlist?.playlist_name || text(record.target_name || contact?.role_title || contact?.venue, 240);
  const template = isPlaylist ? playlistOutreachTemplates.find(item => item.id === (song.is_released === false ? "playlist-pitch-unreleased" : "playlist-pitch-released")) : null;
  const variables: Record<string, string> = {
    recipient_first_name: firstName,
    first_name: firstName,
    recipient_display_name: contactName || contact?.venue || playlist?.playlist_name || firstName,
    contact_name: contactName || contact?.venue || playlist?.playlist_name || firstName,
    song_title: songTitle,
    playlist_name: playlist?.playlist_name || "",
    playlist_names: playlist?.playlist_name || "",
    artist_name: "CHXNDLER",
    organization: text(contact?.venue, 240),
    release_date_clause: song.release_date ? ` on ${song.release_date}` : "",
    personalized_pitch: text(record.match_reason, 600)
      ? `I thought ${songTitle} might be relevant to ${playlist?.playlist_name ? `your playlist, “${playlist.playlist_name},”` : "your curation"} because ${text(record.match_reason, 600)}.`
      : playlist?.playlist_name
        ? `I found your playlist, “${playlist.playlist_name},” and wanted to share ${songTitle} for your consideration.`
        : `I wanted to share ${songTitle} for your consideration.`,
    private_invitation_url: "",
    match_reason: text(record.match_reason, 600),
  };
  const interpolate = (value: string) => value.replace(/{{\s*([\w]+)\s*}}/g, (_match, key: string) => variables[key] ?? "");
  const savedPitch = text(body.pitch || record.pitch, 10000);
  if (!followUp && !isPlaylist && !savedPitch) return fail("Needs Info: add a personalized sync pitch in the target details before sending.");
  const pitch = savedPitch || (template ? interpolate(template.body) : "");
  if (!followUp && !pitch) return fail("Needs Info: add a personalized pitch before sending.");
  const subject = followUp
    ? text(body.follow_up_subject || record.follow_up_subject, 500) || `Following up on ${songTitle}`
    : text(body.email_subject || record.email_subject, 500) || (template ? interpolate(template.subject || "") : `A song for ${targetName || contactName}`);
  if (!subject) return fail("Needs Info: add an email subject before sending.");
  if (/\{\{\s*\w+\s*\}\}/.test(`${subject}\n${pitch}`)) return fail("Resolve all pitch template variables before sending.");

  // The conditional update atomically claims a target. A second click or
  // concurrent request cannot reach the provider while this claim is active.
  const lockToken = randomUUID();
  const now = new Date();
  const expiredBefore = now.toISOString();
  let claim = db.from("outreach_records").update({ send_lock_token: lockToken, send_lock_expires_at: new Date(now.getTime() + 5 * 60_000).toISOString() }).eq("id", id).or(`send_lock_expires_at.is.null,send_lock_expires_at.lt.${expiredBefore}`);
  claim = followUp ? claim.not("sent_at", "is", null) : claim.is("sent_at", null);
  const claimed = await claim.select("id").maybeSingle();
  if (claimed.error) return fail("Apply the latest playlist outreach worklist migration before sending.", 503);
  if (!claimed.data) return fail("This target is already being sent or has already been sent. Refresh the worklist.", 409);

  try {
    const invitation = await ensureInvite(db, id, new URL(request.url).origin);
    if (!invitation.link) return fail("Needs Info: choose a released song or share an approved recording before creating the private invitation.", 409);
    variables.private_invitation_url = invitation.link;
    const followUpMessage = text(body.follow_up_message || record.follow_up_message, 10000) || `Hi ${firstName}, just following up on ${songTitle}. Here is the private listening link again: ${invitation.link}`;
    const message = followUp ? interpolate(followUpMessage) : interpolate(pitch);
    const emailMessage = followUp ? message : composeOutreachMessage(message, firstName, songTitle, song.is_released !== false, song.release_date);
    const resolvedSubject = interpolate(subject);
    if (/\{\{\s*\w+\s*\}\}/.test(`${resolvedSubject}\n${emailMessage}`)) return fail("Resolve all pitch template variables before sending.");
    const coverUrl = song.slug ? resolvePublicAsset(songCoverPath(song.slug, songTitle)) : "";
    const optOutUrl = record.contact_id ? `${publicSiteUrl()}/api/outreach/unsubscribe?token=${encodeURIComponent(createOptOutToken(record.contact_id))}` : "";
    const emailData = { recipientName: contactName || contact?.venue || targetName || playlist?.playlist_name || "there", recipientFirstName: firstName, songTitle, coverUrl, invitationUrl: invitation.link, message: emailMessage, subject: resolvedSubject, previewText: song.is_released === false ? "A private invitation to hear my upcoming release." : "A private listening experience, prepared for you.", ctaText: "Open Your Private Invitation →", optOutUrl };
    const delivery = await sendResendEmail({
      to: email,
      subject: resolvedSubject,
      html: renderOutreachEmailHtml(emailData),
      text: renderOutreachEmailText(emailData),
      // A stable key makes a retry safe if the provider accepted the message
      // but persisting the result timed out.
      idempotencyKey: followUp ? `outreach-${id}-followup-${record.last_contacted_at || record.sent_at}` : `outreach-${id}-initial`,
    });
    const sentTime = new Date(), sentDate = sentTime.toISOString().slice(0, 10);
    const followUpDate = new Date(sentTime.getTime() + 7 * 86400000).toISOString().slice(0, 10);
    const patch: Dict = {
      contact_name: contactName,
      contact_email: email,
      sent_recipient_email: email,
      sent_email_subject: resolvedSubject,
      sent_email_body: emailMessage,
      sent_provider_message_id: delivery.id,
      last_contacted_at: sentTime.toISOString(),
      send_lock_token: null,
      send_lock_expires_at: null,
      updated_at: sentTime.toISOString(),
      ...(followUp ? {} : { sent_at: sentDate, status: "Submitted", email_subject: resolvedSubject, pitch }),
    };
    if (!record.follow_up_at) patch.follow_up_at = followUpDate;
    const saved = await db.from("outreach_records").update(patch).eq("id", id).eq("send_lock_token", lockToken);
    if (saved.error) return fail("The provider accepted the email, but the sent record could not be saved. Refresh and retry safely; the same provider idempotency key will be reused.", 500);
    const label = followUp ? "Follow-up email sent" : "Initial pitch email sent";
    const history = await db.from("outreach_communications").insert({ outreach_record_id: id, channel: "email", occurred_at: sentTime.toISOString(), recipient_email: email, subject: resolvedSubject, message: emailMessage, summary: `${label} · ${resolvedSubject}\n${emailMessage}\nInvitation: ${invitation.link}\nProvider ID: ${delivery.id}` });
    await db.from("playlist_outreach_activity").insert({ opportunity_id: null, outreach_record_id: id, invitation_id: invitation.invitationId, event_type: followUp ? "follow_up_sent" : "pitch_sent", details: { provider: "resend", provider_id: delivery.id, subject: resolvedSubject } });
    await db.from("marketing_contacts").update({ last_contacted_at: sentTime.toISOString(), updated_at: sentTime.toISOString() }).eq("id", record.contact_id);
    if (history.error) return fail("The email was sent, but its communication history could not be saved.", 500);
    return NextResponse.json({ ok: true, invitationLink: invitation.link, sentAt: sentDate, followUpAt: patch.follow_up_at || record.follow_up_at || followUpDate, status: patch.status || record.status, providerMessageId: delivery.id });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Email could not be sent. Retry from the worklist.", 502);
  } finally {
    await db.from("outreach_records").update({ send_lock_token: null, send_lock_expires_at: null }).eq("id", id).eq("send_lock_token", lockToken);
  }
}

export async function POST(request: Request) {
  const denied = await gate(); if (denied) return denied;
  let body: Dict; try { body = await request.json(); if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error(); } catch { return fail("Invalid outreach record."); }
  if (body.action === "send-test-template") {
    const email = text(body.email, 320), title = text(body.templateName, 200) || "Message template";
    const subject = text(body.subject, 500) || `${title} · Test`;
    const message = text(body.message, 10000);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid test email address.");
    if (!message) return fail("The template message is empty.");
    if (/\{\{\s*\w+\s*\}\}/.test(`${subject}\n${message}\n${body.previewText || ""}\n${body.ctaText || ""}`)) return fail("Resolve all template variables before sending the test email.");
    const sampleLink = `${publicSiteUrl()}/playlist-invite/sample-preview`;
    const emailData = { recipientName: "Alex Rivera", recipientFirstName: "Alex", songTitle: "OCEAN GIRL", coverUrl: resolvePublicAsset("/covers/OCEAN GIRL.webp"), invitationUrl: sampleLink, message, subject, previewText: text(body.previewText, 300), testLabel: `TEST EMAIL · ${title}`, ctaText: text(body.ctaText, 100) || "Open Your Private Invitation →" };
    const html = renderOutreachEmailHtml(emailData);
    try {
      const result = await sendResendEmail({ to: email, subject, html, text: renderOutreachEmailText(emailData), idempotencyKey: `outreach-template-test-${randomUUID()}` });
      return NextResponse.json({ ok: true, id: result.id });
    } catch (error) { return fail(error instanceof Error ? error.message : "Test email could not be sent.", 502); }
  }
  if (body.action === "create-invitation") {
    if (!uuid(body.id)) return fail("Choose a valid opportunity.");
    try {
      const invitation = await ensureInvite(getSupabaseAdmin(), body.id, new URL(request.url).origin);
      if (!invitation.link) return fail("Choose a released song or approved shared recording before creating the private invitation.", 409);
      return NextResponse.json({ id: invitation.invitationId, link: invitation.link });
    } catch (error) { return fail(error instanceof Error ? error.message : "Invitation could not be created.", 500); }
  }
  if (body.action === "send-pitch" || body.action === "send-follow-up") return send(request, body);
  try {
    const row = clean(body);
    if (![row.contact_name, row.organization, row.playlist_name].some(value => typeof value === "string" && value.trim())) return fail("Enter a target or opportunity name.");
    if (!row.email_subject) {
      const song = row.song_id ? (await getSupabaseAdmin().from("songs").select("title,is_released").eq("id", row.song_id).maybeSingle()).data : null;
      const firstName = text(row.contact_name, 180).split(/\s+/)[0];
      row.email_subject = song?.is_released === false ? `${firstName ? `${firstName}, ` : ""}an early listen to ${song.title}` : `${firstName ? `${firstName}, ` : ""}a song for ${row.playlist_name || row.organization || "you"}`;
    }
    row.status ??= "Planned"; row.record_type ??= "opportunity";
    const { data, error } = await getSupabaseAdmin().from("outreach_records").insert(row).select("id").single();
    if (error) return fail("Unable to save this outreach record.", 500);
    let invitationLink: string | null = null;
    if (row.song_id) { try { invitationLink = (await ensureInvite(getSupabaseAdmin(), data.id, new URL(request.url).origin)).link; } catch (error) { console.error("Unable to generate private outreach invitation", error); } }
    return NextResponse.json({ id: data.id, invitationLink }, { status: 201 });
  } catch (error) { return fail(error instanceof Error ? error.message : "Invalid outreach record."); }
}

export async function PATCH(request: Request) {
  const denied = await gate(); if (denied) return denied;
  let body: Dict; try { body = await request.json(); if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error(); } catch { return fail("Invalid outreach record."); }
  if (!uuid(body.id)) return fail("Choose a valid outreach record.");
  try {
    const row = clean(body), db = getSupabaseAdmin();
    const before = row.status ? await db.from("outreach_records").select("status").eq("id", body.id).maybeSingle() : null;
    row.updated_at = new Date().toISOString();
    const { data, error } = await db.from("outreach_records").update(row).eq("id", body.id).select("id").maybeSingle();
    if (error || !data) return fail("Unable to update this outreach record.", error ? 500 : 404);
    if (row.status && before?.data?.status !== row.status) {
      const change = `Status changed: ${before?.data?.status || "Unassigned"} → ${row.status}`;
      await db.from("outreach_communications").insert({ outreach_record_id: body.id, channel: "note", summary: change });
      await db.from("playlist_outreach_activity").insert({ opportunity_id: null, outreach_record_id: body.id, event_type: "status_changed", details: { from: before?.data?.status || null, to: row.status } });
    }
    let invitationLink: string | null = null;
    const current = await getSupabaseAdmin().from("outreach_records").select("song_id,pitch").eq("id", body.id).maybeSingle();
    if (current.data?.song_id) { try { invitationLink = (await ensureInvite(getSupabaseAdmin(), body.id, new URL(request.url).origin)).link; } catch (inviteError) { console.error("Unable to generate private outreach invitation", inviteError); } }
    return NextResponse.json({ ok: true, invitationLink });
  } catch (error) { return fail(error instanceof Error ? error.message : "Invalid outreach record."); }
}
