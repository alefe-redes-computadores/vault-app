import { createClient } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase/client';
import * as recovery from '../../lib/supabase/password-recovery';
import * as account from '../../lib/supabase/account-security';
import { parseVaultAuthCallback } from '../../lib/supabase/account-contract.mjs';
import { Capacitor } from '@capacitor/core';

Object.assign(window, {
  vaultAuthLab: {
    recovery, account, client: supabase, parse: parseVaultAuthCallback,
    native: () => { Capacitor.getPlatform = () => 'android'; },
    newClient: () => createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
    )
  }
});
