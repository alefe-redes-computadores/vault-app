import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    flowType: 'pkce',
    // The explicit callback owns PKCE exchange; no implicit session or stale-session success.
    detectSessionInUrl: typeof window === 'undefined' || !/^\/auth\/callback\/?$/.test(window.location.pathname),
    persistSession: true,
    autoRefreshToken: true,
  },
})
