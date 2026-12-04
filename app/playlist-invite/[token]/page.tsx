import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import PlaylistInvitationExperience from "@/components/playlist/PlaylistInvitationExperience";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Private Invitation · CHXNDLER", robots: { index: false, follow: false, noarchive: true }, referrer: "no-referrer" };

export default async function PlaylistInvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") || "https";
  const base = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || (host ? `${protocol}://${host}` : "http://localhost:3000");
  const response = await fetch(`${base}/api/playlist-invitations/${encodeURIComponent(token)}`, { cache: "no-store" });
  if (!response.ok) notFound();
  const data = await response.json();
  return <PlaylistInvitationExperience token={token} invitation={data.invitation} release={data.release} />;
}
