import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { PRODUCTION_SUPABASE_PROJECT, PRODUCTION_SUPABASE_URL } from '../src/lib/backendPolicy.mjs';

// Read-only diagnostics. The Management API can return confidential settings.
// Only fixed labels and booleans may leave this function, even on errors.
export async function accountReadiness({ projectRef, accessToken, fetchImpl = fetch }) {
  if (projectRef !== PRODUCTION_SUPABASE_PROJECT || !accessToken?.startsWith('sbp_')) {
    throw new Error('Expected the approved PULSE production deployment target.');
  }
  const response = await fetchImpl(`https://api.supabase.com/v1/projects/${projectRef}/config/auth`, {
    method: 'GET', redirect: 'error', signal: AbortSignal.timeout(15_000),
    headers: { Authorization: 'Bearer ' + accessToken },
  });
  if (!response.ok) throw new Error('Hosted account settings unavailable.');
  const config = await response.json();
  const hook = PRODUCTION_SUPABASE_URL + '/functions/v1/auth-email-hook';
  return {
    'Google sign-in': config.external_google_enabled === true,
    'Email sign-in': config.external_email_enabled === true,
    'Email confirmation': config.mailer_autoconfirm === false,
    'PULSE site URL': ['https://pulsepb.com', 'https://pulsepb.com/'].includes(config.site_url),
    'PULSE email hook': config.hook_send_email_enabled === true && config.hook_send_email_uri === hook,
    'Manual provider linking': config.security_manual_linking_enabled === true,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const checks = await accountReadiness({
      projectRef: process.env.SUPABASE_PROJECT_REF, accessToken: process.env.SUPABASE_ACCESS_TOKEN,
    });
    for (const [name, ready] of Object.entries(checks)) {
      console.log(ready ? `Verified account setting · ${name}` : `::warning::Check hosted account setting · ${name}`);
    }
  } catch {
    // The existing release token may be scoped to SQL and function deployment.
    console.log('::warning::Account configuration could not be checked. Verify hosted Auth settings directly.');
  }
}
