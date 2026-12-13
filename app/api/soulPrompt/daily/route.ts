import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { getLocalDateString } from '@/utils/dateHelpers';
import { ensureTodaySoulPrompt } from '@/lib/ensureTodaySoulPrompt';

// Server-side Supabase client with service role
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

export async function GET(request: NextRequest) {
  try {
    // Get today's date in local timezone YYYY-MM-DD format
    const today = getLocalDateString();

    // ALWAYS check Supabase first - the table is the source of truth
    let { data: dailyPrompt, error: dailyError } = await supabase
      .from('soul_daily_prompts')
      .select(`
        id,
        prompt_date,
        element,
        intention,
        prompt
      `)
      .eq('prompt_date', today)
      .maybeSingle();

    if (dailyError && dailyError.code !== 'PGRST116') {
      console.error('Error fetching daily prompt:', dailyError);
      throw new Error(`Failed to fetch daily prompt: ${dailyError.message}`);
    }

    // If daily prompt exists in database, use it as the absolute source of truth
    if (dailyPrompt) {
      if (process.env.NODE_ENV !== "production") console.log(`Using daily prompt from database for ${today}: element=${dailyPrompt.element}`);
      
      // Ensure we have valid prompt data
      if (!dailyPrompt?.intention || !dailyPrompt?.prompt) {
        console.error('Invalid daily prompt data in database:', dailyPrompt);
        throw new Error('Invalid daily prompt structure in database');
      }

      // Validate that the daily prompt ID is a proper UUID (allow temporary relic-id-here)
      const isValidUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(dailyPrompt.id);
      const isProblematicValue = (dailyPrompt.id.includes('relic') && dailyPrompt.id !== 'relic-id-here') ||
                                dailyPrompt.id.includes('placeholder') ||
                                dailyPrompt.id.includes('example');

      if (!isValidUUID && dailyPrompt.id !== 'relic-id-here') {
        console.error('Invalid daily prompt ID in database:', dailyPrompt.id);
        throw new Error('Daily prompt data is corrupted in the database. Please contact support.');
      }

      if (isProblematicValue) {
        console.error('Problematic daily prompt ID in database:', dailyPrompt.id);
        throw new Error('Daily prompt data contains placeholder values in the database. Please contact support.');
      }

      return NextResponse.json({
        id: dailyPrompt.id, // Add the daily prompt ID for journal entries
        prompt_date: dailyPrompt.prompt_date,
        element: dailyPrompt.element, // This comes directly from the database
        intention: {
          id: dailyPrompt.id,
          text: dailyPrompt.intention,
          element: dailyPrompt.element,
          prompt_type: 'intention'
        },
        entry_text: {
          id: dailyPrompt.id,
          text: dailyPrompt.prompt, // The 'prompt' column serves as entry_text prompt
          element: dailyPrompt.element,
          prompt_type: 'reflection'
        },
      });
    }

    // Keep the journal usable on dates without a curated database row. The
    // fallback is display-only; saving an entry will leave prompt_id null.
    const fallback = await ensureTodaySoulPrompt();
    return NextResponse.json({
      id: fallback.id || '',
      prompt_date: fallback.prompt_date || today,
      element: fallback.element,
      intention: {
        id: fallback.id || '',
        text: fallback.intention,
        element: fallback.element,
        prompt_type: 'intention'
      },
      entry_text: {
        id: fallback.id || '',
        text: fallback.reflection,
        element: fallback.element,
        prompt_type: 'reflection'
      }
    });

  } catch (error) {
    console.error('Error in daily prompts API:', error);
    
    return NextResponse.json(
      { 
        error: 'Database connection failed',
        message: 'Could not connect to soul prompts database. Please try again later.',
        date: getLocalDateString()
      },
      { status: 500 }
    );
  }
}
