/**
 * Keeps unsent journal text in this browser, so closing the journal or reloading
 * doesn't lose it. One draft per account, for that day's question only.
 */
type Draft = { date: string; element: string; text: string };
const keyFor = (userId?: string | null) => `chx-journal-draft:${userId || "guest"}`;

export function saveJournalDraft(userId: string | null | undefined, draft: Draft) {
  try {
    if (draft.text.trim()) localStorage.setItem(keyFor(userId), JSON.stringify(draft));
    else clearJournalDraft(userId);
  } catch {}
}

/** Falls back to text written before logging in, since casting asks guests to log in first. */
export function readJournalDraft(userId: string | null | undefined, date: string, element: string): string {
  for (const key of new Set([keyFor(userId), keyFor()])) {
    try {
      const draft = JSON.parse(localStorage.getItem(key) || "null") as Draft | null;
      if (draft?.date === date && draft.element === element && typeof draft.text === "string") return draft.text;
    } catch {}
  }
  return "";
}

export function clearJournalDraft(userId: string | null | undefined) {
  try {
    localStorage.removeItem(keyFor(userId));
    localStorage.removeItem(keyFor());
  } catch {}
}
