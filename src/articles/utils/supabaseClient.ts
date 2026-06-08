import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_ARTICLE_SUPABASE_URL as string) || '';
const supabaseAnonKey = (import.meta.env.VITE_ARTICLE_SUPABASE_ANON_KEY as string) || '';

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    'Supabase environment variables are missing. Please configure VITE_ARTICLE_SUPABASE_URL and VITE_ARTICLE_SUPABASE_ANON_KEY in your .env file.'
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
