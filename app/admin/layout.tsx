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
  // Admin pages keep a transparent <main> so this shows through.
  return <>
    {/* A fixed layer rather than background-attachment, which iOS ignores. */}
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 bg-[#08080b] bg-cover bg-top bg-no-repeat print:hidden" style={{ backgroundImage: "url('/elements/chxndler-studio-background.webp')" }} />
    <div className="relative">{children}</div>
  </>;
}
