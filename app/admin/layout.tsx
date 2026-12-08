import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Admin | CHXNDLER",
  manifest: "/admin/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "CHXNDLER Admin",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#09090c",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
