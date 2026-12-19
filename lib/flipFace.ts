import type { CSSProperties } from "react";

/**
 * Hides whichever side of a flipping badge faces away. Safari can ignore
 * backface-visibility and draw both sides on top of each other, so this works
 * it out from the rotation instead.
 */
export function flipFaceStyle(side: "front" | "back", rotation: number, animating: boolean): CSSProperties {
  const backShowing = Math.cos((rotation * Math.PI) / 180) < 0;
  return {
    backfaceVisibility: "hidden",
    WebkitBackfaceVisibility: "hidden",
    visibility: backShowing === (side === "back") ? "visible" : "hidden",
    // A tapped flip takes 500ms and is edge-on at about 180ms, so swap sides then.
    transition: animating ? "visibility 0s linear 180ms" : "none",
  };
}
