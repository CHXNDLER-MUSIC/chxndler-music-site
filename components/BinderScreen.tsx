"use client";

import { ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Lock, X } from "lucide-react";
import type { BinderSlot } from "@/hooks/useBinderSlots";
import { CARD_THUMB_IMG_STYLE } from "@/lib/cardStyle";
import { getCardImageUrl } from "@/lib/supabaseCardUrl";
import { sfx } from "@/lib/sfx";
import styles from "./BinderScreen.module.css";

const SWIPE_DISTANCE_PX = 50;

const play = (name: Parameters<typeof sfx.play>[0], volume: number) => {
  try { sfx.play(name, volume); } catch {}
};

interface BinderScreenProps {
  collectedCount: number;
  onClose: () => void;
  /** Expanded card view. Covers the whole Binder while set. */
  detail?: ReactNode;
  onCloseDetail: () => void;
  children: ReactNode;
}

/** Opaque, full-screen home of the Digital Card Binder, below the main nav. */
export default function BinderScreen({ collectedCount, onClose, detail, onCloseDetail, children }: BinderScreenProps) {
  const screenRef = useRef<HTMLDivElement>(null);
  const hasDetail = Boolean(detail);

  const dismiss = () => {
    play("close", 0.8);
    if (hasDetail) onCloseDetail();
    else onClose();
  };
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  // Hold the page behind still, and hand focus back on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    screenRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previousOverflow;
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isOnTop(screenRef.current)) dismissRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return createPortal(
    <>
      <div className={styles.navBacking} aria-hidden />
      <div
        ref={screenRef}
        className={styles.screen}
        role="dialog"
        aria-modal="true"
        aria-label="Digital Card Binder"
        tabIndex={-1}
        data-binder-screen
      >
        <div className={`${styles.scroll} ${hasDetail ? styles.hidden : ""}`}>
          <div className={styles.content}>
            <header className={styles.header}>
              <img src="/elements/binder.webp" alt="" className={styles.icon} draggable={false} />
              <h2 className={styles.title}>DIGITAL CARD BINDER</h2>
              <p className={styles.subtitle}>Your collection from across the Heartverse.</p>
              <p className={styles.count}>CARDS COLLECTED: {collectedCount}</p>
            </header>
            {children}
          </div>
        </div>

        {hasDetail && <div className={styles.detail}>{detail}</div>}

        <button
          type="button"
          className={styles.close}
          onClick={dismiss}
          onMouseEnter={() => play("hover", 0.3)}
          aria-label={hasDetail ? "Back to Binder" : "Close Binder"}
        >
          <X size={22} aria-hidden />
        </button>
      </div>
    </>,
    document.body
  );
}

interface BinderPagesProps {
  slots: BinderSlot[];
  pageIndex: number;
  totalPages: number;
  onPageChange: (pageIndex: number) => void;
  onOpenCard: (slot: BinderSlot) => void;
  onOpenEmptySlot: () => void;
  /** False while an expanded card covers the pages. */
  active: boolean;
}

/** One six-card binder page with its arrows, swipe, and page indicator. */
export function BinderPages({ slots, pageIndex, totalPages, onPageChange, onOpenCard, onOpenEmptySlot, active }: BinderPagesProps) {
  const [direction, setDirection] = useState<"next" | "prev" | null>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const turn = (step: 1 | -1) => {
    const target = pageIndex + step;
    if (target < 0 || target >= totalPages) return;
    play("click", 0.7);
    setDirection(step === 1 ? "next" : "prev");
    onPageChange(target);
  };
  const turnRef = useRef(turn);
  turnRef.current = turn;

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (!isOnTop(bookRef.current?.closest("[data-binder-screen]") ?? null)) return;
      event.preventDefault();
      turnRef.current(event.key === "ArrowRight" ? 1 : -1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active]);

  return (
    <>
      <div
        ref={bookRef}
        className={styles.book}
        onTouchStart={(event) => {
          const touch = event.touches[0];
          touchStart.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          touchStart.current = null;
          if (!start) return;
          const dx = event.changedTouches[0].clientX - start.x;
          const dy = event.changedTouches[0].clientY - start.y;
          if (Math.abs(dx) < SWIPE_DISTANCE_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
          turn(dx < 0 ? 1 : -1);
        }}
        onTouchCancel={() => { touchStart.current = null; }}
      >
        <button
          type="button"
          className={`${styles.arrow} ${styles.prev}`}
          onClick={() => turn(-1)}
          onMouseEnter={() => play("hover", 0.3)}
          disabled={pageIndex === 0}
          aria-label="Previous page"
        >
          <ChevronLeft size={22} aria-hidden />
        </button>

        <div
          key={pageIndex}
          className={`${styles.grid} ${direction === "next" ? styles.turnNext : direction === "prev" ? styles.turnPrev : ""}`}
        >
          {slots.map((slot) =>
            slot.card_id && slot.card_name ? (
              <button
                key={slot.slot_index}
                type="button"
                className={`${styles.slot} ${styles.collected}`}
                onClick={() => { if (slot.is_unlocked) onOpenCard(slot); }}
                onMouseEnter={() => play("hover", 0.3)}
                aria-label={`Open ${slot.card_name} card`}
              >
                <img
                  src={getCardImageUrl(slot.card_name)}
                  alt=""
                  style={CARD_THUMB_IMG_STYLE}
                  draggable={false}
                  onError={(event) => {
                    const fallback = getCardImageUrl("CHXNDLER");
                    if (event.currentTarget.src !== fallback) event.currentTarget.src = fallback;
                  }}
                />
              </button>
            ) : (
              <button
                key={slot.slot_index}
                type="button"
                className={`${styles.slot} ${styles.undiscovered}`}
                onClick={() => { if (slot.is_unlocked) onOpenEmptySlot(); }}
                onMouseEnter={() => play("hover", 0.3)}
                title={slot.is_unlocked ? undefined : "Claim Element of the Day to unlock"}
              >
                <Lock className={styles.lock} strokeWidth={1.5} aria-hidden />
                UNDISCOVERED
              </button>
            )
          )}
        </div>

        <button
          type="button"
          className={`${styles.arrow} ${styles.next}`}
          onClick={() => turn(1)}
          onMouseEnter={() => play("hover", 0.3)}
          disabled={pageIndex >= totalPages - 1}
          aria-label="Next page"
        >
          <ChevronRight size={22} aria-hidden />
        </button>
      </div>

      <footer className={styles.footer}>
        <p className={styles.page} aria-live="polite">{pageIndex + 1} / {totalPages}</p>
        <p className={styles.hint}>Discover and collect cards throughout the Heartverse.</p>
      </footer>
    </>
  );
}

/** Wraps the older single-element card browser so it keeps a readable width. */
export function BinderCollection({ children }: { children: ReactNode }) {
  return <div className={styles.collection}>{children}</div>;
}

// The store and celebrations open over the Binder; keys belong to them then.
function isOnTop(screen: Element | null) {
  if (!screen) return false;
  const top = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
  return Boolean(top && screen.contains(top));
}
