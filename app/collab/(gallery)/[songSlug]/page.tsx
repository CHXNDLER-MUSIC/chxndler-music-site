import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CollabAccessGate from "@/components/collab/CollabAccessGate";
import { collabSongPath } from "@/lib/collabCatalog.mjs";
import { getGallerySession, getOpenCollabSong } from "../../CollabGalleryServer";

type Props = { params: Promise<{ songSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { songSlug } = await params;
  const song = await getOpenCollabSong(songSlug);
  if (!song) notFound();

  const title = `${song.title} | Open for Collab with CHXNDLER`;
  const description = `Explore a collaboration with CHXNDLER on “${song.title}” in The Heartverse.`;
  const url = collabSongPath(songSlug);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: "CHXNDLER",
      type: "website",
      images: [{ url: song.coverArt, alt: `${song.title} cover artwork` }],
    },
    twitter: { card: "summary_large_image", title, description, images: [song.coverArt] },
  };
}

export default async function CollabSongPage({ params }: Props) {
  const { songSlug } = await params;
  const [song, session] = await Promise.all([getOpenCollabSong(songSlug), getGallerySession()]);
  if (!song || session?.scope === "video" || (session?.scope === "song" && session.song_id !== song.id)) notFound();
  if (!session) return <CollabAccessGate returnTo={collabSongPath(songSlug)} />;
  return null;
}
