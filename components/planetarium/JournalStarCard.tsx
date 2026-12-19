"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { shortDate, type JournalStar } from "@/hooks/useJournalStars";
import { sfx } from "@/lib/sfx";
import styles from "./JournalStarCard.module.css";

/** Shown while the pointer is on a star: whose it is and when. */
export function JournalStarTooltip({ star, x, y }: { star: JournalStar; x: number; y: number }) {
  return createPortal(
    <div className={styles.tooltip} style={{ left: x, top: y }}>
      <img src="/elements/soul-star.webp" alt="" className={styles.tooltipStar} />
      <span className={styles.name}>{star.name}</span>
      <span className={styles.date}>{shortDate(star.date)}</span>
    </div>,
    document.body,
  );
}

/** Opened by clicking a star: the day's prompt and what its author wrote. */
export function JournalStarCard({ star, onClose }: { star: JournalStar; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onCloseRef.current(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const close = () => {
    try { sfx.play("close", 0.6); } catch {}
    onClose();
  };

  return createPortal(
    <div className={styles.backdrop} onClick={event => { event.stopPropagation(); if (event.target === event.currentTarget) close(); }}>
      <div className={styles.card} role="dialog" aria-modal="true" aria-label={`Soul star from ${star.name}`}>
        <header className={styles.header}>
          <img src="/elements/soul-star.webp" alt="" className={styles.cardStar} />
          <div className={styles.who}>
            <p className={styles.name}>{star.name}</p>
            <p className={styles.date}>{shortDate(star.date)}</p>
          </div>
          <button ref={closeRef} type="button" className={styles.close} onClick={close} aria-label="Close">
            <X size={20} aria-hidden />
          </button>
        </header>
        {star.prompt && <p className={styles.prompt}>{star.prompt}</p>}
        <p className={styles.response}>{star.response}</p>
      </div>
    </div>,
    document.body,
  );
}
