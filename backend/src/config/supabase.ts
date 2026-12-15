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

// Compatibility exports used by the main branch storage services.
export const STORAGE_BUCKET = env.SUPABASE_STORAGE_BUCKET;
export const supabaseAdmin = supabase;

// Verify that the evidence storage bucket exists and is private.
export async function verifyPrivateStorageBucket(): Promise<void> {
  const { data, error } = await supabase.storage.listBuckets();

  if (error) {
    throw new Error('Unable to verify the private evidence storage bucket.');
  }

  const bucket = data?.find(
    (candidate) => candidate.name === STORAGE_BUCKET,
  );

  if (!bucket) {
    throw new Error(
      `Supabase Storage bucket "${STORAGE_BUCKET}" does not exist. Configure it manually in the Supabase dashboard.`,
    );
  }

  if (bucket.public) {
    throw new Error(
      `Supabase Storage bucket "${STORAGE_BUCKET}" must be private.`,
    );
  }
}
