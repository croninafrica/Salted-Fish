import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_ARTICLE_SUPABASE_URL as string) || '';
const supabaseAnonKey = (import.meta.env.VITE_ARTICLE_SUPABASE_ANON_KEY as string) || '';

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    'Supabase environment variables are missing. Please configure VITE_ARTICLE_SUPABASE_URL and VITE_ARTICLE_SUPABASE_ANON_KEY in your .env file.'
  );
}

import type { SupabaseClient } from '@supabase/supabase-js';

// Avoid throwing immediately during bundle loading if variables are missing
export const supabase: SupabaseClient = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : (null as any);
