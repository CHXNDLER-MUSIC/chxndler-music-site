import { NextResponse } from "next/server";
import { getApiUser, isAdminUser, unauthorized, forbidden } from "@/lib/apiAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { laybackPath } from "@/lib/layback";
import { slugify } from "@/lib/slug";
import { supabaseTrackUrl } from "@/lib/supabaseTrackUrl";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await getApiUser();
  if (!auth) return unauthorized();
  if (!isAdminUser(auth.user)) return forbidden();
  const slug = new URL(request.url).searchParams.get("slug") || "";
  if (!slug || slug.length > 200) return NextResponse.json({ error: "Invalid song." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const { data } = await getSupabaseAdmin().storage.from("tracks").createSignedUrl(laybackPath(slugify(slug)), 60 * 60);
  // Songs without a layback in Drive keep using an uploaded instrumental, if there is one.
  const target = data?.signedUrl || new URL(supabaseTrackUrl(`${slug}-instrumental.mp3`), request.url).toString();
  return NextResponse.redirect(target, { status: 307, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
}
