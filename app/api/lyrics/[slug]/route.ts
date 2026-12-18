import { NextResponse } from 'next/server';
import { findLyrics } from '@/lib/songLyrics';
import { getSupabaseAdmin } from '@/lib/supabase-admin';

// Ensure Node.js runtime for fs access in all environments
export const runtime = 'nodejs';
// Avoid any static optimization — always resolve at request time
export const dynamic = 'force-dynamic';

function database() {
  // Lyrics files still work without database settings.
  try { return getSupabaseAdmin(); } catch { return null; }
}

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const slug = ((await ctx.params)?.slug || '').toLowerCase();
  const headers = { 'Cache-Control': 'no-store' };
  if (!slug || slug.length > 200) return NextResponse.json({ error: 'Missing slug' }, { status: 400, headers });
  try {
    const content = await findLyrics(database(), slug);
    if (!content) return NextResponse.json({ error: 'Lyrics not found' }, { status: 404, headers });
    return NextResponse.json({ slug, content }, { headers });
  } catch (cause) {
    console.error('[lyrics] Lookup failed:', cause);
    return NextResponse.json({ error: 'Failed to load lyrics' }, { status: 500, headers });
  }
}
