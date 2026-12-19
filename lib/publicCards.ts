/**
 * Reads the public card catalog without the signed-in Supabase client.
 * That client makes every request wait for its sign-in check, which is shared by all
 * open tabs, and cards are the same for everyone, so there's nothing to wait for.
 */
export async function fetchPublicCards(): Promise<any[]> {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/cards?select=*&order=card_name.asc`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Cards request failed (${response.status})`);
  return response.json();
}
