import { redirect } from "next/navigation";
import CollaborationWorkspace from "@/components/collab/CollaborationWorkspace";
import { getCollabInviteSession } from "@/lib/collabAccess";

export const dynamic = "force-dynamic";

export default async function CollaboratorWorkspacePage({ searchParams }: { searchParams: Promise<{ requestId?: string }> }) {
  const session = await getCollabInviteSession();
  const params = await searchParams;
  if (!session) redirect(`/collab?next=${encodeURIComponent(`/collab/workspace${params.requestId ? `?requestId=${encodeURIComponent(params.requestId)}` : ""}`)}`);
  return <CollaborationWorkspace requestId={params.requestId || ""} admin={false} />;
}
