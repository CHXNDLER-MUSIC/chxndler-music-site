"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { sfx } from "@/lib/sfx";
import { useAudio } from "@/app/providers/AudioProvider";
import { trackKeyFromSlug } from "@/utils/trackKeyFromSlug";
import { playerStore } from "@/store/usePlayerStore";
import { useCycleList } from "@/lib/useCycleList";
import { ElementIcon as OptimizedElementIcon } from "@/lib/elementIcons";
import { useNextDrop } from "@/hooks/useNextDrop";
import { OPEN_MUSIC_LIBRARY_EVENT } from "@/lib/musicLibraryRequest";
import { useProfile } from "@/contexts/ProfileContext";
import { useAuth } from "@/app/providers/AuthProvider";
import { isAdminEmail } from "@/lib/adminAccess";
import { slugify } from "@/lib/slug";
import { songCoverPath } from "@/lib/songCover";
import { canonicalSongMeaning } from "@/lib/songMeanings";

function ElementIcon({ name }) {
  // Song data may use uppercase element names or an asset path as its icon.
  let iconKey = String(name || '').trim().toLowerCase().split('/').pop()?.replace(/\.webp$/, '') || '';
  if (name === "electric") iconKey = "lightning";
  if (name === "fire") iconKey = "lightning"; // fallback to lightning asset
  if (name === "earth") iconKey = "heart"; // fallback visual
  if (name === "air") iconKey = "water"; // fallback visual
  
  const validIcons = ["heart", "lightning", "darkness", "water"];
  if (!validIcons.includes(iconKey)) return null;
  
  return (
    <span className="holo-icon" data-element={iconKey}>
      <OptimizedElementIcon name={iconKey} alt={name} className="w-9 h-9 shrink-0 object-contain" width={36} height={36} />
    </span>
  );
}

// Deep-space glass for the player box and the song list: cyan, violet and pink light over
// see-through navy. `alpha` is how solid the navy is.
const nebulaBackground = (alpha) => [
  'radial-gradient(90% 60% at 0% 0%, rgba(25,227,255,0.30), transparent 70%)',
  'radial-gradient(80% 55% at 100% 35%, rgba(124,92,255,0.28), transparent 70%)',
  'radial-gradient(90% 50% at 15% 100%, rgba(252,84,175,0.22), transparent 70%)',
  `linear-gradient(160deg, rgba(10,34,58,${alpha}), rgba(14,16,44,${alpha}))`,
].join(', ');

const songElementColor = (element) => {
  const key = String(element || '').toLowerCase();
  if (key.includes('heart')) return '#FC54AF';
  if (key.includes('lightning') || key.includes('electric')) return '#F2EF1D';
  if (key.includes('water')) return '#38B6FF';
  if (key.includes('dark')) return '#FFFFFF';
  return '#9EEBFF';
};

function songTitleColor(element) {
  const key = String(element || '').toLowerCase();
  if (key.includes('heart')) return '#FC54AF';
  if (key.includes('lightning') || key.includes('electric') || key.includes('fire')) return '#F2EF1D';
  if (key.includes('dark')) return '#FFFFFF';
  if (key.includes('water') || key.includes('air')) return '#38B6FF';
  return '#9EEBFF';
}

export default function SongDropdown({ items = [], allItems = [], initialActiveId, onChange, currentId, inConsole = false, showVersionControls = false }) {
  const audioManager = useAudio();
  const { activeId, setActiveId, next, prev, handleKeyDown } = useCycleList(items, initialActiveId, onChange);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef(null);
  const listRef = useRef(null);
  const lastScrollAtRef = useRef(0);
  const [triggerRect, setTriggerRect] = useState(null);
  const [mounted, setMounted] = useState(false);
  const hoverRef = useRef(null);
  const clickRef = useRef(null);
  const hoverBtnRef = useRef(null);
  const elementFilterHoverRef = useRef(null);
  const [activeElement, setActiveElement] = useState(null);
  const [nextDropAccessExpanded, setNextDropAccessExpanded] = useState(false);
  // Removed custom overlay scrollbar; rely on styled native scrollbar

  // Manual scrollbar drag support (useful on mobile where native thumb isn't draggable)
  const isScrollbarDragRef = useRef(false);
  const dragStartYRef = useRef(0);
  const dragStartThumbPosRef = useRef(0);
  const dragTrackLenRef = useRef(0);
  const dragMaxScrollRef = useRef(0);
  const GUTTER_W = 26; // px region at right edge treated as scrollbar gutter

  // Tap vs scroll detection (mobile): register taps only when movement is small
  const TAP_MOVE_THRESHOLD = 12; // px
  const touchStateRef = useRef({
    id: null,
    startX: 0,
    startY: 0,
    moved: false,
  });

  // Supabase-backed next drop config
  const { nextDrop } = useNextDrop();
  // Profile for journey-based early access gating
  const { profile } = useProfile();
  const { user: authUser } = useAuth();
  const userJourneyRaw = (profile?.journey || profile?.tier || 'wanderer');
  const userJourney = typeof userJourneyRaw === 'string' ? userJourneyRaw.toLowerCase() : String(userJourneyRaw || 'wanderer');
  const isAdmin = isAdminEmail(authUser?.email) || isAdminEmail(profile?.email);
  // Same 5-coin threshold the Journey screen uses, so both always agree on who is a DREAMER or LOVER.
  const hasEarlyAccess = ['dreamer', 'lover', 'guide'].includes(userJourney) || (profile?.heartcoin_total ?? 0) >= 5 || isAdmin;

  // Next-drop countdown (ticks only while dropdown is open and nextDrop exists)
  const [dropCountdown, setDropCountdown] = useState(0);
  useEffect(() => {
    if (!open || !nextDrop?.target) return;
    const target = new Date(nextDrop.target).getTime();
    const tick = () => setDropCountdown(Math.max(0, target - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [open, nextDrop]);

  const normalizeSlug = (slug) => (slug ? String(slug).toLowerCase().replace(/'/g, '') : '');
  const current = useMemo(() => {
    const a = normalizeSlug(activeId);
    return items.find(i => normalizeSlug(i.id) === a) || items[0];
  }, [items, activeId]);
  const selectedSong = useMemo(() => {
    const id = normalizeSlug(currentId || activeId);
    return allItems.find(i => normalizeSlug(i.id) === id)
      || items.find(i => normalizeSlug(i.id) === id)
      || current;
  }, [allItems, items, currentId, activeId, current]);
  const selectedSongOneLiner = useMemo(
    () => selectedSong?.subtitle || canonicalSongMeaning(selectedSong?.title || '') || '',
    [selectedSong]
  );
  const currentElementId = ['heart', 'water', 'lightning', 'darkness'].includes(normalizeSlug(currentId))
    ? currentId
    : null;
  const triggerElementIcon = currentElementId || selectedSong?.icon || selectedSong?.element;
  const selectedElementColor = songElementColor(currentElementId || selectedSong?.icon || currentId);
  const currentOceanGirl = String(selectedSong?.title || '').trim().toLowerCase() === 'ocean girl'
    || String(selectedSong?.title || '').trim().toLowerCase().startsWith('ocean girl (')
    || String(selectedSong?.slug || selectedSong?.id || currentId || '').trim().toLowerCase().replace(/_/g, '-').startsWith('ocean-girl');
  const oceanGirlVersionTitle = `${selectedSong?.title || ''} ${selectedSong?.id || currentId || ''}`.toLowerCase();
  const songLabelColor = currentOceanGirl
    ? /acoustic/.test(oceanGirlVersionTitle) ? '#38B6FF' : /remix/.test(oceanGirlVersionTitle) ? '#FC54AF' : '#F2EF1D'
    : selectedElementColor;
  const getOceanGirlVersion = mode => {
    const title = mode === 'electric' ? 'ocean girl' : `ocean girl (${mode})`;
    return allItems.find(item => String(item.title || '').trim().toLowerCase() === title)
      || (mode === 'electric' ? selectedSong : allItems.find(item => String(item.slug || item.id || '').toLowerCase().replace(/_/g, '-') === `ocean-girl-${mode}`));
  };

  // Check if currentId is an element planet (not in items list) - used for display
  const isElementWarp = useMemo(() => {
    if (!currentId) return false;
    const normalizedCurrentId = normalizeSlug(currentId);
    const elementPlanets = ['heart', 'water', 'lightning', 'darkness', 'center'];
    return elementPlanets.includes(normalizedCurrentId) && !items.some(i => normalizeSlug(i.id) === normalizedCurrentId);
  }, [currentId, items]);

  // Get element display name (uppercase) for element warps
  const elementDisplayName = useMemo(() => {
    if (!isElementWarp) return null;
    const id = String(currentId).toUpperCase();
    // Display "Heartverse" instead of "CENTER" for the center planet
    if (id === 'CENTER') return 'Heartverse';
    return id;
  }, [isElementWarp, currentId]);

  // Set mounted state for portal
  useEffect(() => {
    setMounted(true);
  }, []);

  // Filtered/visible list based on selected element
  const displayItems = useMemo(() => {
    const normalizeTitle = value => String(value || '').trim().toLowerCase().replace(/[’‘]/g, "'").replace(/[_-]+/g, ' ');
    const visibleVersions = items.filter(item => {
      const title = normalizeTitle(item.title || item.slug || item.id);
      const match = title.match(/^(.+?)\s+\((?:acoustic|bluma game soundtrack|[^)]*remix)\)$/);
      if (!match) return true;
      return !items.some(candidate => normalizeTitle(candidate.title || candidate.slug || candidate.id) === match[1]);
    });
    if (!activeElement) return visibleVersions;
    return visibleVersions.filter((i) => {
      const itemIcon = String(i.icon || '').toLowerCase();
      return itemIcon === activeElement;
    });
  }, [items, activeElement]);

  // Keep highlight in sync with the visible list
  useEffect(() => {
    const a = normalizeSlug(activeId);
    const idx = displayItems.findIndex(i => normalizeSlug(i.id) === a);
    setHighlight(Math.max(0, idx === -1 ? 0 : idx));
  }, [activeId, displayItems]);

  // Update trigger button position when opening dropdown
  useEffect(() => {
    if (open && rootRef.current) {
      const rect = rootRef.current.getBoundingClientRect();
      setTriggerRect(rect);
    }
  }, [open]);

  // Open filtered by an Element when asked from elsewhere (the About modal). The display
  // around this list is still fading in, so wait until the button is visible and has settled.
  useEffect(() => {
    let timer;
    const onOpenLibrary = (event) => {
      const element = event.detail?.element;
      clearInterval(timer);
      const startedAt = Date.now();
      let lastTop = null;
      timer = setInterval(() => {
        const trigger = rootRef.current?.querySelector('button');
        const rect = trigger?.getBoundingClientRect();
        const visible = rect && rect.width > 0 && getComputedStyle(trigger).visibility === 'visible';
        if (visible && rect.top === lastTop) {
          clearInterval(timer);
          setActiveElement(element);
          setOpen(true);
          // Arrow keys are handled by the list, so hand it the focus once it has rendered.
          setTimeout(() => listRef.current?.focus({ preventScroll: true }), 50);
          return;
        }
        lastTop = visible ? rect.top : null;
        if (Date.now() - startedAt > 5000) clearInterval(timer);
      }, 100);
    };
    window.addEventListener(OPEN_MUSIC_LIBRARY_EVENT, onOpenLibrary);
    return () => { clearInterval(timer); window.removeEventListener(OPEN_MUSIC_LIBRARY_EVENT, onOpenLibrary); };
  }, []);

  // Close on outside click
  useEffect(() => {
    function onDocClick(e) {
      if (!open) return;
      // Check if click is within the trigger button
      if (rootRef.current && rootRef.current.contains(e.target)) return;
      // Check if click is within the dropdown list (portal) by element containment
      if (listRef.current && listRef.current.contains(e.target)) return;
      // Extra guard: treat clicks within the list's bounding box as inside
      // This ensures clicks on the native scrollbar (not part of DOM) don't close the menu
      if (listRef.current) {
        const rect = listRef.current.getBoundingClientRect();
        const x = e.clientX;
        const y = e.clientY;
        // Allow a small tolerance on the right edge to account for overlay/native scrollbars
        const rightTolerance = 24; // px
        if (x >= rect.left && x <= rect.right + rightTolerance && y >= rect.top && y <= rect.bottom) {
          return;
        }
      }
      // If neither, close the dropdown
      setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  // Play subtle scroll SFX while scrolling the dropdown (rate-limited)
  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (!el) return;
    const onScroll = () => {
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      const last = lastScrollAtRef.current || 0;
      if (now - last > 220) {
        lastScrollAtRef.current = now;
        try { sfx.play('scroll', 0.22); } catch {}
      }
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => { try { el.removeEventListener('scroll', onScroll); } catch {} };
  }, [open]);

  // Keyboard for the closed combobox cycles songs directly
  function onTriggerKeyDown(e) {
    if (open) return; // when open, the list handles keys below
    if (e.key === "ArrowDown") { e.preventDefault(); next(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); prev(); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(true); }
    else handleKeyDown(e);
  }

  function onListKeyDown(e) {
    if (!open) return;
    if (!displayItems.length) { if (e.key === 'Escape') { e.preventDefault(); setOpen(false); } return; }
    if (e.key === "Escape") { e.preventDefault(); setOpen(false); return; }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const nh = (highlight + 1) % displayItems.length;
      setHighlight(nh);
      const id = displayItems[nh]?.id;
      if (id) {
        setActiveId(id);
      }
      try { setTimeout(() => playerStore.getState().setHover(id || null), 0); } catch {}
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      const nh = (highlight - 1 + displayItems.length) % displayItems.length;
      setHighlight(nh);
      const id = displayItems[nh]?.id;
      if (id) {
        setActiveId(id);
      }
      try { setTimeout(() => playerStore.getState().setHover(id || null), 0); } catch {}
      return;
    }
    if (e.key === "Home") {
      e.preventDefault();
      setHighlight(0);
      const id = displayItems[0]?.id;
      if (id) { setActiveId(id); }
      try { setTimeout(() => playerStore.getState().setHover(id || null), 0); } catch {}
      return;
    }
    if (e.key === "End") {
      e.preventDefault();
      const nh = displayItems.length - 1;
      setHighlight(nh);
      const id = displayItems[nh]?.id;
      if (id) { setActiveId(id); }
      try { setTimeout(() => playerStore.getState().setHover(id || null), 0); } catch {}
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const item = displayItems[highlight];
      const id = item?.id;
      if (id && !item?.locked) {
        setActiveId(id);
        setOpen(false);
        // Audio is handled by parent component via onChange callback
        if (onChange) onChange(id);
      }
      // Clear hover state
      try { playerStore.getState().setHover(null); } catch {}
    }
  }

  if (!items.length) return null;

  return (
    <div ref={rootRef} className={`song-dropdown-root w-full relative z-[99999] ${inConsole ? 'mt-0' : 'mt-7'}`} style={{ pointerEvents: 'auto' }}>
      {/* Trigger */}
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls="song-dropdown-list"
        data-tour-id="music-dropdown"
        onMouseEnter={() => { try { sfx.play('hover', 0.35); } catch {}; try { const a = hoverBtnRef.current; if (a) { a.currentTime = 0; a.volume = 0.3; a.play().catch(()=>{}); } } catch {} }}
        onClick={() => { 
      try { sfx.play('join', 0.75); } catch {}; try { const a = clickRef.current; if (a) { a.currentTime = 0; a.volume = 0.75; a.play().catch(()=>{}); } } catch {}; setOpen((v) => { const nv = !v; try { setTimeout(() => playerStore.getState().setHover(nv ? (displayItems[highlight]?.id || null) : null), 0); } catch {}; return nv; }); 
        }}
        onKeyDown={onTriggerKeyDown}
        className={`songs-trigger relative w-full flex items-center ${inConsole && currentId && triggerElementIcon ? 'justify-start gap-2' : 'justify-between gap-3'} px-3 py-3 rounded-[10px] border-2 border-[#19E3FF]/80 bg-cyan-400/10 backdrop-blur-xl shadow-[0_0_18px_rgba(25,227,255,0.35)] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 min-w-[240px]`}
        style={{
          '--console-song-trigger-height': `${inConsole ? (currentOceanGirl ? 100 : showVersionControls ? 110 : 90) : 128}px`,
          height: inConsole ? (currentOceanGirl ? 100 : showVersionControls ? 110 : 90) : 128,
          minHeight: inConsole ? (currentOceanGirl ? 100 : showVersionControls ? 110 : 90) : 128,
          // Blur is invisible behind this near-solid fill, and Safari draws it with square corners.
          ...(inConsole ? { background: nebulaBackground(0.9), backdropFilter: 'none', WebkitBackdropFilter: 'none' } : {})
        }}
      >
        {!inConsole && currentId && triggerElementIcon && (
          <span className={`absolute left-5 top-1/2 -translate-y-1/2 flex items-center justify-center`} aria-hidden="true">
            <ElementIcon name={triggerElementIcon} />
          </span>
        )}
        <span
          className={`flex min-w-0 ${inConsole && currentId && triggerElementIcon ? 'flex-1 flex-row items-center text-left' : 'flex-col items-center text-center flex-1'} ${showVersionControls ? 'justify-start pt-2' : currentOceanGirl ? 'justify-start pt-1' : 'justify-center gap-2'} ${inConsole && !currentId ? 'self-start' : ''}`}
          style={inConsole && currentId && triggerElementIcon ? {
            position: 'absolute',
            left: '1.25rem',
            right: 38,
            top: 4,
            gap: '0.375rem',
            margin: 0,
            padding: 0,
            maxWidth: 'none',
            transform: 'none',
          } : undefined}
        >
            {/* Same row as the title, so the two stay centered on each other */}
            {inConsole && currentId && triggerElementIcon && <span aria-hidden="true" className="flex shrink-0"><ElementIcon name={triggerElementIcon} /></span>}
            <span
              className={`songs-label block w-full truncate text-[17px] font-semibold tracking-wide whitespace-nowrap ${!currentId ? 'songs-label-music' : ''}`}
              style={!currentId ? {
                color: '#ffffff',
                fontSize: '1.65rem',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                // Neon sign: white letters stay readable, and the blue is all in the glow
                textShadow: '0 0 3px #19E3FF, 0 0 10px #19E3FF, 0 0 22px #38B6FF'
              } : { color: songLabelColor }}
            >
              {(() => {
                if (!currentId) return <><svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="currentColor" style={{ filter: 'drop-shadow(0 0 2px #19E3FF) drop-shadow(0 0 7px #19E3FF)' }}><path d="M8 18V5.5L20 3v13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/><path d="M8 5.5 20 3v3.5L8 9z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/><circle cx="5.5" cy="18" r="3.5"/><circle cx="17.5" cy="16" r="3.5"/></svg><span>MUSIC</span></>;
                if (isElementWarp) return elementDisplayName;
                // Real song titles first — the dropdown list only holds released songs, so look
                // early-access/unreleased songs up in allItems. Slug-derived names (audio player /
                // fallback) drop punctuation like "(ACOUSTIC)", so they're last resorts.
                const currentSlug = normalizeSlug(currentId);
                const fromAll = allItems.find(i => normalizeSlug(i.id) === currentSlug)?.title;
                const fromItems = items.find(i => normalizeSlug(i.id) === currentSlug)?.title;
                const fromNextDrop = nextDrop && normalizeSlug(nextDrop.slug) === currentSlug ? nextDrop.title : null;
                const audioTitle = audioManager?.currentTrack?.title;
                const fallbackFromSlug = String(currentId).toUpperCase().replace(/-/g, ' ');
                return fromAll || fromItems || fromNextDrop || audioTitle || current?.title || fallbackFromSlug || 'SONGS';
              })()}
            </span>
        </span>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden className={`opacity-80 text-[#9EEBFF] ${inConsole ? 'absolute right-4' : ''}`} style={inConsole ? { top: 12, transform: 'none' } : undefined}><path fill="currentColor" d="M7 10l5 5 5-5z"/></svg>
      </button>
      {currentOceanGirl && <div role="group" aria-label="Ocean Girl version" className="absolute left-1/2 z-[100001] flex -translate-x-1/2 items-center justify-center gap-1.5" style={{ top: 30, bottom: 'auto' }}>
        {['electric', 'acoustic', 'remix'].map(mode => {
          const target = getOceanGirlVersion(mode);
          const isVersionActive = target && normalizeSlug(target.id) === normalizeSlug(currentId || activeId);
          const versionColor = mode === 'electric' ? '#F2EF1D' : mode === 'remix' ? '#FC54AF' : '#38DFF5';
          const versionRgb = mode === 'electric' ? '242,239,29' : mode === 'remix' ? '252,84,175' : '56,223,245';
          return <button key={mode} type="button" disabled={!target || (!!target.locked && !isAdmin)} aria-pressed={!!isVersionActive}
            onClick={event => {
              event.stopPropagation();
              if (!target || (!!target.locked && !isAdmin)) return;
              setActiveId(target.id);
              setOpen(false);
              onChange?.(target.id);
              try { setTimeout(() => playerStore.getState().setHover(null), 0); } catch {}
            }}
            className="rounded-full border px-2 py-0.5 text-[9px] font-extrabold tracking-wide transition disabled:cursor-not-allowed disabled:opacity-40"
            style={{ color: versionColor, borderColor: `rgba(${versionRgb},${isVersionActive ? '1' : '.6'})`, background: isVersionActive ? `rgba(${versionRgb},.24)` : 'rgba(5,20,30,.82)', boxShadow: isVersionActive ? `0 0 16px rgba(${versionRgb},.95), 0 0 28px rgba(${versionRgb},.62), inset 0 0 12px rgba(${versionRgb},.42)` : 'none', textShadow: isVersionActive ? `0 0 9px rgba(${versionRgb},1)` : 'none' }}
          >{mode.toUpperCase()}</button>;
        })}
      </div>}
      {/* Dropdown list rendered via portal to escape stacking context */}
      {open && mounted && triggerRect && typeof window !== 'undefined' ? createPortal(
        <div
          id="song-dropdown-list"
          role="listbox"
          tabIndex={-1}
          onKeyDown={onListKeyDown}
          onMouseDown={(e) => {
            // Prevent outside-click handler from firing while interacting inside the list,
            // including native scrollbar drags which may not target a child node.
            e.stopPropagation();
          }}
          onPointerDownCapture={(e) => {
            try {
              const el = listRef.current;
              if (!el) return;
              const rect = el.getBoundingClientRect();
              // Only engage custom drag if pressing within the right gutter region
              if (e.clientX >= rect.right - GUTTER_W) {
                const clientH = el.clientHeight;
                const scrollH = el.scrollHeight;
                if (scrollH <= clientH) return; // no scroll needed
                // Compute thumb + track metrics similar to native scrollbar
                const minThumb = 20; // px minimum
                const thumbH = Math.max(Math.round((clientH * clientH) / scrollH), minThumb);
                const trackLen = Math.max(0, clientH - thumbH);
                const maxScrollTop = Math.max(1, scrollH - clientH);
                const currentP = (el.scrollTop * trackLen) / maxScrollTop;

                isScrollbarDragRef.current = true;
                dragStartYRef.current = e.clientY;
                dragStartThumbPosRef.current = currentP;
                dragTrackLenRef.current = trackLen;
                dragMaxScrollRef.current = maxScrollTop;

                const onMove = (ev) => {
                  if (!isScrollbarDragRef.current) return;
                  const y = (ev && (ev.touches && ev.touches[0] ? ev.touches[0].clientY : ev.clientY)) || 0;
                  const dy = y - dragStartYRef.current;
                  let p = dragStartThumbPosRef.current + dy;
                  p = Math.max(0, Math.min(dragTrackLenRef.current, p));
                  const st = (p * dragMaxScrollRef.current) / Math.max(1, dragTrackLenRef.current);
                  try { el.scrollTop = st; } catch {}
                  ev.preventDefault();
                };
                const onUp = () => {
                  isScrollbarDragRef.current = false;
                  try {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                    window.removeEventListener('touchmove', onMove);
                    window.removeEventListener('touchend', onUp);
                  } catch {}
                };
                try {
                  window.addEventListener('pointermove', onMove, { passive: false });
                  window.addEventListener('pointerup', onUp, { passive: true });
                  // Fallback for browsers that mainly send touch events
                  window.addEventListener('touchmove', onMove, { passive: false });
                  window.addEventListener('touchend', onUp, { passive: true });
                } catch {}
                // Prevent item click/selection and outside-close while dragging
                e.preventDefault();
                e.stopPropagation();
              }
            } catch {}
          }}
          onTouchStartCapture={(e) => {
            try {
              const el = listRef.current;
              if (!el) return;
              const rect = el.getBoundingClientRect();
              const touch = e.touches && e.touches[0];
              if (!touch) return;
              if (touch.clientX >= rect.right - GUTTER_W) {
                const clientH = el.clientHeight;
                const scrollH = el.scrollHeight;
                if (scrollH <= clientH) return;
                const minThumb = 20;
                const thumbH = Math.max(Math.round((clientH * clientH) / scrollH), minThumb);
                const trackLen = Math.max(0, clientH - thumbH);
                const maxScrollTop = Math.max(1, scrollH - clientH);
                const currentP = (el.scrollTop * trackLen) / maxScrollTop;

                isScrollbarDragRef.current = true;
                dragStartYRef.current = touch.clientY;
                dragStartThumbPosRef.current = currentP;
                dragTrackLenRef.current = trackLen;
                dragMaxScrollRef.current = maxScrollTop;

                const onMove = (ev) => {
                  if (!isScrollbarDragRef.current) return;
                  const y = (ev && (ev.touches && ev.touches[0] ? ev.touches[0].clientY : ev.clientY)) || 0;
                  const dy = y - dragStartYRef.current;
                  let p = dragStartThumbPosRef.current + dy;
                  p = Math.max(0, Math.min(dragTrackLenRef.current, p));
                  const st = (p * dragMaxScrollRef.current) / Math.max(1, dragTrackLenRef.current);
                  try { el.scrollTop = st; } catch {}
                  ev.preventDefault();
                };
                const onUp = () => {
                  isScrollbarDragRef.current = false;
                  try {
                    window.removeEventListener('touchmove', onMove);
                    window.removeEventListener('touchend', onUp);
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                  } catch {}
                };
                try {
                  window.addEventListener('touchmove', onMove, { passive: false });
                  window.addEventListener('touchend', onUp, { passive: true });
                  window.addEventListener('pointermove', onMove, { passive: false });
                  window.addEventListener('pointerup', onUp, { passive: true });
                } catch {}

                e.preventDefault();
                e.stopPropagation();
              }
            } catch {}
          }}
          ref={listRef}
          className="fixed z-[100000] overflow-y-auto overflow-x-hidden rounded-[8px] border border-[#19E3FF]/60 backdrop-blur-xl shadow-[0_6px_18px_rgba(0,0,0,0.45)] holo-scrollbar"
          style={{
            background: nebulaBackground(0.66),
            position: 'fixed',
            top: triggerRect.bottom + 2,
            bottom: 0,
            left: triggerRect.left,
            width: triggerRect.width,
            maxHeight: 'none',
            overflowY: 'auto',
            overflowX: 'hidden',
            WebkitOverflowScrolling: 'touch',
            pointerEvents: 'auto',
            zIndex: 100000
          }}
        >
          {/* ── NEXT DROP / OUT NOW song row ─────────── */}
          {nextDrop && (() => {
            // Match by slug first, then fall back to title match
            const nextDropItem = items.find(i => normalizeSlug(i.id) === normalizeSlug(nextDrop.slug))
              || items.find(i => i.title?.toUpperCase() === nextDrop.title?.toUpperCase());
            // Use the matched item's actual id so warp/onChange receives the correct slug
            const nextDropId = (nextDropItem?.id || nextDrop?.slug || slugify(nextDrop?.title || '')).toLowerCase();
            // Lock state: base (global) vs per-user.
            // Base locked reflects whether the song is globally unreleased.
            // DREAMER/LOVER get early access (clickable), but we keep the base locked hint text.
            const baseLocked = nextDropItem?.locked ?? true;
            const isNextDropLocked = baseLocked && !hasEarlyAccess; // per-user lock
            const nextDropIcon = nextDropItem?.icon || 'darkness';

            // Build countdown string for locked display
            let countdownStr = null;
            if (dropCountdown > 0) {
              const ts = Math.floor(dropCountdown / 1000);
              const dd = Math.floor(ts / 86400);
              const hh = Math.floor((ts % 86400) / 3600);
              const mm = Math.floor((ts % 3600) / 60);
              const ss = ts % 60;
              const pad = (n) => String(n).padStart(2, '0');
              countdownStr = dd > 0 ? `${dd}d ${pad(hh)}h` : `${pad(hh)}:${pad(mm)}:${pad(ss)}`;
            }

            return (
              <div
                role="option"
                aria-disabled={isNextDropLocked}
                className={`opt next-drop-row flex items-center gap-1.5 px-3 py-1 text-sm transition-all duration-200 w-full ${
                  isNextDropLocked
                    ? "cursor-not-allowed"
                    : "cursor-pointer text-cyan-200/90 hover:bg-cyan-400/10 hover:text-cyan-100"
                }`}
                style={{
                  // Stronger constant glow, even when locked/logged-out
                  boxShadow: '0 0 28px rgba(25,227,255,0.35), 0 0 64px rgba(25,227,255,0.25), inset 0 0 24px rgba(25,227,255,0.25)',
                  background: 'linear-gradient(135deg, rgba(25, 227, 255, 0.12) 0%, rgba(25, 227, 255, 0.06) 100%)',
                  borderBottom: '1px solid rgba(25, 227, 255, 0.35)',
                }}
                onMouseEnter={() => {
                  if (!isNextDropLocked) {
                    try { setTimeout(() => playerStore.getState().setHover(nextDropId), 0); } catch {};
                  }
                  try { const a = hoverRef.current; if (a) { a.currentTime = 0; a.volume = 0.3; a.play().catch(()=>{}); } } catch {};
                }}
                onMouseLeave={() => { /* intentionally noop; clear on close */ }}
                onPointerDown={(e) => {
                  // Allow native scrollbar drag when pressing in right gutter
                  try {
                    const lr = listRef.current?.getBoundingClientRect?.();
                    if (lr && e.clientX >= (lr.right - GUTTER_W)) {
                      return;
                    }
                  } catch {}
                  // When locked, allow the click to fire so we can open Journey
                }}
                onClick={(e) => {
                  if (isNextDropLocked) {
                    e.preventDefault();
                    e.stopPropagation();
                    setNextDropAccessExpanded(value => !value);
                    return;
                  }
                  try { setActiveId(nextDropId); } catch {}
                  try { setOpen(false); } catch {}
                  if (onChange) onChange(nextDropId);
                  try { setTimeout(() => { const st = playerStore.getState(); st && st.setHover(null); }, 0); } catch {}
                }}
                onTouchStart={(e) => {
                  try {
                    if (isScrollbarDragRef.current) return;
                    const touch = e.touches && e.touches[0];
                    if (!touch) return;
                    const lr = listRef.current?.getBoundingClientRect?.();
                    if (lr && touch.clientX >= (lr.right - GUTTER_W)) return;
                    touchStateRef.current = {
                      id: nextDropId,
                      startX: touch.clientX,
                      startY: touch.clientY,
                      moved: false,
                    };
                  } catch {}
                }}
                onTouchMove={(e) => {
                  try {
                    const touch = e.touches && e.touches[0];
                    if (!touch) return;
                    const st = touchStateRef.current || {};
                    if (st && (st.id === nextDropId)) {
                      const dx = touch.clientX - (st.startX || 0);
                      const dy = touch.clientY - (st.startY || 0);
                      const dist = Math.hypot(dx, dy);
                      if (dist > TAP_MOVE_THRESHOLD) {
                        st.moved = true;
                        touchStateRef.current = st;
                      }
                    }
                  } catch {}
                }}
                onTouchEnd={(e) => {
                  try {
                    const st = touchStateRef.current || {};
                    e.preventDefault();
                    e.stopPropagation();
                    if (isNextDropLocked && st && st.id === nextDropId && !st.moved) {
                      setNextDropAccessExpanded(value => !value);
                    } else if (!isNextDropLocked && st && st.id === nextDropId && !st.moved) {
                      setActiveId(nextDropId);
                      setOpen(false);
                      if (onChange) onChange(nextDropId);
                      try { setTimeout(() => { const st2 = playerStore.getState(); st2 && st2.setHover(null); }, 0); } catch {}
                    }
                    touchStateRef.current = { id: null, startX: 0, startY: 0, moved: false };
                  } catch {}
                }}
              >
                <span className="-ml-1 flex shrink-0"><ElementIcon name={nextDropIcon} /></span>
                {/* Title, with the access hint under it only when there's one to show */}
                <span className="flex min-w-0 flex-1 flex-col items-start text-left">
                  <span className="song-title w-full truncate font-semibold text-[#9EEBFF]">{nextDrop.title}</span>
                  {(!baseLocked || nextDropAccessExpanded) && <span style={{
                    fontSize: '9px',
                    lineHeight: 1.3,
                    fontFamily: "'SF Mono', 'Fira Code', monospace",
                    letterSpacing: '0.05em',
                  }}>
                    {baseLocked ? (
                      <>
                        <span style={{ color: '#FFFFFF' }}>Signal unlocked for </span>
                        <span style={{ color: '#F2EF1D' }}>DREAMERS</span>
                        <span style={{ color: '#FFFFFF' }}> & </span>
                        <span style={{ color: '#FC54AF' }}>LOVERS</span>
                      </>
                    ) : (
                      <span style={{ color: '#00FFFF', textShadow: '0 0 6px rgba(0,255,255,0.5)' }}>[ OUT NOW ]</span>
                    )}
                  </span>}
                </span>
                {/* Countdown and lock side by side at the far right */}
                {baseLocked && (countdownStr || !isNextDropLocked) ? (
                  <span className="ml-auto flex shrink-0 items-center gap-1.5">
                    {countdownStr && <span style={{
                      fontSize: '11px',
                      fontFamily: "'SF Mono', 'Fira Code', monospace",
                      color: '#FFFFFF',
                      letterSpacing: '0.05em',
                    }}>
                      {countdownStr}
                    </span>}
                    {/* Neon red while locked; an open neon green lock once this listener's journey unlocks it early */}
                    <svg role="img" aria-label={isNextDropLocked ? 'Locked' : 'Unlocked'} className="next-drop-lock" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ overflow: 'visible', color: isNextDropLocked ? '#FF3131' : '#39FF14' }}>
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d={isNextDropLocked ? 'M7 11V7a5 5 0 0 1 10 0v4' : 'M7 11V7a5 5 0 0 1 9.9-1'} />
                    </svg>
                  </span>
                ) : null}
              </div>
            );
          })()}

          {/* Element filters */}
          <div className="px-1.5 pb-1 pt-0.5">
            <div className="flex items-stretch justify-between w-full shrink-0 gap-1">
            <button
              type="button"
              onMouseEnter={() => {
                try {
                  const a = elementFilterHoverRef.current;
                  if (a) {
                    a.currentTime = 0;
                    a.volume = 0.3;
                    a.play().catch(() => {});
                  }
                } catch {}
              }}
              onClick={(e) => {
                e.stopPropagation();
                setActiveElement(null);
                setHighlight(0);
                try { sfx.play('change', 0.35); } catch {}
              }}
              className={`filter-pill flex flex-1 min-w-0 items-center justify-center px-1 rounded-md border text-xs font-semibold tracking-wide transition-all duration-200 ${
                !activeElement
                  ? 'bg-[#19E3FF]/30 text-[#CFF7FF] border-[#19E3FF]/60'
                  : 'border-[#19E3FF]/40 text-[#CFF7FF] hover:bg-cyan-400/10'
              }`}
              style={!activeElement ? {
                boxShadow: 'inset 0 0 8px rgba(25, 227, 255, 0.15), inset 0 0 16px rgba(25, 227, 255, 0.08)',
                textShadow: '0 0 4px rgba(25, 227, 255, 0.5), 0 0 8px rgba(25, 227, 255, 0.3)'
              } : {}}
              aria-pressed={!activeElement}
            >
              <span style={!activeElement ? {
                textShadow: '0 0 4px rgba(25, 227, 255, 0.5), 0 0 8px rgba(25, 227, 255, 0.3)'
              } : {}}>ALL</span>
            </button>

              {['heart','water','lightning','darkness'].map((el) => {
                const active = activeElement === el;
                const getElementBgColor = (element, isActive) => {
                  if (!isActive) return '';
                  switch(element) {
                    case 'heart': return 'bg-[#FC54AF]';
                    case 'water': return 'bg-[#38B6FF]';
                    case 'lightning': return 'bg-[#F2EF1D]';
                    case 'darkness': return 'bg-white';
                    default: return '';
                  }
                };
                const getElementTextColor = (element, isActive) => {
                  if (!isActive) return 'text-white';
                  return element === 'darkness' ? 'text-black' : 'text-white';
                };
                const getElementGlowColor = (element) => {
                  switch(element) {
                    case 'heart': return 'rgba(252, 84, 175, 0.4)';
                    case 'water': return 'rgba(56, 182, 255, 0.4)';
                    case 'lightning': return 'rgba(242, 239, 29, 0.4)';
                    case 'darkness': return 'rgba(255, 255, 255, 0.4)';
                    default: return 'rgba(25, 227, 255, 0.4)';
                  }
                };
                const elementLabel = el.toUpperCase();
                const elementLabelColor = songElementColor(el);
                return (
                  <button
                    key={el}
                    type="button"
                    data-element={el}
                    aria-label={`Filter ${elementLabel}`}
                    onMouseEnter={() => {
                      try { const a = elementFilterHoverRef.current; if (a) { a.currentTime = 0; a.volume = 0.3; a.play().catch(()=>{}); } } catch {}
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      // Toggle: if clicking the active element, deselect it, otherwise select it
                      const newActiveElement = active ? null : el;
                      setActiveElement(newActiveElement);
                      setHighlight(0);
                      try { sfx.play('change', 0.35); } catch {}
                    }}
                    className={`filter-pill inline-flex flex-1 min-w-0 flex-col items-center justify-center px-1 py-0.5 rounded-full text-xs font-semibold tracking-wide transition-all duration-200 ${
                      active 
                        ? '' 
                        : 'hover:bg-cyan-400/10'
                    }`}
                    aria-pressed={active}
                  >
                    <OptimizedElementIcon name={el} alt={el} className={`element-filter-icon element-filter-icon-${el} w-9 h-9 object-contain`} width={36} height={36} />
                    <span aria-hidden="true" style={{ color: elementLabelColor, fontSize: 8, lineHeight: '10px', fontWeight: 800, letterSpacing: '.08em', textShadow: `0 0 4px ${elementLabelColor}88` }}>{elementLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>
          {/* Songs list */}
          {displayItems.map((s, i) => {
            // With no song chosen, activeId is just the first in the list, so nothing should look selected.
            const isActive = !!currentId && s.id === activeId;
            const isHighlight = i === highlight;
            const isLocked = !!s.locked && !isAdmin;

            // Build countdown string for locked tracks
            let lockCountdown = null;
            if (isLocked && s.unlockDate) {
              const diff = Math.max(0, new Date(s.unlockDate).getTime() - Date.now());
              const ts = Math.floor(diff / 1000);
              const dd = Math.floor(ts / 86400);
              const hh = Math.floor((ts % 86400) / 3600);
              const mm = Math.floor((ts % 3600) / 60);
              const pad = (n) => String(n).padStart(2, '0');
              lockCountdown = dd > 0 ? `${dd}d ${pad(hh)}h` : `${pad(hh)}:${pad(mm)}`;
            }

            // Ensure a stable, non-empty, unique key for each row.
            // Prefer slug/id, then title, then a deterministic index-based fallback.
            const rowKey = (s && (s.id || s.slug || s.title)) ? String(s.id || s.slug || s.title) : `item-${i}`;
            const rowSongTitle = String(s.title || s.slug || s.id || '').trim();
            const normalizeTrackTitle = value => String(value || '').trim().toLowerCase().replace(/[’‘]/g, "'").replace(/[_-]+/g, ' ');
            const normalizedRowTitle = normalizeTrackTitle(rowSongTitle);
            const friendsBaseTitle = normalizedRowTitle.replace(/\s+\((?:dmvrco|mickey jas)\s+remix\)$/i, '').trim();
            const isWereJustFriends = friendsBaseTitle === "we're just friends";
            const isWereJustFriendsBase = isWereJustFriends && normalizedRowTitle === friendsBaseTitle;
            const getFriendsRemix = collaborator => allItems.find(item => normalizeTrackTitle(item.title) === `${friendsBaseTitle} (${collaborator} remix)`);
            const rowVersionFamily = (() => {
              const baseTitle = rowSongTitle.replace(/\s+\((?:acoustic|remix)\)$/i, '').trim();
              const hasAcoustic = allItems.some(item => String(item.title || '').trim().toLowerCase() === `${baseTitle} (acoustic)`.toLowerCase());
              const hasRemix = allItems.some(item => {
                const title = String(item.title || '').trim().toLowerCase();
                return title === `${baseTitle} (remix)`.toLowerCase() || title === `${baseTitle} (bluma game soundtrack)`.toLowerCase();
              });
              return hasAcoustic || hasRemix ? baseTitle.toLowerCase() : null;
            })();
            const showRemixVersion = rowVersionFamily && allItems.some(item => String(item.title || '').trim().toLowerCase() === `${rowVersionFamily} (remix)`);
            const rowVersionSong = mode => {
              if (!rowVersionFamily) return null;
              const title = mode === 'electric' ? rowVersionFamily : `${rowVersionFamily} (${mode})`;
              const titleMatch = allItems.find(item => String(item.title || '').trim().toLowerCase() === title);
              const soundtrackRemix = mode === 'remix'
                ? allItems.find(item => String(item.title || '').trim().toLowerCase() === `${rowVersionFamily} (bluma game soundtrack)`)
                : null;
              return titleMatch || soundtrackRemix
                || (mode === 'electric' && !/\((?:acoustic|remix)\)/i.test(String(s.title || '')) ? s : null)
                || allItems.find(item => String(item.slug || item.id || '').toLowerCase().replace(/_/g, '-') === title.replace(/ /g, '-'));
            };
            const currentRowSongId = normalizeSlug(currentId);
            const isCurrentSongRow = !!currentRowSongId && normalizeSlug(s.id) === currentRowSongId;

            return (
              <div
                key={rowKey}
                role="option"
                aria-selected={isActive}
                aria-disabled={isLocked}
                className={`opt flex items-center gap-2 px-2 py-1 text-sm transition-all duration-200 w-full ${
                  isLocked
                    ? "cursor-not-allowed opacity-50"
                    : `cursor-pointer ${isHighlight ? "bg-cyan-400/20 text-cyan-100" : "text-cyan-200/90 hover:bg-cyan-400/10 hover:text-cyan-100"}`
                }`}
                // Same color as the title; .opt uses it for the border and hover glow
                style={{ '--row-color': songTitleColor(s.icon) }}
                onMouseEnter={() => {
                  setHighlight(i);
                  if (!isLocked) {
                    try { setTimeout(() => playerStore.getState().setHover(s.id), 0); } catch{};
                  }
                  try { const a = hoverRef.current; if (a) { a.currentTime = 0; a.volume = 0.3; a.play().catch(()=>{}); } } catch {};
                }}
                // Keep last hover active to avoid rapid hide/show flicker while moving
                onMouseLeave={() => { /* intentionally noop; clear on close */ }}
                onPointerDown={(e) => {
                  // If the user presses in the scrollbar gutter/overlay area, allow native drag.
                  try {
                    const lr = listRef.current?.getBoundingClientRect?.();
                    if (lr && e.clientX >= (lr.right - GUTTER_W)) {
                      return; // let native scroll/thumb drag happen
                    }
                  } catch {}
                  // Do not select on pointer down; wait for click/touch-end.
                  if (isLocked) {
                    e.preventDefault();
                    e.stopPropagation();
                  }
                }}
                onClick={(e) => {
                  if (isLocked) { e.preventDefault(); e.stopPropagation(); return; }
                  // Mouse click selection
                  try { setActiveId(s.id); } catch {}
                  try { setOpen(false); } catch {}
                  if (onChange) onChange(s.id);
                  try { setTimeout(() => playerStore.getState().setHover(null), 0); } catch {}
                }}
                onTouchStart={(e) => {
                  try {
                    if (isScrollbarDragRef.current) return; // already dragging scrollbar
                    const touch = e.touches && e.touches[0];
                    if (!touch) return;
                    // Ignore touches in the right gutter (scrollbar region)
                    const lr = listRef.current?.getBoundingClientRect?.();
                    if (lr && touch.clientX >= (lr.right - GUTTER_W)) return;
                    touchStateRef.current = {
                      id: s.id,
                      startX: touch.clientX,
                      startY: touch.clientY,
                      moved: false,
                    };
                  } catch {}
                }}
                onTouchMove={(e) => {
                  try {
                    const touch = e.touches && e.touches[0];
                    if (!touch) return;
                    const st = touchStateRef.current || {};
                    if (st && (st.id === s.id)) {
                      const dx = touch.clientX - (st.startX || 0);
                      const dy = touch.clientY - (st.startY || 0);
                      const dist = Math.hypot(dx, dy);
                      if (dist > TAP_MOVE_THRESHOLD) {
                        st.moved = true;
                        touchStateRef.current = st;
                      }
                    }
                  } catch {}
                }}
                onTouchEnd={(e) => {
                  try {
                    const st = touchStateRef.current || {};
                    // Always prevent default to avoid synthetic click firing
                    e.preventDefault();
                    e.stopPropagation();
                    // Only treat as tap if minimal movement and correct target id and not locked
                    if (!isLocked && st && st.id === s.id && !st.moved) {
                      setActiveId(s.id);
                      setOpen(false);
                      if (onChange) onChange(s.id);
                      try { setTimeout(() => playerStore.getState().setHover(null), 0); } catch {}
                    }
                    // Reset touch state
                    touchStateRef.current = { id: null, startX: 0, startY: 0, moved: false };
                  } catch {}
                }}
              >
                <img
                  src={s.cover || songCoverPath(s.slug || s.id, s.title || '')}
                  alt=""
                  loading="lazy"
                  className="h-12 w-12 shrink-0 rounded-md border border-cyan-300/30 object-cover shadow-[0_0_10px_rgba(25,227,255,0.18)]"
                  onError={(e) => {
                    const image = e.currentTarget;
                    const fallback = songCoverPath(s.slug || s.id, s.title || '');
                    if (!image.dataset.fallbackTried && fallback && image.src !== new URL(fallback, window.location.href).href) {
                      image.dataset.fallbackTried = 'true';
                      image.src = fallback;
                      return;
                    }
                    image.style.visibility = 'hidden';
                  }}
                />
                <span className="min-w-0 flex-1">
                  <span className="song-title block truncate font-semibold" style={{
                    color: songTitleColor(s.icon),
                    textShadow: isActive ? `0 0 2px ${songTitleColor(s.icon)}, 0 0 4px ${songTitleColor(s.icon)}66` : '0 0 1px currentColor',
                    filter: isActive ? 'brightness(1.25)' : undefined,
                  }}>{s.title}</span>
                  {rowVersionFamily && !isWereJustFriends && <span role="group" aria-label={`${s.title} version`} className="mt-1 flex flex-wrap gap-1">
                    {['electric', 'acoustic', ...(showRemixVersion ? ['remix'] : [])].map(mode => {
                      const target = rowVersionSong(mode);
                      const unavailableRemix = rowVersionFamily === 'always on my mind' && mode === 'remix';
                      const isVersionActive = isCurrentSongRow && target && normalizeSlug(target.id) === currentRowSongId;
                      const versionColor = mode === 'electric' ? '#F2EF1D' : mode === 'remix' ? '#FC54AF' : '#38DFF5';
                      const versionRgb = mode === 'electric' ? '242,239,29' : mode === 'remix' ? '252,84,175' : '56,223,245';
                      return <button key={mode} type="button" disabled={unavailableRemix || !target || (!!target.locked && !isAdmin)} aria-pressed={!!isVersionActive}
                        onPointerDown={event => { event.stopPropagation(); }}
                        onTouchStart={event => { event.stopPropagation(); touchStateRef.current = { id: null, startX: 0, startY: 0, moved: true }; }}
                        onTouchEnd={event => { event.stopPropagation(); event.preventDefault(); }}
                        onClick={event => {
                          event.stopPropagation();
                          if (unavailableRemix || !target || (!!target.locked && !isAdmin)) return;
                          setActiveId(target.id);
                          setOpen(false);
                          onChange?.(target.id);
                          try { setTimeout(() => playerStore.getState().setHover(null), 0); } catch {}
                        }}
                        className="rounded-full border px-2 py-0.5 text-[9px] font-extrabold tracking-wide transition hover:brightness-125 disabled:cursor-not-allowed disabled:opacity-40"
                        style={{ color: versionColor, borderColor: `rgba(${versionRgb},${isVersionActive ? '1' : '.55'})`, background: isVersionActive ? `rgba(${versionRgb},.24)` : 'rgba(5,20,30,.42)', boxShadow: isVersionActive ? `0 0 16px rgba(${versionRgb},.95), 0 0 28px rgba(${versionRgb},.62), inset 0 0 12px rgba(${versionRgb},.42)` : 'none', textShadow: isVersionActive ? `0 0 9px rgba(${versionRgb},1)` : 'none' }}
                      >{mode.toUpperCase()}</button>;
                    })}
                  </span>}
                  {isWereJustFriendsBase && <span role="group" aria-label="We’re Just Friends remix versions" className="mt-1 flex flex-wrap gap-1">
                    {['dmvrco', 'mickey jas'].map(collaborator => {
                      const target = getFriendsRemix(collaborator);
                      const isVersionActive = isCurrentSongRow && target && normalizeSlug(target.id) === currentRowSongId;
                      const label = `${collaborator.toUpperCase()} REMIX`;
                      return <button key={collaborator} type="button" disabled={!target || (!!target.locked && !isAdmin)} aria-pressed={!!isVersionActive}
                        onPointerDown={event => { event.stopPropagation(); }}
                        onTouchStart={event => { event.stopPropagation(); touchStateRef.current = { id: null, startX: 0, startY: 0, moved: true }; }}
                        onTouchEnd={event => { event.stopPropagation(); event.preventDefault(); }}
                        onClick={event => {
                          event.stopPropagation();
                          if (!target || (!!target.locked && !isAdmin)) return;
                          setActiveId(target.id);
                          setOpen(false);
                          onChange?.(target.id);
                          try { setTimeout(() => playerStore.getState().setHover(null), 0); } catch {}
                        }}
                        className="rounded-full border border-[#FC54AF]/60 px-2 py-0.5 text-[9px] font-extrabold tracking-wide text-[#FC54AF] transition disabled:cursor-not-allowed disabled:opacity-40"
                        style={{ background: isVersionActive ? 'rgba(252,84,175,.2)' : 'rgba(5,20,30,.42)', boxShadow: isVersionActive ? '0 0 10px rgba(252,84,175,.7), inset 0 0 7px rgba(252,84,175,.3)' : 'none', textShadow: isVersionActive ? '0 0 6px rgba(252,84,175,.9)' : 'none' }}
                      >{label}</button>;
                    })}
                  </span>}
                </span>
                <span className="ml-auto shrink-0"><ElementIcon name={s.icon || s.element || s.title} /></span>
                {isLocked && (
                  <span className="ml-2 flex items-center gap-1.5 shrink-0">
                    {lockCountdown && (
                      <span style={{
                        fontSize: '10px',
                        fontFamily: "'SF Mono', 'Fira Code', monospace",
                        color: 'rgba(252, 84, 175, 0.7)',
                        letterSpacing: '0.05em',
                      }}>
                        {lockCountdown}
                      </span>
                    )}
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(252, 84, 175, 0.8)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </span>
                )}
              </div>
            );
          })}
          <audio ref={hoverRef} src="/audio/change-channel.mp3" preload="auto" />
          <audio ref={elementFilterHoverRef} src="/audio/change-channel.mp3" preload="auto" />
          {/* Native scrollbar only; custom overlay removed */}
        </div>,
        document.body
      ) : null}
      {/* Click SFX */}
      <audio ref={clickRef} src="/audio/join-alien.mp3" preload="auto" />
      {/* Hover SFX for button */}
      <audio ref={hoverBtnRef} preload="auto">
        <source src="/audio/hover.mp3" type="audio/mpeg" />
        <source src="/audio/song-select.mp3" type="audio/mpeg" />
      </audio>
      <style jsx>{`
        /* Glow behavior similar to cover art */
        .songs-trigger{ outline:1px solid rgba(25,227,255,.35); transition: transform .15s ease, box-shadow .2s ease, outline-color .2s ease; }
        .songs-trigger:hover{
          transform: scale(1.02);
          outline-color: rgba(25,227,255,.8);
          box-shadow: 0 0 52px rgba(25,227,255,.7), 0 0 90px rgba(25,227,255,.45);
        }
        /* List options: add subtle rim + glow on hover */
        .opt{ 
          border-radius:12px; 
          background: rgba(8,26,32,0.18); 
          border:1px solid rgba(25,227,255,0.3); 
          border-color: color-mix(in srgb, var(--row-color, #19E3FF) 60%, transparent);
          margin-bottom: 4px; 
          width: 100%;
          min-height: 44px;
          display: flex;
          align-items: center;
          pointer-events: auto;
        }
        .opt:hover{ 
          border-color: var(--row-color, #19E3FF);
          background: color-mix(in srgb, var(--row-color, #19E3FF) 22%, transparent);
          box-shadow: 
            0 0 20px color-mix(in srgb, var(--row-color, #19E3FF) 40%, transparent),
            0 0 40px color-mix(in srgb, var(--row-color, #19E3FF) 20%, transparent),
            inset 0 0 15px color-mix(in srgb, var(--row-color, #19E3FF) 25%, transparent);
          /* Remove scale to prevent option height jitter */
          transform: none;
          color: rgba(255, 255, 255, 1) !important;
        }
        /* Boost glow specifically for the Next Drop row */
        .next-drop-row{
          border-color: rgba(25,227,255,0.45) !important;
          outline-color: rgba(25,227,255,0.8) !important;
          box-shadow: 0 0 28px rgba(25,227,255,0.35), 0 0 64px rgba(25,227,255,0.25), inset 0 0 24px rgba(25,227,255,0.25) !important;
          background: linear-gradient(135deg, rgba(25, 227, 255, 0.12) 0%, rgba(25, 227, 255, 0.06) 100%) !important;
        }
        .opt[aria-selected="true"]{ border-color: var(--row-color, #19E3FF); }
        /* Fill the inside on hover like the other song rows (.opt:hover), keeping its stronger outer glow */
        .next-drop-row:hover{
          background: rgba(25, 227, 255, 0.3) !important;
          box-shadow: 0 0 28px rgba(25,227,255,0.45), 0 0 64px rgba(25,227,255,0.3), inset 0 0 15px rgba(25,227,255,0.2) !important;
          border-color: rgba(25,227,255,0.85) !important;
        }
        .next-drop-lock{
          filter: drop-shadow(0 0 2px currentColor) drop-shadow(0 0 7px currentColor);
          animation: nextDropLockGlow 2.2s ease-in-out infinite;
        }
        @keyframes nextDropLockGlow {
          50%{ filter: brightness(1.2) drop-shadow(0 0 3px currentColor) drop-shadow(0 0 12px currentColor); }
        }
        @media (prefers-reduced-motion: reduce){ .next-drop-lock{ animation: none; } }
        .holo-icon{ display:inline-flex; will-change: transform; }
        @keyframes holoPulse { 0%,100%{ transform: scale(1);} 50%{ transform: scale(1.06);} }
        .songs-icon{ display:inline-flex; align-items:center; 
          filter: brightness(1.25) saturate(1.6)
            drop-shadow(0 0 16px #19E3FF)
            drop-shadow(0 0 36px #19E3FF)
            drop-shadow(0 0 64px #19E3FF);
          /* Disable blend-mode to avoid compositing flicker over WebGL/canvas */
          mix-blend-mode: normal; 
          will-change: transform; 
          /* Avoid GPU re-composition flicker */
          backface-visibility: hidden; -webkit-backface-visibility: hidden;
          transform: translateZ(0);
        }
        /* Force neon-white glow when the music icon is shown in header */
        .songs-icon[data-icon="music"]{
          filter: brightness(2.0) contrast(1.12)
            drop-shadow(0 0 14px rgba(255,255,255,1))
            drop-shadow(0 0 36px rgba(255,255,255,0.95))
            drop-shadow(0 0 80px rgba(255,255,255,0.85));
          -webkit-filter: brightness(2.0) contrast(1.12)
            drop-shadow(0 0 14px rgba(255,255,255,1))
            drop-shadow(0 0 36px rgba(255,255,255,0.95))
            drop-shadow(0 0 80px rgba(255,255,255,0.85));
          mix-blend-mode: normal;
          /* no pulsing to avoid perceived flashing */
          animation: none;
        }
        .songs-icon[data-icon="music"] img{
          display: block;
          filter: brightness(2.0) contrast(1.15)
            drop-shadow(0 0 12px rgba(255,255,255,1))
            drop-shadow(0 0 28px rgba(255,255,255,0.95))
            drop-shadow(0 0 60px rgba(255,255,255,0.9));
          -webkit-filter: brightness(2.0) contrast(1.15)
            drop-shadow(0 0 12px rgba(255,255,255,1))
            drop-shadow(0 0 28px rgba(255,255,255,0.95))
            drop-shadow(0 0 60px rgba(255,255,255,0.9));
          backface-visibility: hidden; -webkit-backface-visibility: hidden; transform: translateZ(0);
        }
        .songs-label{ color:#EFFFFF; text-shadow: none; }
        .opt:hover .holo-icon{ 
          filter: brightness(1.5) saturate(2) drop-shadow(0 0 12px currentColor); 
          transform: scale(1.1); 
          animation-duration: 1.5s; 
        }
        .opt[aria-selected="true"] .holo-icon[data-element="heart"] img { filter: drop-shadow(0 0 5px rgba(252,84,175,1)) drop-shadow(0 0 14px rgba(252,84,175,.8)); }
        .opt[aria-selected="true"] .holo-icon[data-element="water"] img { filter: drop-shadow(0 0 5px rgba(56,182,255,1)) drop-shadow(0 0 14px rgba(56,182,255,.8)); }
        .opt[aria-selected="true"] .holo-icon[data-element="lightning"] img { filter: drop-shadow(0 0 5px rgba(242,239,29,1)) drop-shadow(0 0 14px rgba(242,239,29,.8)); }
        .opt[aria-selected="true"] .holo-icon[data-element="darkness"] img { filter: drop-shadow(0 0 5px rgba(255,255,255,1)) drop-shadow(0 0 14px rgba(255,255,255,.75)); }
        .opt:hover .song-title{ 
          text-shadow: 0 0 1px currentColor, 0 0 2px currentColor; 
          filter: none;
        }
        /* Holographic scrollbar styling */
        /* Reserve space for the native scrollbar and style it */
        .holo-scrollbar{
          /* Reserve a gutter so overlay scrollbars don't sit on top of content */
          scrollbar-gutter: stable both-edges;
          padding-right: 6px; /* small buffer to avoid overlap on macOS overlay scrollbars */
        }
        .holo-scrollbar::-webkit-scrollbar {
          width: 18px;
          background: rgba(8, 26, 32, 0.8);
          border-radius: 8px;
        }
        .holo-scrollbar::-webkit-scrollbar-track {
          background: rgba(8, 26, 32, 0.4);
          border-radius: 8px;
          border: 1px solid rgba(25, 227, 255, 0.2);
          box-shadow: inset 0 0 8px rgba(25, 227, 255, 0.1);
        }
        .holo-scrollbar::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, 
            rgba(25, 227, 255, 0.8) 0%, 
            rgba(25, 227, 255, 0.6) 50%, 
            rgba(25, 227, 255, 0.4) 100%);
          border-radius: 8px;
          border: 2px solid rgba(25, 227, 255, 0.3);
          box-shadow: 
            0 0 12px rgba(25, 227, 255, 0.6),
            0 0 24px rgba(25, 227, 255, 0.3),
            inset 0 0 8px rgba(255, 255, 255, 0.1);
          transition: all 0.3s ease;
        }
        .holo-scrollbar::-webkit-scrollbar-thumb:hover {
          background: linear-gradient(180deg, 
            rgba(25, 227, 255, 1) 0%, 
            rgba(25, 227, 255, 0.8) 50%, 
            rgba(25, 227, 255, 0.6) 100%);
          box-shadow: 
            0 0 20px rgba(25, 227, 255, 0.8),
            0 0 40px rgba(25, 227, 255, 0.5),
            inset 0 0 12px rgba(255, 255, 255, 0.2);
          transform: scale(1.1);
        }
        .holo-scrollbar::-webkit-scrollbar-corner {
          background: rgba(8, 26, 32, 0.8);
        }
        .filter-pill { 
          transition: all .2s ease;
        }
        .filter-pill:hover {
          outline: none;
        }
        /* Element-specific neon glows for circular buttons - inset glow */
        .filter-pill[data-element="heart"]:hover,
        .filter-pill[data-element="heart"][aria-pressed="true"] {
          box-shadow: inset 0 0 3px rgba(252, 84, 175, 1), inset 0 0 6px rgba(252, 84, 175, 0.7), inset 0 0 10px rgba(252, 84, 175, 0.4);
        }
        .filter-pill[data-element="water"]:hover,
        .filter-pill[data-element="water"][aria-pressed="true"] {
          box-shadow: inset 0 0 3px rgba(56, 182, 255, 1), inset 0 0 6px rgba(56, 182, 255, 0.7), inset 0 0 10px rgba(56, 182, 255, 0.4);
        }
        .filter-pill[data-element="lightning"]:hover,
        .filter-pill[data-element="lightning"][aria-pressed="true"] {
          box-shadow: inset 0 0 3px rgba(255, 199, 0, 1), inset 0 0 6px rgba(255, 199, 0, 0.7), inset 0 0 10px rgba(255, 199, 0, 0.4);
        }
        .filter-pill[data-element="darkness"]:hover,
        .filter-pill[data-element="darkness"][aria-pressed="true"] {
          box-shadow: inset 0 0 3px rgba(255, 255, 255, 1), inset 0 0 6px rgba(255, 255, 255, 0.7), inset 0 0 10px rgba(255, 255, 255, 0.4);
        }
        .filter-pill[data-element="heart"][aria-pressed="true"] {
          box-shadow: 0 0 10px rgba(252,84,175,.8), 0 0 22px rgba(252,84,175,.5), inset 0 0 8px rgba(252,84,175,.55);
        }
        .filter-pill[data-element="water"][aria-pressed="true"] {
          box-shadow: 0 0 10px rgba(56,182,255,.8), 0 0 22px rgba(56,182,255,.5), inset 0 0 8px rgba(56,182,255,.55);
        }
        .filter-pill[data-element="lightning"][aria-pressed="true"] {
          box-shadow: 0 0 10px rgba(242,239,29,.8), 0 0 22px rgba(242,239,29,.5), inset 0 0 8px rgba(242,239,29,.55);
        }
        .filter-pill[data-element="darkness"][aria-pressed="true"] {
          box-shadow: 0 0 10px rgba(255,255,255,.8), 0 0 22px rgba(255,255,255,.45), inset 0 0 8px rgba(255,255,255,.5);
        }
        .filter-pill[data-element]:hover,
        .filter-pill[data-element][aria-pressed="true"] {
          background: transparent !important;
          box-shadow: none !important;
        }
        /* :global because the icon is drawn by another component, so scoped styles never reach it */
        .filter-pill[data-element="heart"]:is(:hover, [aria-pressed="true"]) :global(.element-filter-icon-heart) {
          filter: brightness(1.35) saturate(1.25) drop-shadow(0 0 2px rgba(252,84,175,1)) drop-shadow(0 0 7px rgba(252,84,175,.95)) drop-shadow(0 0 13px rgba(252,84,175,.7)) !important;
        }
        .filter-pill[data-element="water"]:is(:hover, [aria-pressed="true"]) :global(.element-filter-icon-water) {
          filter: brightness(1.35) saturate(1.25) drop-shadow(0 0 2px rgba(56,182,255,1)) drop-shadow(0 0 7px rgba(56,182,255,.95)) drop-shadow(0 0 13px rgba(56,182,255,.7)) !important;
        }
        .filter-pill[data-element="lightning"]:is(:hover, [aria-pressed="true"]) :global(.element-filter-icon-lightning) {
          filter: brightness(1.35) saturate(1.25) drop-shadow(0 0 2px rgba(242,239,29,1)) drop-shadow(0 0 7px rgba(242,239,29,.95)) drop-shadow(0 0 13px rgba(242,239,29,.7)) !important;
        }
        .filter-pill[data-element="darkness"]:is(:hover, [aria-pressed="true"]) :global(.element-filter-icon-darkness) {
          filter: brightness(1.35) saturate(1.25) drop-shadow(0 0 2px rgba(255,255,255,1)) drop-shadow(0 0 7px rgba(255,255,255,.95)) drop-shadow(0 0 13px rgba(255,255,255,.7)) !important;
        }
        .filter-pill[data-element]:hover span[aria-hidden="true"],
        .filter-pill[data-element][aria-pressed="true"] span[aria-hidden="true"] {
          filter: brightness(1.35);
          text-shadow: 0 0 6px currentColor, 0 0 12px currentColor !important;
        }
      `}</style>
    </div>
  );
}
