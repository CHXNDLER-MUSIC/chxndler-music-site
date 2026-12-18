"use client";
import { useSearchParams } from "next/navigation";

import { useEffect, useRef, useState, type ReactNode } from "react";
import SongTracker from "@/components/admin/SongTracker";
import FinanceTab from "@/components/admin/FinanceTab";
import TasksTab from "@/components/admin/TasksTab";
import OverviewTab from "@/components/admin/OverviewTab";
import OutreachWorkspace from "@/components/admin/OutreachWorkspace";
import ContentTab from "@/components/admin/ContentTab";
import BrandNavigation from "@/components/admin/BrandNavigation";
import { sfx } from "@/lib/sfx";

type Tab = "overview" | "songs" | "content" | "outreach" | "tasks" | "finance";
type IconName = "overview" | "songs" | "content" | "outreach" | "tasks" | "finance" | "more";
const primary: Array<[Tab, string, IconName]> = [["overview", "OVERVIEW", "overview"], ["songs", "SONGS", "songs"], ["content", "CONTENT", "content"], ["tasks", "TASKS", "tasks"], ["outreach", "OUTREACH", "outreach"]];
const more: Array<[Tab, string, IconName]> = [["finance", "FINANCE", "finance"]];

function TabIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    songs: <><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></>,
    content: <><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></>,
    outreach: <><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></>,
    tasks: <><path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>,
    finance: <><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="M7 15h2m6 0h2"/></>,
    more: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="admin-tab-icon h-6 w-6 shrink-0">{paths[name]}</svg>;
}

export default function AdminTabs() {
  // Links inside the admin change the address without a popstate event, so follow it here too.
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<Tab>("overview");
  const [outreachSection, setOutreachSection] = useState<"pitches" | "templates" | "sync" | "collabs" | "gigs" | "contacts">("collabs");
  const [outreachSongId, setOutreachSongId] = useState("");
  const [outreachRequestId, setOutreachRequestId] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRoot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const readLocation = () => {
      const params = new URLSearchParams(window.location.search), requested = params.get("view")?.toLowerCase();
      const match = [...primary, ...more].find(([id]) => id === requested);
      const legacySubtab = requested === "sync" ? "sync" : requested === "gigs" ? "gigs" : requested === "connections" ? "contacts" : null;
      if (match) setTab(match[0]); else if (legacySubtab) setTab("outreach");
      const requestedSubtab = params.get("section")?.toLowerCase();
      const section = legacySubtab || requestedSubtab;
      if (["pitches", "templates", "gigs", "sync", "collabs", "contacts"].includes(section || "")) setOutreachSection(section as "pitches" | "templates" | "sync" | "collabs" | "gigs" | "contacts");
      setOutreachSongId(params.get("song") || "");
      setOutreachRequestId(params.get("request") || "");
      if (legacySubtab) { params.set("view", "outreach"); params.set("section", legacySubtab); window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`); }
    };
    readLocation(); window.addEventListener("popstate", readLocation);
    return () => window.removeEventListener("popstate", readLocation);
  }, [searchParams]);
  useEffect(() => {
    if (!moreOpen) return;
    const closeOutside = (event: PointerEvent) => { if (!moreRoot.current?.contains(event.target as Node)) setMoreOpen(false); };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setMoreOpen(false); };
    document.addEventListener("pointerdown", closeOutside); document.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("pointerdown", closeOutside); document.removeEventListener("keydown", closeOnEscape); };
  }, [moreOpen]);
  const choose = (value: Tab) => {
    try { sfx.play("change-channel", 0.3); } catch {}
    const nextOutreachSection = value === "outreach" ? "collabs" : outreachSection;
    if (value === "outreach") setOutreachSection("collabs");
    setTab(value); setMoreOpen(false);
    const params = new URLSearchParams(window.location.search); params.set("view", value);
    if (value === "outreach") params.set("section", nextOutreachSection); else params.delete("section");
    window.history.pushState(null, "", `${window.location.pathname}?${params.toString()}`);
  };
  return <>
    <div data-admin-header className="sticky top-0 z-[2147483647] mb-3 flex items-center justify-end bg-transparent py-1 sm:mb-6">
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"><BrandNavigation /></div>
      <nav aria-label="Music admin" className="admin-tabs relative z-[200] flex justify-end" ref={moreRoot}>
      <button type="button" aria-label="Open admin tabs" aria-expanded={moreOpen} aria-haspopup="menu" onClick={() => { try { sfx.play("click", 0.5); } catch {} setMoreOpen(value => !value); }} className="admin-menu-trigger flex h-12 w-12 items-center justify-center rounded-xl transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fd52af] sm:h-16 sm:w-16">
        <svg aria-hidden="true" viewBox="0 0 28 28" width="36" height="36" fill="none" stroke="#fd52af" strokeWidth="2.8" strokeLinecap="round" className="drop-shadow-[0_0_5px_rgba(253,82,175,1)] drop-shadow-[0_0_14px_rgba(253,82,175,.9)] sm:h-11 sm:w-11"><path d="M3 6h22M3 14h22M3 22h22"/></svg>
      </button>
      {moreOpen && <div role="menu" className="absolute right-0 top-full z-30 mt-2 max-h-[calc(100dvh-6rem)] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-xl border border-white/10 bg-[#15151b] p-2 shadow-2xl">{[...primary, ...more].map(([id, label, icon]) => <button key={id} type="button" role="menuitem" aria-current={tab === id ? "page" : undefined} data-tab={id} onClick={() => choose(id)} className={`admin-menu-item ${tab === id ? "is-active" : ""}`}><TabIcon name={icon}/><span>{label}</span></button>)}</div>}
      </nav>
    </div>
    {tab === "overview" ? <OverviewTab /> : tab === "songs" ? <SongTracker /> : tab === "content" ? <ContentTab /> : tab === "tasks" ? <TasksTab /> : tab === "outreach" ? <OutreachWorkspace initialSection={outreachSection} onSectionChange={section => { setOutreachSection(section); const params = new URLSearchParams(window.location.search); params.set("view", "outreach"); params.set("section", section); window.history.pushState(null, "", `${window.location.pathname}?${params.toString()}`); }} initialSongId={outreachSongId} requestId={outreachRequestId} /> : <FinanceTab />}
    <style jsx>{`
      .admin-tab-icon{width:1.25rem;height:1.25rem;flex:none}
      .admin-menu-item{display:flex;align-items:center;gap:.8rem;width:100%;border:0;border-radius:.7rem;background:transparent;padding:.95rem 1rem;text-align:left;color:rgba(255,255,255,.72);font-size:1.2rem;line-height:1.35}
      .admin-menu-item[data-tab="overview"]{--tab-accent:#59c9ff}.admin-menu-item[data-tab="songs"]{--tab-accent:#fd52af}.admin-menu-item[data-tab="content"]{--tab-accent:#a78bfa}.admin-menu-item[data-tab="outreach"]{--tab-accent:#ffc857}.admin-menu-item[data-tab="tasks"]{--tab-accent:#68d7b0}.admin-menu-item[data-tab="finance"]{--tab-accent:#82aaff}
      .admin-menu-item:hover,.admin-menu-item.is-active{color:var(--tab-accent);background:color-mix(in srgb,var(--tab-accent) 10%,#15151b)}
    `}</style>
  </>;
}
