/** Soul Star popup, shown when you give a star or someone stars your journal entry. */
export interface SoulStarCelebrationDetail {
  kind: 'given' | 'received';
  /** Who got the star ("given"), or who sent it ("received"). */
  name: string;
}

export const SOUL_STAR_CELEBRATION_EVENT = 'soul-star-celebration';

export function triggerSoulStarCelebration(detail: SoulStarCelebrationDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SOUL_STAR_CELEBRATION_EVENT, { detail }));
}
