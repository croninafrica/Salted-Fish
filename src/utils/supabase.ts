import { createClient } from '@supabase/supabase-js';

// 从环境变量读取 Supabase 的 URL 和 Anon Key
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// 只有在两者都存在时才进行初始化，否则将在页面提示配置
export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

// 辅助函数：判断 Supabase 是否已经完成配置
export const isSupabaseConfigured = (): boolean => {
  return !!(supabaseUrl && supabaseAnonKey && supabase);
};
