
import { createClient } from '@supabase/supabase-js';
import { env } from './env';

// Server-side Supabase client.
// Never expose the service-role key to frontend code.
export const supabase = createClient(
  env.SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  },
);
