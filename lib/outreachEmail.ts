export type OutreachEmailData = {
  recipientName: string;
  recipientFirstName: string;
  songTitle: string;
  coverUrl?: string | null;
  invitationUrl: string;
  message: string;
  subject?: string;
  previewText?: string;
  ctaText?: string;
  testLabel?: string;
  optOutUrl?: string | null;
};

export function composeOutreachMessage(pitch: string, firstName: string, songTitle: string, released: boolean, releaseDate?: string | null) {
  const cleanPitch = pitch.replace(/\{\{\s*[^}]+\s*\}\}/g, "").replace(/^\s*(?:https?:\/\/\S+|(?:here(?:’|'| i)s|open|listen to)[^\n]*private invitation[^\n]*)\s*$/gim, "").trim();
  if (/^(?:hey|hi|hello)\b/i.test(cleanPitch)) return cleanPitch;
  return [
    `Hey ${firstName || "there"},`,
    "I'm CHXNDLER, an independent alternative pop artist based in Brooklyn.",
    cleanPitch,
    released ? "I've put together a private listening experience for you to explore the song and the world behind it." : `I've put together a private early listening experience for you to hear ${songTitle || "the song"} ahead of its release${releaseDate ? ` on ${releaseDate}` : ""}.`,
  ].filter(Boolean).join("\n\n");
}

const pink = "#FD52AF";
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));

export function publicSiteUrl() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || "https://chxndler.world";
  try {
    const parsed = new URL(configured);
    if (parsed.protocol === "https:" && !/(localhost|127\.0\.0\.1|0\.0\.0\.0)/i.test(parsed.hostname)) return parsed.origin;
  } catch { /* Use the production domain when a local or invalid URL is configured. */ }
  return "https://chxndler.world";
}

export function resolvePublicAsset(path?: string | null) {
  if (!path) return "";
  try {
    const url = new URL(path, publicSiteUrl());
    return url.protocol === "https:" ? url.toString() : "";
  } catch { return ""; }
}

export function renderOutreachEmailHtml(data: OutreachEmailData) {
  const base = publicSiteUrl();
  const logo = `${base}/email/logo.webp`;
  const signature = `${base}/elements/PINK%20SIGNATURE.png`;
  const cover = resolvePublicAsset(data.coverUrl);
  const recipient = escapeHtml(data.recipientName || data.recipientFirstName || "friend");
  const title = escapeHtml(data.songTitle || "A song from CHXNDLER");
  const message = escapeHtml(data.message).replace(/\r?\n/g, "<br>");
  const cta = escapeHtml(data.ctaText || "Open Your Private Invitation →");
  const preview = escapeHtml(data.previewText || "A private listening experience, prepared for you.");
  const invite = escapeHtml(data.invitationUrl);
  const optOut = data.optOutUrl ? `<p style="margin:0"><a href="${escapeHtml(data.optOutUrl)}" style="color:#888890;text-decoration:underline">Opt out of outreach emails</a></p>` : "";
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${escapeHtml(data.subject || "A private invitation from CHXNDLER")}</title></head><body style="margin:0;padding:0;background:#0B0B0E;color:#F5F3F6;font-family:Arial,Helvetica,sans-serif"><div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${preview}&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#0B0B0E"><tr><td align="center" style="padding:28px 14px 36px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;margin:0 auto"><tr><td align="center" style="padding:0 0 20px"><img src="${logo}" width="48" height="48" alt="Heartverse" style="display:block;width:48px;height:48px;object-fit:contain;border:0"></td></tr><tr><td align="center" style="padding:0 8px 22px;color:${pink};font-size:13px;line-height:19px;font-weight:bold;letter-spacing:1.2px">A PRIVATE INVITATION FOR ${recipient.toUpperCase()}</td></tr>${cover ? `<tr><td align="center" style="padding:0 0 15px"><a href="${invite}" style="text-decoration:none"><img src="${escapeHtml(cover)}" width="160" height="160" alt="${title} song cover" style="display:block;width:160px;height:160px;max-width:100%;object-fit:cover;border-radius:8px;border:0"></a></td></tr>` : ""}<tr><td align="center" style="padding:0 0 24px"><div style="color:#F5F3F6;font-size:19px;line-height:25px;font-weight:bold">${title}</div><div style="padding-top:4px;color:#A7A4AA;font-size:13px;line-height:19px">CHXNDLER</div></td></tr>${data.testLabel ? `<tr><td style="padding:0 0 12px;color:${pink};font-size:11px;font-weight:bold;letter-spacing:1px">${escapeHtml(data.testLabel)}</td></tr>` : ""}<tr><td style="color:#E8E5E9;font-size:15px;line-height:25px;text-align:left">${message}</td></tr><tr><td align="center" style="padding:25px 0 7px"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" bgcolor="${pink}" style="border-radius:8px"><a href="${invite}" style="display:inline-block;padding:15px 22px;color:#09090C;font-size:15px;line-height:20px;font-weight:bold;text-decoration:none;border-radius:8px">${cta}</a></td></tr></table></td></tr><tr><td align="center" style="padding:4px 0 26px;color:#8E8A91;font-size:12px;line-height:18px">Listen to the song. Discover the story.</td></tr><tr><td style="padding:0 0 22px;color:#E8E5E9;font-size:14px;line-height:23px;text-align:left">Thanks for listening,<br><img src="${signature}" width="142" height="44" alt="CHXNDLER" style="display:block;width:142px;height:44px;object-fit:contain;object-position:left center;border:0;margin-top:5px"></td></tr><tr><td style="border-top:1px solid #29272D;padding:17px 0 0;text-align:center;color:#89858D;font-size:10px;line-height:17px;letter-spacing:1.3px">BROADCASTING FROM THE HEARTVERSE<br><a href="https://chxndler.world" style="color:#B6B1BA;text-decoration:none;letter-spacing:0">chxndler.world</a>${optOut ? `<div style="padding-top:12px;font-size:10px;letter-spacing:0">${optOut}</div>` : ""}</td></tr></table></td></tr></table></body></html>`;
}

export function renderOutreachEmailText(data: OutreachEmailData) {
  return `${data.testLabel ? `${data.testLabel}\n\n` : ""}A PRIVATE INVITATION FOR ${data.recipientName || data.recipientFirstName || "friend"}\n\n${data.songTitle || "A song from CHXNDLER"}\nCHXNDLER\n\n${data.message}\n\n${data.ctaText || "Open Your Private Invitation →"}: ${data.invitationUrl}\n\nListen to the song. Discover the story.\n\nThanks for listening,\nCHXNDLER\n\nBROADCASTING FROM THE HEARTVERSE\nhttps://chxndler.world${data.optOutUrl ? `\n\nOpt out of outreach emails: ${data.optOutUrl}` : ""}`;
}
