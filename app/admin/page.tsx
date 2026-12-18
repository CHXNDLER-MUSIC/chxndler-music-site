import { getApiUser, isAdminUser } from "@/lib/apiAuth";
import AdminTabs from "@/components/admin/AdminTabs";
import AdminLoginForm from "@/components/admin/AdminLoginForm";

export default async function AdminHome() {
  const auth = await getApiUser();
  if (!auth || !isAdminUser(auth.user)) return <AdminLoginForm signedInEmail={auth?.user.email || ""} />;

  return <main className="admin-dashboard min-h-screen px-5 py-8 text-white sm:px-10 sm:py-12" style={{ background: "transparent" }}>
    {/* A fixed layer rather than background-attachment, which iOS ignores. */}
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 bg-[#08080b] bg-cover bg-top bg-no-repeat" style={{ backgroundImage: "url('/elements/chxndler-studio-background.png')" }} />
    <div className="relative mx-auto max-w-7xl">
      <AdminTabs />
    </div>
  </main>;
}
