"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

export interface JournalStar {
  id: string;
  element: string;
  /** YYYY-MM-DD */
  date: string;
  name: string;
  prompt: string;
  response: string;
}

const MAX_STARS = 500;

/** Journal entries to show as stars: every public one, plus the signed-in user's own private ones. */
async function loadJournalStars(): Promise<JournalStar[]> {
  const { data: { session } } = await supabaseBrowser.auth.getSession();
  const query = supabaseBrowser
    .from("soul_journal_entries")
    .select("entry_id, user_id, author_name, element, entry_date, prompt, entry_text")
    .order("entry_date", { ascending: false })
    .limit(MAX_STARS);
  const { data, error } = await (session
    ? query.or(`is_public.eq.true,user_id.eq.${session.user.id}`)
    : query.eq("is_public", true));
  if (error) throw error;

  const entries = (data || []).filter(entry => entry.element && entry.entry_text?.trim());
  // The name saved on an entry goes out of date when its author renames themself.
  const { data: profiles } = await supabaseBrowser
    .from("public_profiles_table")
    .select("id, name")
    .in("id", [...new Set(entries.map(entry => entry.user_id))]);
  const names = new Map((profiles || []).map(profile => [profile.id, profile.name]));

  return entries.map(entry => ({
    id: entry.entry_id,
    element: entry.element.toLowerCase(),
    date: entry.entry_date,
    name: names.get(entry.user_id) || entry.author_name || "Alien",
    prompt: entry.prompt || "",
    response: entry.entry_text,
  }));
}

/** Reloads after signing in or out, and when a journal entry is cast into the stars. */
export function useJournalStars(): JournalStar[] {
  const [stars, setStars] = useState<JournalStar[]>([]);

  useEffect(() => {
    let latest = 0;
    const load = () => {
      const request = ++latest;
      loadJournalStars()
        .then(next => { if (request === latest) setStars(next); })
        .catch(cause => console.error("[journal stars] Could not load entries:", cause));
    };
    load();
    // Deferred: Supabase calls inside this callback can deadlock.
    const { data: { subscription } } = supabaseBrowser.auth.onAuthStateChange(event => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") setTimeout(load, 0);
    });
    window.addEventListener("journalCompleted", load);
    return () => {
      latest = -1;
      subscription.unsubscribe();
      window.removeEventListener("journalCompleted", load);
    };
  }, []);

  return stars;
}

/** "2026-12-18" becomes "12/18/26". */
export function shortDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${Number(month)}/${Number(day)}/${year.slice(-2)}`;
}
