// Accounts allowed to bypass song gating in the UI (unreleased, time-locked, next-drop).
const ADMIN_EMAILS = ['alien@chxndler.world', 'cgpierce@me.com', 'contact@alien.world'];
const ADMIN_SITE_EMAIL = 'alien@chxndler.world';

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export function isAdminSiteEmail(email?: string | null): boolean {
  return email?.trim().toLowerCase() === ADMIN_SITE_EMAIL;
}
