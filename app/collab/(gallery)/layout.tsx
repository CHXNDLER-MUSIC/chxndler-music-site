import type { ReactNode } from "react";
import CollabGalleryServer, { collabMetadata } from "../CollabGalleryServer";

export const dynamic = "force-dynamic";
export const metadata = collabMetadata;

export default function CollabGalleryLayout({ children }: { children: ReactNode }) {
  return <>
    <CollabGalleryServer />
    {children}
  </>;
}
