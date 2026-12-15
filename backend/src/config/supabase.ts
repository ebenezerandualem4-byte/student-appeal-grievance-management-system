import { createClient } from '@supabase/supabase-js';
import { env } from './env';

export const STORAGE_BUCKET = env.SUPABASE_STORAGE_BUCKET;

export const supabaseAdmin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});
