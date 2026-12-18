"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { parseYouTubeId, toAutoplayingYouTubeEmbed } from "@/lib/youtube";

// YouTube player states.
const UNSTARTED = -1;
const PLAYING = 1;
const BUFFERING = 3;

/**
 * A song's cockpit sky video as a dimmed, muted, looping backdrop that
 * fills its container as ambient scenery, without accepting user input.
 * Same embed + poster approach as SkyboxVideo: the YouTube thumbnail shows
 * until the video is actually playing, then the video fades in. A slow player
 * is waited for, and one the browser blocked or paused is started again.
 * Reduced-motion users get the still frame only, as does everyone when `still`
 * is set: the player is then never loaded, and the image is the sharpest one.
 *
 * Layout uses grid stacking and container units rather than absolute
 * positioning: `container-type: size` also keeps the oversized 16:9 iframe
 * from affecting the height of the box it sits in.
 */
export default function SkyVideoBackground(props: { url: string; posterUrl?: string; still?: boolean }) {
  // Keyed so a new song never inherits the previous video's state.
  return <SkyVideo key={props.url} {...props} />;
}

function SkyVideo({ url, posterUrl, still = false }: { url: string; posterUrl?: string; still?: boolean }) {
  const reduceMotion = useReducedMotion();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [noLargeThumb, setNoLargeThumb] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const { embedUrl, thumbUrl } = useMemo(() => {
    const id = parseYouTubeId(url);
    return {
      embedUrl: still ? null : toAutoplayingYouTubeEmbed(url),
      thumbUrl: id ? `https://i.ytimg.com/vi/${id}/${still && !noLargeThumb ? "maxresdefault" : "hqdefault"}.jpg` : null,
    };
  }, [url, still, noLargeThumb]);

  useEffect(() => {
    if (reduceMotion || !embedUrl || failed) return;
    let connected = false;
    let playerState: number | null = null;
    let duration = 0;
    let rewindTimer = 0;
    const send = (message: object) => frameRef.current?.contentWindow?.postMessage(JSON.stringify(message), "https://www.youtube.com");
    const keepPlaying = () => {
      if (document.hidden) return;
      if (!connected) { send({ event: "listening", id: "sky-background" }); return; }
      if (playerState === PLAYING || playerState === BUFFERING) return;
      send({ event: "command", func: "mute", args: [] });
      send({ event: "command", func: "playVideo", args: [] });
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow || event.origin !== "https://www.youtube.com") return;
      let message: { event?: string; info?: number | { playerState?: number; currentTime?: number; duration?: number } | null };
      try { message = typeof event.data === "string" ? JSON.parse(event.data) : event.data; } catch { return; }
      if (!message?.event) return;
      connected = true;
      if (message.event === "onError") { setFailed(true); setReady(false); return; }
      const info = typeof message.info === "object" ? message.info : null;
      if (info?.duration) duration = info.duration;
      // Rewind just before the end: letting YouTube loop reloads the player,
      // which flashes black with a spinner every few seconds on short clips.
      // Timed from the last known position, because position updates are uneven.
      if (typeof info?.currentTime === "number" && duration > 2) {
        window.clearTimeout(rewindTimer);
        rewindTimer = window.setTimeout(() => {
          if (playerState === PLAYING) send({ event: "command", func: "seekTo", args: [0, true] });
        }, Math.max(0, duration - info.currentTime - 0.5) * 1000);
      }
      const state = message.event === "onStateChange" ? message.info : info?.playerState;
      if (typeof state !== "number") return;
      playerState = state;
      if (state === PLAYING) setReady(true);
      else if (state === UNSTARTED) setReady(false); // Reloading: cover it with the poster.
    };
    window.addEventListener("message", onMessage);
    document.addEventListener("visibilitychange", keepPlaying);
    const timer = window.setInterval(keepPlaying, 1000);
    return () => {
      window.removeEventListener("message", onMessage);
      document.removeEventListener("visibilitychange", keepPlaying);
      window.clearInterval(timer);
      window.clearTimeout(rewindTimer);
    };
  }, [embedUrl, failed, reduceMotion]);

  const poster = posterUrl || thumbUrl;
  if (!embedUrl && !poster) return null;

  // 16:9 "cover" sizing: at least as wide and as tall as the box.
  const coverSize: React.CSSProperties = {
    flex: "none",
    width: "max(100cqw, 177.78cqh)",
    height: "max(100cqh, 56.25cqw)",
  };

  return (
    <div aria-hidden="true" className="pointer-events-none grid h-full w-full overflow-hidden" style={{ containerType: "size" }}>
      {poster && (
        <div className="[grid-area:1/1] flex items-center justify-center overflow-hidden">
          <img
            src={poster}
            alt=""
            // Videos without a large thumbnail get a 120px placeholder or an error.
            onLoad={event => { if (still && event.currentTarget.naturalWidth <= 120) setNoLargeThumb(true); }}
            onError={() => { if (still) setNoLargeThumb(true); }}
            className="object-cover"
            style={{ ...coverSize, opacity: ready && !reduceMotion && !failed ? 0 : 1, transition: "opacity 400ms ease" }}
            data-no-lazy=""
          />
        </div>
      )}
      {embedUrl && !reduceMotion && !failed && (
        <div className="[grid-area:1/1] flex items-center justify-center overflow-hidden">
          <iframe
            ref={frameRef}
            src={embedUrl}
            title="Background video"
            allow="autoplay; encrypted-media"
            // Private invitation pages suppress referrers globally. YouTube
            // requires the embedding site's origin as client identification
            // (otherwise its player fails with Error 153).
            referrerPolicy="origin"
            tabIndex={-1}
            onLoad={() => frameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: "sky-background" }), "https://www.youtube.com")}
            onError={() => { setFailed(true); setReady(false); }}
            className="pointer-events-none"
            style={{ ...coverSize, border: 0, opacity: ready ? 1 : 0, transition: "opacity 600ms ease" }}
          />
        </div>
      )}
      {/* Scrim — keeps the title, lyrics and controls readable over any sky. */}
      <div
        className="[grid-area:1/1]"
        style={{ background: "linear-gradient(to bottom, rgba(8,8,12,0.4), rgba(8,8,12,0.58) 50%, rgba(8,8,12,0.72))" }}
      />
    </div>
  );
}
