'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { sfx } from '@/lib/sfx';
import { useReceivedSoulStars } from '@/lib/useReceivedSoulStars';
import { isCelebrationAudioAllowed } from '@/utils/celebrationAudio';
import { getHeartcoinCelebrationRemainingTime } from '@/utils/celebrationQueue';
import { getCelebrationRoot } from '@/utils/celebrationRoot';
import {
  SOUL_STAR_CELEBRATION_EVENT,
  triggerSoulStarCelebration,
  type SoulStarCelebrationDetail,
} from '@/utils/soulStarCelebration';

const POPUP_MS = 3000;

/** Soul Star popup (like the HeartCoin one), plus a notification that stays until dismissed when you receive one. */
export default function SoulStarCelebration() {
  const { user } = useAuth();
  const [queue, setQueue] = useState<SoulStarCelebrationDetail[]>([]);
  const [current, setCurrent] = useState<SoulStarCelebrationDetail | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [root, setRoot] = useState<HTMLElement | null>(null);

  useReceivedSoulStars(user?.id ?? null, useCallback((names: string) => {
    triggerSoulStarCelebration({ kind: 'received', name: names });
  }, []));

  useEffect(() => {
    const onCelebrate = (event: Event) => {
      const { detail } = event as CustomEvent<SoulStarCelebrationDetail>;
      setQueue(previous => [...previous, detail]);
    };
    window.addEventListener(SOUL_STAR_CELEBRATION_EVENT, onCelebrate);
    return () => window.removeEventListener(SOUL_STAR_CELEBRATION_EVENT, onCelebrate);
  }, []);

  // Show one at a time, after any HeartCoin popup
  useEffect(() => {
    if (current || !queue.length) return;
    const wait = getHeartcoinCelebrationRemainingTime();
    const timer = setTimeout(() => {
      const next = queue[0];
      setRoot(getCelebrationRoot());
      setCurrent(next);
      setQueue(previous => previous.slice(1));
      if (next.kind === 'received') setNotice(next.name);
      if (isCelebrationAudioAllowed()) {
        try { sfx.play('star', 0.8); } catch {}
      }
    }, wait ? wait + 300 : 0);
    return () => clearTimeout(timer);
  }, [current, queue]);

  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => setCurrent(null), POPUP_MS);
    return () => clearTimeout(timer);
  }, [current]);

  if (!root || (!current && !notice)) return null;

  return createPortal(
    <>
      {current && (
        <div
          role="status"
          className="fixed inset-0 grid place-items-center pointer-events-none bg-black/30 backdrop-blur-sm heartcoin-backdrop-fade"
          style={{ zIndex: 2147483647, paddingBottom: '10vh' }}
        >
          <div className="flex flex-col items-center px-4 text-center heartcoin-pop">
            <img
              src="/elements/soul-star.webp"
              alt=""
              className="object-contain"
              style={{
                width: 'min(48vw, 14rem)',
                height: 'min(48vw, 14rem)',
                filter: 'drop-shadow(0 0 1.5rem rgba(255,215,0,0.85))',
                animation: 'cardPulse 2s ease-in-out infinite',
              }}
            />
            <p className="mt-4 text-xl font-bold text-white sm:text-2xl" style={{ textShadow: '0 0 0.6rem rgba(255,215,0,0.9)' }}>
              {current.kind === 'given' ? `You gave ${current.name} a Soul Star` : `${current.name} gave you a Soul Star`}
            </p>
          </div>
        </div>
      )}

      {notice && (
        <div
          className="fixed inset-x-0 flex justify-center px-3 pointer-events-none"
          style={{ zIndex: 2147483647, top: 'calc(var(--profile-bar-boundary, 4rem) + 0.5rem)' }}
        >
          <div
            className="pointer-events-auto flex max-w-full items-center gap-3 rounded-2xl px-4 py-2 text-white"
            style={{ background: 'rgba(10,10,30,0.95)', border: '1px solid rgba(255,215,0,0.7)', boxShadow: '0 0 1.25rem rgba(255,215,0,0.4)' }}
          >
            <img src="/elements/soul-star.webp" alt="" className="h-9 w-9 shrink-0 object-contain" />
            <p className="min-w-0 break-words text-sm font-semibold">You got Soul Starred by {notice}</p>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => {
                try { sfx.play('close', 0.6); } catch {}
                setNotice(null);
              }}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-xl hover:bg-white/10"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </>,
    root
  );
}
