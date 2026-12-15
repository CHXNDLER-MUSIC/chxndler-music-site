"use client";
import React, { useRef } from "react";
import { sfx } from "@/lib/sfx";

export default function HoloJoinButton({
  onClick,
  href,
  hubColor = "#FC54AF",
  size = 72,
  label = "Signal",
  iconSrc = "/elements/antennas.webp",
  isActive = false,
  isLive = false,
  dataTourId,
}: {
  onClick?: () => void;
  href?: string;
  hubColor?: string;
  size?: number;
  label?: string;
  iconSrc?: string;
  isActive?: boolean;
  isLive?: boolean;
  dataTourId?: string;
}) {
  const sfxRef = useRef<HTMLAudioElement | null>(null);

  function handleActivate() {
    try { const a = sfxRef.current; if (a) { a.currentTime = 0; a.volume = 0.95; a.play().catch(()=>{}); } } catch {}
    if (typeof onClick === "function") { try { onClick(); } catch {} }
    else if (href) {
      try { window.open(href, "_blank", "noopener,noreferrer"); } catch {}
    }
  }

  return (
    <div className="join-wrap" style={{ width: size, height: size }}>
      <button
        type="button"
        className={`hub${isActive ? " hub-active" : ""}${isLive && !isActive ? " hub-live" : ""}`}
        aria-label={label}
        draggable={false}
        onDragStart={(e) => { try { e.preventDefault(); } catch {} }}
        onClick={handleActivate as any}
        onMouseEnter={() => { try { sfx.play('hover', 0.35); } catch {} }}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleActivate(); } }}
        style={{ width: size, height: size }}
        data-tour-id={dataTourId}
      >
        <span className="hub-glyph" aria-hidden>
          <img
            src={iconSrc}
            alt=""
            className="hub-icon"
            style={{ width: Math.round(size*0.73), height: Math.round(size*0.73), opacity: 1 }}
            draggable={false}
          />
        </span>
        <span className="sr-only">{label}</span>
      </button>
      <style jsx>{`
        .join-wrap{ position:relative; display:grid; place-items:center; }
        .hub{
          position:relative; display:grid; place-items:center; border-radius:9999px;
          border:1px solid #FD52AF;
          background:
            radial-gradient(120% 100% at 50% -10%, rgba(255,255,255,.1), transparent 52%),
            linear-gradient(145deg, #253341 0%, #0B1018 100%);
          box-shadow:
            0 0 7px rgba(253,82,175,.34),
            inset 0 1px 0 rgba(255,255,255,.16),
            inset 0 -3px 8px rgba(0,0,0,.5);
          backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px);
          cursor:pointer; transition:transform 150ms ease, border-color 150ms ease, box-shadow 150ms ease;
        }
        .hub::before{ content:""; position:absolute; inset:2px; border:1px solid rgba(255,255,255,.08); border-radius:inherit; pointer-events:none; }
        .hub:hover{ transform:scale(1.12); border-color:#FF8BC4; box-shadow:0 0 20px rgba(253,82,175,.9), 0 0 42px rgba(253,82,175,.62), 0 0 68px rgba(253,82,175,.35), inset 0 1px 0 rgba(255,255,255,.22), inset 0 -3px 8px rgba(0,0,0,.5); }
        .hub:active{ transform:scale(.97); }
        .hub:focus-visible{ outline:2px solid #FD52AF; outline-offset:4px; transform:scale(1.12); box-shadow:0 0 20px rgba(253,82,175,.9), 0 0 42px rgba(253,82,175,.62), 0 0 68px rgba(253,82,175,.35), inset 0 1px 0 rgba(255,255,255,.22), inset 0 -3px 8px rgba(0,0,0,.5); }
        .hub-glyph{ position:relative; z-index:1; display:grid; width:100%; height:100%; place-items:center; }
        .hub-icon{ display:block; width:${Math.round(size*0.73)}px; height:${Math.round(size*0.73)}px; object-fit:contain; opacity:1; }
        .hub-active{ border-color:#FF8BC4; animation:hubActiveGlow 1.8s ease-in-out infinite alternate; }
        @keyframes hubActiveGlow{
          from{box-shadow:0 0 14px rgba(253,82,175,.72),0 0 30px rgba(253,82,175,.42),inset 0 1px 0 rgba(255,255,255,.2),inset 0 -3px 8px rgba(0,0,0,.5)}
          to{box-shadow:0 0 24px rgba(253,82,175,1),0 0 56px rgba(253,82,175,.72),0 0 82px rgba(253,82,175,.36),inset 0 1px 0 rgba(255,255,255,.28),inset 0 -3px 8px rgba(0,0,0,.5)}
        }
        .hub-live{ border-color:#FF8BC4; }
      `}</style>
      <audio ref={sfxRef} src="/audio/join-alien.mp3" preload="auto" playsInline />
    </div>
  );
}
