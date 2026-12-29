/** Auth verifies the token on the issuing backend before returning to PULSE.
 * The hook's site_url is the frontend, not the Auth API origin.
 */
export function buildAuthActionUrl(supabaseUrl: string, emailType: string, tokenHash: string, redirectTo: string): string {
  // Reauthentication sends an OTP to enter in the app; its template has no
  // verification link and must not depend on a token hash being supplied.
  if (emailType === 'reauthentication') return '';
  if (!tokenHash) throw new Error('Missing email verification token');
  const actionUrl = new URL('/auth/v1/verify', supabaseUrl);
  actionUrl.searchParams.set('token', tokenHash);
  actionUrl.searchParams.set('type', emailType);
  // Supabase validates this destination against the project's allowlist.
  if (redirectTo) actionUrl.searchParams.set('redirect_to', redirectTo);
  return actionUrl.toString();
}

// These URLs are pinned to the app served by this issuer. Never send a
// credential to an arbitrary redirect origin. Preserve Supabase verification
// for other projects, account changes, native links and older clients.
export function buildPulseEmailUrl(supabaseUrl: string, type: string, hash: string, redirectTo: string): string {
  const fallback = buildAuthActionUrl(supabaseUrl, type, hash, redirectTo);
  if (new URL(supabaseUrl).origin !== 'https://rqfqwavhtfwwtmfjnxkx.supabase.co' ||
      (type !== 'signup' && type !== 'recovery')) return fallback;
  let destination: URL;
  try { destination = new URL(redirectTo); } catch { return fallback; }
  if (!['https://pulsepb.com', 'https://www.pulsepb.com'].includes(destination.origin) ||
      destination.searchParams.get('confirm') !== '1' ||
      destination.pathname !== (type === 'recovery' ? '/reset-password' : '/auth')) return fallback;
  const link = new URL('/auth/confirm', destination.origin);
  const redirect = destination.searchParams.get('redirect');
  // The app additionally requires a recognized invite, share or assessment.
  if (redirect?.startsWith('/') && !redirect.startsWith('//') && !redirect.includes('\\')) {
    link.searchParams.set('redirect', redirect);
  }
  // A GET, including a mailbox safety scan, never consumes the link. The
  // fragment stays in the browser until the player confirms via verifyOtp.
  link.hash = new URLSearchParams({ type, token_hash: hash }).toString();
  return link.toString();
}
