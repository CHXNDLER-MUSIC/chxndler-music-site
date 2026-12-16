import { redirect } from "next/navigation";
import CollabAccessGate from "@/components/collab/CollabAccessGate";
import { COLLAB_PATH } from "@/lib/collabCatalog.mjs";
import { getGallerySession } from "../CollabGalleryServer";

export default async function CollabPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [inviteSession, { next }] = await Promise.all([getGallerySession(), searchParams]);
  const returnTo = typeof next === "string" && next.startsWith("/collab/workspace") ? next : COLLAB_PATH;
  if (!inviteSession) return <CollabAccessGate returnTo={returnTo} />;
  if (returnTo !== COLLAB_PATH) redirect(returnTo);
  return null;
}
