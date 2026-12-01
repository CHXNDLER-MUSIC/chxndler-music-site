import { redirect } from "next/navigation";
import CollaborationWorkspace from "@/components/collab/CollaborationWorkspace";
import { getApiUser, isAdminUser } from "@/lib/apiAuth";

export const dynamic = "force-dynamic";

export default async function AdminCollaborationWorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  const auth = await getApiUser();
  if (!auth || !isAdminUser(auth.user)) redirect("/login?next=%2Fadmin%2Fcollaborations");
  const { id } = await params;
  return <CollaborationWorkspace requestId={id} admin />;
}
