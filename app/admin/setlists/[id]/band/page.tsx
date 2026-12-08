import { getApiUser, isAdminUser } from "@/lib/apiAuth";
import AdminLoginForm from "@/components/admin/AdminLoginForm";
import SetlistDocument from "@/components/admin/SetlistDocument";
import { BrandAudioProvider } from "@/components/brand-pitch/BrandAudioContext";
export default async function AdminBandSetlistPage({ params }: { params: Promise<{ id: string }> }) {
  const auth = await getApiUser();
  if (!auth || !isAdminUser(auth.user)) return <AdminLoginForm signedInEmail={auth?.user.email || ""} />;
  const { id } = await params;
  return <BrandAudioProvider><SetlistDocument id={id} kind="band" /></BrandAudioProvider>;
}
