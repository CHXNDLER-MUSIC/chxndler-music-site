import Link from "next/link";
import { COLLAB_PATH } from "@/lib/collabCatalog.mjs";

export default function CollabSongNotFound() {
  return <main className="grid min-h-[100svh] place-items-center bg-black px-6 text-center text-white">
    <section>
      <h1 className="text-2xl font-bold">This song is unavailable for collaboration.</h1>
      <Link href={COLLAB_PATH} className="mt-5 inline-block font-semibold text-[#ff3ea5] hover:underline">
        Back to Open for Collab
      </Link>
    </section>
  </main>;
}
