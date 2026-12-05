import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const COLLAB_ACCESS_COOKIE = "chxndler_collab_session";
export const collabSessionMaxAge = 60 * 60 * 24 * 7;

function signature(payload: string) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Collaboration session signing key is not configured.");
  return createHmac("sha256", key).update(payload).digest("base64url");
}

export function createCollabSession(inviteId: string) {
  const payload = Buffer.from(JSON.stringify({ inviteId, exp: Math.floor(Date.now() / 1000) + collabSessionMaxAge })).toString("base64url");
  return `${payload}.${signature(payload)}`;
}

export function createAuthorizedPersonSession(personId: string) {
  const payload = Buffer.from(JSON.stringify({ personId, exp: Math.floor(Date.now() / 1000) + collabSessionMaxAge })).toString("base64url");
  return `${payload}.${signature(payload)}`;
}

function parseSession(token?: string) {
  if (!token) return null;
  const [payload, sig, ...extra] = token.split(".");
  if (!payload || !sig || extra.length) return null;
  const expected = Buffer.from(signature(payload));
  const actual = Buffer.from(sig);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return Number.isFinite(parsed.exp) && parsed.exp > Math.floor(Date.now() / 1000) &&
      (typeof parsed.inviteId === "string" || typeof parsed.personId === "string")
      ? parsed as { inviteId?: string; personId?: string; exp: number } : null;
  } catch { return null; }
}

export async function getCollabInviteSession() {
  const jar = await cookies();
  const session = parseSession(jar.get(COLLAB_ACCESS_COOKIE)?.value);
  if (!session) return null;
  if (session.personId) {
    const { data, error } = await getSupabaseAdmin().from("collab_authorized_people")
      .select("id,full_name,artist_name").eq("id", session.personId).maybeSingle();
    return error || !data ? null : { id: data.id, display_name: data.full_name, artist_name: data.artist_name || "", email: "", song_id: null, agreement_type: null, scope: "catalog" as const, source: "authorized_person" as const };
  }
  if (!session.inviteId) return null;
  const db = getSupabaseAdmin();
  let result = await db.from("collaboration_invites")
    .select("id,display_name,artist_name,first_name,last_name,song_id,invite_scope,invitee_email,agreement_type,revoked_at,expires_at")
    .eq("id", session.inviteId).is("revoked_at", null)
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).maybeSingle();
  if (result.error?.code === "42703" && /artist_name/i.test(result.error.message)) {
    result = await db.from("collaboration_invites")
      .select("id,display_name,first_name,last_name,song_id,invite_scope,invitee_email,agreement_type,revoked_at,expires_at")
      .eq("id", session.inviteId).is("revoked_at", null)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).maybeSingle();
  }
  if (result.error?.code === "42703" && /first_name|last_name/i.test(result.error.message)) {
    result = await db.from("collaboration_invites")
      .select("id,display_name,song_id,invite_scope,invitee_email,agreement_type,revoked_at,expires_at")
      .eq("id", session.inviteId).is("revoked_at", null)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).maybeSingle();
  }
  if (result.error || !result.data) return null;
  const invite = result.data as Record<string, any>;
  const email = typeof invite.invitee_email === "string" ? invite.invitee_email.trim().toLowerCase() : "";
  let artistName = typeof invite.artist_name === "string" ? invite.artist_name.trim() : "";
  if (!artistName && email) {
    const profile = await db.from("collaborator_artist_profiles").select("artist_name").eq("email_key", email).maybeSingle();
    if (!profile.error && typeof profile.data?.artist_name === "string") artistName = profile.data.artist_name.trim();
  }
  if (!artistName && !email) {
    const inviteContact = await db.from("collaboration_invites").select("contact_id").eq("id", session.inviteId).maybeSingle();
    const contact = inviteContact.data?.contact_id
      ? await db.from("marketing_contacts").select("email").eq("id", inviteContact.data.contact_id).maybeSingle()
      : { data: null };
    const contactEmail = typeof contact.data?.email === "string" ? contact.data.email.trim().toLowerCase() : "";
    if (contactEmail) {
      const profile = await db.from("collaborator_artist_profiles").select("artist_name").eq("email_key", contactEmail).maybeSingle();
      if (!profile.error && typeof profile.data?.artist_name === "string") artistName = profile.data.artist_name.trim();
    }
  }
  if (!artistName) {
    const candidate = typeof invite.display_name === "string" ? invite.display_name.trim() : "";
    const normalizedCandidate = candidate.toLocaleLowerCase("en-US").replace(/\s+/g, " ");
    const legalNames = [invite.first_name, invite.last_name, [invite.first_name, invite.last_name].filter(Boolean).join(" ")]
      .filter((value): value is string => typeof value === "string" && Boolean(value.trim()))
      .map(value => value.trim().toLocaleLowerCase("en-US").replace(/\s+/g, " "));
    if (candidate && !candidate.includes("@") && !/creative|legacy/i.test(candidate) && !legalNames.includes(normalizedCandidate)) artistName = candidate;
  }
  return { ...invite, artist_name: artistName, scope: invite.invite_scope || (invite.song_id ? "song" : "catalog"), email, source: "invite" as const };
}
