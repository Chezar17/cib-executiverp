import { createClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL } from './config.js'

const serviceClientOpts = {
  auth: { persistSession: false, autoRefreshToken: false },
}

/**
 * Server-side client. Uses the service role key when it is set (Vercel env
 * SUPABASE_SERVICE_ROLE_KEY) so the users / sessions tables can be locked
 * against the public anon key. Falls back to the anon key otherwise.
 */
export function getSupabase() {
  const key =
    typeof SUPABASE_SERVICE_ROLE_KEY === 'string' && SUPABASE_SERVICE_ROLE_KEY.length > 0
      ? SUPABASE_SERVICE_ROLE_KEY
      : SUPABASE_KEY
  return createClient(SUPABASE_URL, key, serviceClientOpts)
}

/**
 * Prefer for server routes after custom auth (Bearer / cookie): uses service role when set so RLS
 * does not block inserts. Fallback is anon — will fail under strict RLS.
 */
export function getSupabaseService() {
  const key =
    typeof SUPABASE_SERVICE_ROLE_KEY === 'string' &&
    SUPABASE_SERVICE_ROLE_KEY.length > 0
      ? SUPABASE_SERVICE_ROLE_KEY
      : SUPABASE_KEY
  return createClient(SUPABASE_URL, key, serviceClientOpts)
}
