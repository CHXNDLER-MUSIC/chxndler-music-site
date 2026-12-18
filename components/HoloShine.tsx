"use client";

import React from "react";
import { useTiltSpinCardTilt } from "@/components/TiltSpinCard";

/**
 * The holographic light band shared by the collectible cards and cover art.
 * It slides across as the surrounding TiltSpinCard is tilted or spun and is
 * invisible when held flat. The caller sizes it and lays it over the artwork.
 */
export default function HoloShine({
  rotation = 0,
  travel = 50,
  className,
  style,
}: {
  /** Full rotateY in degrees, for cards that spin. */
  rotation?: number;
  /** How far the band slides at full tilt. At 50 it leaves the artwork; use less
   * for art that stops at a small tilt, so the light stays on it. */
  travel?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const tilt = useTiltSpinCardTilt();

  // How far the card is turned away from flat, each axis in -1..1
  const tiltY = tilt
    ? tilt.enableSpin
      ? Math.sin((rotation * Math.PI) / 180)
      : tilt.rotateY / (tilt.maxRotateY || 1)
    : 0;
  const tiltX = tilt ? tilt.rotateX / (tilt.maxRotateX || 1) : 0;

  return (
    <div
      aria-hidden
      data-holo-shine=""
      className={className}
      style={{
        pointerEvents: "none",
        background:
          "linear-gradient(115deg, transparent 28%, rgba(255,255,255,0.55) 46%, rgba(255,255,255,0.18) 53%, transparent 68%)",
        backgroundSize: "250% 250%",
        backgroundPosition: `${50 + tiltY * travel}% ${50 + tiltX * travel}%`,
        mixBlendMode: "screen",
        opacity: Math.min(1, Math.hypot(tiltX, tiltY)) * 0.6,
        transition: tilt?.isInteracting ? "none" : "opacity 400ms ease, background-position 400ms ease",
        ...style,
      }}
    />
  );
}
