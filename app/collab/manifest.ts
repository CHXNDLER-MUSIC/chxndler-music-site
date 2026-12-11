import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/collab",
    name: "CHXNDLER Collaborations",
    short_name: "CHXNDLER Collab",
    description: "Your CHXNDLER collaboration workspace.",
    start_url: "/collab",
    scope: "/collab",
    display: "standalone",
    background_color: "#111116",
    theme_color: "#2FAFF0",
    icons: [
      {
        src: "/icons/chxndler-192.webp",
        sizes: "192x192",
        type: "image/webp",
        purpose: "any maskable",
      },
      {
        src: "/icons/chxndler-512.webp",
        sizes: "512x512",
        type: "image/webp",
        purpose: "any maskable",
      },
    ],
  };
}
