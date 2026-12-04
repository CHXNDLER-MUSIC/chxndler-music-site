import { createHmac, timingSafeEqual } from "node:crypto";

function signingKey() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.OUTREACH_OPT_OUT_SECRET;
  if (!key) throw new Error("Outreach opt-out signing is not configured.");
  return key;
}

export function createOptOutToken(contactId: string, now = Date.now()) {
  const expires = now + 365 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(`${contactId}.${expires}`).toString("base64url");
  const signature = createHmac("sha256", signingKey()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyOptOutToken(token: string, now = Date.now()) {
  const [payload, signature] = token.split(".");
  if (!payload || !signature || token.split(".").length !== 2) return null;
  const expected = createHmac("sha256", signingKey()).update(payload).digest();
  let actual: Buffer;
  try { actual = Buffer.from(signature, "base64url"); } catch { return null; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const [contactId, expiry] = Buffer.from(payload, "base64url").toString().split(".");
    if (!/^[0-9a-f-]{36}$/i.test(contactId) || !/^\d+$/.test(expiry) || Number(expiry) <= now) return null;
    return contactId;
  } catch { return null; }
}
