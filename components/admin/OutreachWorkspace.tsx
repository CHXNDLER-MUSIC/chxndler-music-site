"use client";

import { useEffect, useState } from "react";
import GigOutreachTab from "@/components/admin/GigOutreachTab";
import IndustryConnectionsTab from "@/components/admin/IndustryConnectionsTab";
import CollaborationOutreachTab from "@/components/admin/CollaborationOutreachTab";
import OutreachTemplatesTab from "@/components/admin/OutreachTemplatesTab";
import PlaylistSyncWorkspace from "@/components/admin/PlaylistSyncWorkspace";

type Section = "collabs" | "contacts" | "pitches" | "sync" | "gigs" | "templates";
const sections: Array<[Section, string, string]> = [
  ["collabs", "COLLABS", "#7dd3fc"], ["contacts", "CONTACTS", "#c4b5fd"],
  ["pitches", "PLAYLISTS", "#f9a8d4"], ["sync", "SYNC", "#67e8f9"],
  ["gigs", "GIGS", "#fcd34d"], ["templates", "TEMPLATES", "#86efac"],
];

export default function OutreachWorkspace({ initialSection = "collabs", onSectionChange, initialSongId = "", requestId = "" }: { initialSection?: Section; onSectionChange?: (section: Section) => void; initialSongId?: string; requestId?: string }) {
  const [section, setSection] = useState<Section>(initialSection);
  const [launchContactId, setLaunchContactId] = useState("");
  const [syncContactId, setSyncContactId] = useState("");
  const [syncPitchType, setSyncPitchType] = useState<"project" | "catalog">("project");
  const [launchOpportunityId, setLaunchOpportunityId] = useState("");
  const [contactProfileId, setContactProfileId] = useState("");
  const visibleSections = initialSongId
    ? (["pitches", "sync", "collabs"] as Section[]).map(id => sections.find(([sectionId]) => sectionId === id)!).filter(Boolean)
    : sections;
  useEffect(() => setSection(initialSection), [initialSection]);
  function changeSection(value: Section) { setSection(value); onSectionChange?.(value); }
  return <section>
    <div role="tablist" aria-label="Outreach sections" className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-white/[.07] bg-[#101014] p-1">
      {visibleSections.map(([id, label, color]) => <button key={id} type="button" role="tab" aria-selected={section === id} onClick={() => changeSection(id)} style={{ color, backgroundColor: section === id ? `color-mix(in srgb, ${color} 16%, #101014)` : undefined }} className="shrink-0 rounded-lg px-3 py-2.5 text-base font-semibold transition hover:bg-white/[.06]">{label}</button>)}
    </div>
    {section === "templates" ? <OutreachTemplatesTab /> : section === "gigs" ? <GigOutreachTab /> : section === "contacts" ? <IndustryConnectionsTab initialContactId={contactProfileId} onInitialContactOpened={() => setContactProfileId("")} onPitchContact={id => { setLaunchContactId(id); setLaunchOpportunityId(""); changeSection("pitches"); }} onPitchSyncContact={(id, type) => { setSyncContactId(id); setSyncPitchType(type); changeSection("sync"); }} onOpenOpportunity={id => { setLaunchOpportunityId(id); setLaunchContactId(""); changeSection("pitches"); }} /> : section === "sync" ? <PlaylistSyncWorkspace category="Sync" songId={initialSongId} contactId={syncContactId} initialPitchType={syncPitchType} /> : section === "collabs" ? <CollaborationOutreachTab songId={initialSongId} requestId={requestId} /> : <PlaylistSyncWorkspace category="Playlists" songId={initialSongId} contactId={launchContactId} launchContactId={launchContactId} launchOpportunityId={launchOpportunityId} onOpenContact={id => { setContactProfileId(id); changeSection("contacts"); }} onLaunchConsumed={() => { setLaunchContactId(""); setLaunchOpportunityId(""); }} />}
  </section>;
}
