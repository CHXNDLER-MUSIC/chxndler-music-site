import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Admin | CHXNDLER",
  manifest: "/admin/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "CHXNDLER",
    statusBarStyle: "black-translucent",
  },
  icons: {
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  other: {
    "mobile-web-app-capable": "yes",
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
