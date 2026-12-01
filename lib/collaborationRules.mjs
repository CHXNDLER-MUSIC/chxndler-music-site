export const CONTRIBUTION_TYPES = ["Feature / Vocals", "Remix", "Music Video", "Other", "Vocals / Feature", "Production / Remix", "Songwriting"];
export const REQUEST_STATUSES = ["new", "reviewing", "approved", "declined", "returned", "agreement_pending", "signed", "in_progress", "completed", "canceled", "archived"];

export function validateCollaborationSubmission(input) {
  const email = typeof input.email === "string" ? input.email.trim() : "";
  return Boolean(
    (typeof input.songId === "string" && input.songId.trim() || input.allowSonglessIdea === true) &&
    (input.allowPublicApplication === true || (typeof input.inviteId === "string" && /^[0-9a-f-]{36}$/i.test(input.inviteId))) &&
    typeof input.termsVersion === "string" && input.termsVersion.trim().length > 0 && input.termsVersion.trim().length <= 80 &&
    typeof input.submissionKey === "string" && /^[0-9a-f-]{36}$/i.test(input.submissionKey) &&
    typeof input.artistName === "string" && input.artistName.trim().length > 0 && input.artistName.length <= 120 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 320 &&
    CONTRIBUTION_TYPES.includes(input.contributionType) && input.acknowledged === true
  );
}

export function canMarkAgreementSigned({ signedVerified, agreementPath, verifiedDocumentExists }) {
  return signedVerified === true && verifiedDocumentExists === true && typeof agreementPath === "string" && agreementPath.trim().length > 0;
}

export function canReleaseConditionalRoyalty({ agreementStatus, signedTemplateVersion, songReleased }) {
  return agreementStatus === "signed" && Number(signedTemplateVersion) >= 8 && songReleased !== true;
}

const STATUS_TRANSITIONS = {
  new: ["reviewing", "approved", "declined", "canceled"],
  reviewing: ["approved", "declined", "canceled"],
  approved: ["agreement_pending", "declined", "returned", "canceled"],
  agreement_pending: ["signed", "returned", "declined", "canceled"],
  returned: ["approved", "declined", "canceled"],
  signed: ["in_progress", "canceled"],
  in_progress: ["completed", "canceled"],
  declined: ["archived"],
  completed: ["archived"],
  canceled: ["archived"],
  archived: [],
};
export function canTransitionCollaborationStatus(current, next) {
  return current === next || Boolean(STATUS_TRANSITIONS[current]?.includes(next));
}

export function isValidCollaborationInvite({ exists, revokedAt, expiresAt, collaborationEnabled, now = Date.now() }) {
  if (exists !== true || revokedAt) return false;
  if (collaborationEnabled !== true) return false;
  if (expiresAt) {
    const expiry = new Date(expiresAt).getTime();
    if (!Number.isFinite(expiry) || expiry <= now) return false;
  }
  return true;
}

export function isConfiguredAdmin(email, configuredEmail) {
  return typeof email === "string" && typeof configuredEmail === "string" &&
    configuredEmail.trim().length > 0 && email.trim().toLowerCase() === configuredEmail.trim().toLowerCase();
}
