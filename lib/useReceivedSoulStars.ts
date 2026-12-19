'use client';

import { useEffect, useRef } from 'react';
import { supabaseBrowser } from '@/lib/supabase-browser';

const POLL_MS = 30_000;

interface StarRow {
  entry_id: string;
  user_id: string;
  created_at: string;
}

/** What this device has already announced. `pairs` stops a star that is removed and re-added from repeating. */
interface SeenStars {
  since: string;
  pairs: string[];
}

const storageKey = (userId: string) => `heartverse_soul_stars_seen_${userId}`;

function readSeen(userId: string): SeenStars | null {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(userId)) || 'null');
    return stored?.since && Array.isArray(stored.pairs) ? stored : null;
  } catch {
    return null;
  }
}

function writeSeen(userId: string, seen: SeenStars): void {
  try { localStorage.setItem(storageKey(userId), JSON.stringify(seen)); } catch {}
}

/** "Luna", "Luna and Sol", or "Luna and 3 others" */
function joinNames(names: string[]): string {
  if (names.length <= 2) return names.join(' and ');
  return `${names[0]} and ${names.length - 1} others`;
}

/** Calls onReceived with who starred your journal entries, including stars that came in while you were away. */
export function useReceivedSoulStars(userId: string | null, onReceived: (names: string) => void): void {
  const onReceivedRef = useRef(onReceived);
  useEffect(() => { onReceivedRef.current = onReceived; }, [onReceived]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let checking = false;

    const check = async () => {
      if (checking || document.hidden) return;
      checking = true;
      try {
        const seen = readSeen(userId);
        let query = supabaseBrowser
          .from('journal_entry_stars')
          .select('entry_id, user_id, created_at, soul_journal_entries!inner(user_id)')
          .eq('soul_journal_entries.user_id', userId)
          .neq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(50);
        if (seen) query = query.gt('created_at', seen.since);

        const { data, error } = await query;
        if (cancelled || error || !data) return;
        const rows = data as unknown as StarRow[];

        // First visit on this device: remember existing stars without announcing old ones.
        const pairs = new Set(seen?.pairs);
        const fresh = seen ? rows.filter(row => !pairs.has(`${row.entry_id}:${row.user_id}`)) : [];
        rows.forEach(row => pairs.add(`${row.entry_id}:${row.user_id}`));
        writeSeen(userId, {
          since: rows[0]?.created_at ?? seen?.since ?? new Date(0).toISOString(),
          pairs: [...pairs].slice(-200),
        });
        if (!fresh.length) return;

        const senderIds = [...new Set(fresh.map(row => row.user_id))];
        const { data: profiles } = await supabaseBrowser
          .from('public_profiles_table')
          .select('id, name')
          .in('id', senderIds);
        if (cancelled) return;
        const nameById = new Map((profiles || []).map(profile => [profile.id, profile.name]));
        onReceivedRef.current(joinNames(senderIds.map(id => nameById.get(id) || 'An alien')));
      } finally {
        checking = false;
      }
    };

    void check();
    const timer = setInterval(() => void check(), POLL_MS);
    const onVisible = () => void check();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [userId]);
}
