"use client";

import { useState } from "react";
import GigOutreachTab from "@/components/admin/GigOutreachTab";
import SetlistBuilder from "@/components/admin/SetlistBuilder";
import SongIntrosPage from "@/components/admin/SongIntrosPage";

type View = "gigs" | "setlists" | "intros";
const views: Array<[View, string]> = [["gigs", "Gig Outreach"], ["setlists", "Setlists"], ["intros", "Song Intros"]];

export default function GigsWorkspace() {
  const [view, setView] = useState<View>("gigs");
  return <div className="space-y-5">
    <nav aria-label="Gig tools" className="flex gap-1 overflow-x-auto rounded-xl border border-white/[.07] bg-[#101014] p-1">
      {views.map(([value, label]) => <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)} className={`min-h-11 shrink-0 rounded-lg px-4 text-sm font-semibold ${view === value ? "bg-white/[.08] text-white" : "text-white/50 hover:bg-white/[.04] hover:text-white"}`}>{label}</button>)}
    </nav>
    {view === "gigs" ? <GigOutreachTab /> : view === "setlists" ? <SetlistBuilder /> : <SongIntrosPage />}
  </div>;
}
