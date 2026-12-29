import { deliverAuthEmail } from '../_shared/resend.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { mfaEmailHandler } from '../_shared/mfa-handlers.ts';
import { readCallerMfa } from '../_shared/mfa.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
Deno.serve(mfaEmailHandler('send', {
  read: readCallerMfa,
  rpc: (name, args) => admin.rpc(name, args),
  deliver: async (email, challengeId) => {
    await deliverAuthEmail(
      { ...email, replyTo: email.reply_to, to: email.to[0], idempotencyKey: `mfa-${challengeId}` },
      'mfa',
      row => admin.from('email_send_log').insert(row),
    );
  },
}));
