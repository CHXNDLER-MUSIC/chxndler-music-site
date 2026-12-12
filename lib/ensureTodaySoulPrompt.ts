import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { getLocalDateString } from '@/utils/dateHelpers';

export interface SoulPrompt {
  id?: string;
  prompt_date: string;
  element: string;
  intention: string;
  reflection: string;
}

function today() {
  return getLocalDateString();
}

export async function ensureTodaySoulPrompt() {
  const admin = getSupabaseAdmin();
  const date = today();

  try {
    // 1. Check for an existing prompt for today
    const { data: existing, error: fetchError } = await admin
      .from('soul_daily_prompts')
      .select('*')
      .eq('prompt_date', date)
      .maybeSingle();

    if (fetchError && fetchError.code !== 'PGRST116') {
      console.error('Soul fetch error:', fetchError);
      throw fetchError;
    }

    if (existing) {
      return { ...existing, reflection: existing.reflection || existing.prompt || '' };
    }

    // Daily prompts are curated records. Do not create one during page render:
    // production schemas require intention_prompt_id and reflection_prompt_id,
    // so inserting legacy inline fields fails and logs a server error.
    return {
      prompt_date: date,
      element: 'heart',
      intention: 'Lead with softness, that is where the strongest magic lives.',
      reflection: 'What does my heart need from me this morning to feel safe and open?',
    };
  } catch (error: any) {
    console.error('Error in ensureTodaySoulPrompt:', {
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
    throw error;
  }
}
