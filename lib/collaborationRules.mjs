export const CONTRIBUTION_TYPES = ["Feature / Vocals", "Remix", "Music Video", "Other", "Vocals / Feature", "Production / Remix", "Songwriting"];
export const REQUEST_STATUSES = ["new", "reviewing", "approved", "declined", "returned", "agreement_pending", "signed", "in_progress", "completed", "canceled", "archived"];

export function collaborationSubmissionError(input) {
  const email = typeof input.email === "string" ? input.email.trim() : "";
  if (!(typeof input.songId === "string" && input.songId.trim()) && input.allowSonglessIdea !== true) return "This song link is missing its song information. Reopen the request from the song page.";
  if (input.allowPublicApplication !== true && !(typeof input.inviteId === "string" && /^[0-9a-f-]{36}$/i.test(input.inviteId))) return "Your private invitation session expired. Reopen your invitation and try again.";
  if (!(typeof input.termsVersion === "string" && input.termsVersion.trim().length > 0 && input.termsVersion.trim().length <= 80)) return "The collaboration terms could not be verified. Refresh the page and try again.";
  if (!(typeof input.submissionKey === "string" && /^[0-9a-f-]{36}$/i.test(input.submissionKey))) return "The request token expired. Refresh the page and try again.";
  if (!(typeof input.artistName === "string" && input.artistName.trim().length > 0 && input.artistName.length <= 120)) return "Enter an artist name and try again.";
  if (!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 320)) return "Enter a valid email address and try again.";
  if (!CONTRIBUTION_TYPES.includes(input.contributionType)) return "Choose a collaboration type and try again.";
  if (input.acknowledged !== true) return "Please confirm the collaboration terms before submitting.";
  return "";
}

export function validateCollaborationSubmission(input) {
  return collaborationSubmissionError(input) === "";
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
