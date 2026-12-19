"use client";

import React, { useEffect, useRef, useState } from "react";
import MediaViewerModal from "./MediaViewerModal";
import TiltSpinCard, { type TiltSpinCardControls } from "@/components/TiltSpinCard";
import TradingCardFace from "@/components/TradingCardFace";
import { CARD_ASPECT_RATIO } from "@/lib/cardStyle";
import { getCardImageUrl } from "@/lib/supabaseCardUrl";
import { useInteractionSound } from "./useInteractionSound";
import { sfx } from "@/lib/sfx";

/**
 * The clickable collectible card in the "Collectible" section. The teaser
 * button just opens the popout; the popout itself mirrors the
 * CHXNDLERverse/Heartverse card experience on chxndler.world (see
 * CoverHologram + TiltSpinCard) — a gently floating card you can drag to
 * tilt/spin, and tap to flip to its back. The back is the same universal
 * CHXNDLER card-back art used for every card in the Heartverse (getCardImageUrl
 * "BACK"), not brand content, so it needs no per-brand asset and stays
 * consistent across every future /brands/[slug] pitch.
 */
export default function CollectibleViewer({
  src,
  songTitle,
  accent,
  onError,
  variants = [],
  activeVariantKey = "electric",
  inline = false,
}: {
  src: string;
  songTitle: string;
  accent: string;
  onError?: () => void;
  variants?: Array<{ key: string; label: string; src: string }>;
  activeVariantKey?: string;
  /** Shows the card you can drag right on the page, with no popout. */
  inline?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [cardRotation, setCardRotation] = useState(0);
  const [isAnimatingFlip, setIsAnimatingFlip] = useState(false);
  const [modalVariantKey, setModalVariantKey] = useState(activeVariantKey);
  const tiltControlsRef = useRef<TiltSpinCardControls | null>(null);
  const { playHover, playClick } = useInteractionSound();
  const modalSrc = variants.find(variant => variant.key === modalVariantKey)?.src || src;

  useEffect(() => {
    if (!open) setModalVariantKey(activeVariantKey);
  }, [activeVariantKey, open]);

  // Reset to front-facing, untilted whenever the popout is reopened.
  useEffect(() => {
    if (!open) {
      setCardRotation(0);
      setIsAnimatingFlip(false);
    }
  }, [open]);

  const handleFlip = () => {
    try {
      sfx.play("flip", 0.5);
    } catch {
      // Missing/unavailable asset — never block the interaction it's attached to.
    }
    setIsAnimatingFlip(true);
    // Goes through the hook's own rotation tracking (not a local +180) so a
    // drag right after a flip continues from the angle actually on screen
    // instead of snapping back to wherever the last drag left off.
    tiltControlsRef.current?.addSpinRotation(180);
    setTimeout(() => setIsAnimatingFlip(false), 500);
  };

  const versionTabs = variants.length > 1 && <nav className="relative z-20 flex max-w-full gap-1 overflow-x-auto rounded-full border border-white/15 bg-black/70 p-1 backdrop-blur-md" aria-label="Collectible card version">
    {variants.map(variant => {
      const variantAccent = variant.key === "acoustic" ? "#38B6FF" : variant.key === "electric" || variant.key.startsWith("remix-") ? "#F2EF1D" : accent;
      return <button key={variant.key} type="button" aria-pressed={modalVariantKey === variant.key} onClick={() => { setModalVariantKey(variant.key); setCardRotation(0); setIsAnimatingFlip(false); playClick(); }} onMouseEnter={playHover} className="shrink-0 whitespace-nowrap rounded-full px-3 py-2 text-[0.65rem] font-extrabold uppercase tracking-wide transition-colors" style={modalVariantKey === variant.key ? { color: variantAccent, backgroundColor: `${variantAccent}24`, boxShadow: `inset 0 0 0 1px ${variantAccent}88` } : { color: "rgba(255,255,255,.72)" }}>{variant.label}</button>;
    })}
  </nav>;
  const draggableCard = (width: string) => <div className="relative collectible-float" style={{ aspectRatio: CARD_ASPECT_RATIO, width }}>
    <TiltSpinCard
      className="relative w-full h-full"
      style={{ backgroundColor: "transparent" }}
      maxRotateX={10}
      sensitivity={0.3}
      returnDuration={400}
      enableSpin
      spinSensitivity={0.8}
      onRotationChange={setCardRotation}
      onClick={handleFlip}
      controlsRef={tiltControlsRef}
    >
      <TradingCardFace
        src={modalSrc}
        alt={`${songTitle} ${variants.find(variant => variant.key === modalVariantKey)?.label || "Electric"} collectible card`}
        rotation={cardRotation}
        animating={isAnimatingFlip}
      />
      <TradingCardFace
        src={getCardImageUrl("BACK")}
        alt={`${songTitle} collectible card back`}
        rotation={cardRotation + 180}
        animating={isAnimatingFlip}
      />
    </TiltSpinCard>
    <style jsx>{`
      .collectible-float {
        animation: collectibleCardFloat 3s ease-in-out infinite;
      }
      @keyframes collectibleCardFloat {
        0%,
        100% {
          transform: translateY(0);
        }
        50% {
          transform: translateY(-8px);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .collectible-float {
          animation: none;
        }
      }
    `}</style>
  </div>;

  // The height left over after the tabs, label and track bar around it.
  if (inline) return <div className="flex w-full flex-col items-center gap-4">
    {versionTabs}
    {draggableCard("min(100%, 26rem, max(14rem, calc((100dvh - 19rem) * 63 / 88)))")}
  </div>;

  return (
    <div className="w-full max-w-[22rem] sm:max-w-[26rem]">
      <button
        type="button"
        onClick={() => {
          playClick();
          setOpen(true);
        }}
        onMouseEnter={playHover}
        aria-haspopup="dialog"
        aria-label={`View ${songTitle} collectible card`}
        className="group relative block w-full aspect-[5/7] rounded-[1.5rem] overflow-hidden cursor-pointer shadow-[0_3rem_6rem_-2rem_rgba(0,0,0,0.4)] transition-transform duration-300 ease-out hover:-translate-y-[0.5rem] hover:scale-[1.03] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:hover:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[0.25rem]"
        style={{ backgroundColor: "transparent", outlineColor: accent }}
      >
        <img
          src={src}
          alt={`${songTitle} collectible card`}
          className="w-full h-full object-contain"
          onError={onError}
          data-no-lazy="" // see ui.tsx SectionShell for why
        />
        <span
          className="pointer-events-none absolute inset-0 rounded-[1.5rem] opacity-0 group-hover:opacity-100 transition-opacity duration-300"
          aria-hidden="true"
          style={{ boxShadow: `0 0 0 0.125rem ${accent}80, 0 1.5rem 3rem -0.75rem ${accent}66` }}
        />
        <span
          className="absolute bottom-[1rem] inset-x-[1rem] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-sm py-[0.5rem] text-[0.75rem] font-bold tracking-[0.1em] uppercase text-white opacity-0 group-hover:opacity-100 transition-opacity duration-300"
          aria-hidden="true"
        >
          ⤢ Inspect Card
        </span>
      </button>

      <MediaViewerModal
        open={open}
        onClose={() => setOpen(false)}
        label={songTitle}
        kind="Collectible Card"
        hideHeader
        accent={accent}
        maxWidthClassName="max-w-[max(24rem,calc((100dvh-5.5rem)*63/88+2rem))]"
        fullHeight
      >
        {/* Version tabs sit left of the close button; the card takes the rest of the screen. */}
        <div className="flex h-[100dvh] flex-col px-4 pb-4">
        <div className="flex h-[4.5rem] shrink-0 items-center pr-12">
        {versionTabs}
        </div>
        <div className="grid min-h-0 flex-1 place-items-center">
        {draggableCard("min(100%, calc((100dvh - 5.5rem) * 63 / 88))")}
        </div>
        </div>
      </MediaViewerModal>
    </div>
  );
}
