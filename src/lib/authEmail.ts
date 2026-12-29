import { supabase } from "@/integrations/supabase/client";

// Opt in only from web builds that include the confirmation screen. The
// signed email hook deploys before Firebase and also serves older clients.
export function emailReturnUrl(callback: string) {
  const url = new URL(callback);
  url.searchParams.set('confirm', '1');
  return url.href;
}

// Use Auth's rate limits and signed PULSE email hook for both recovery entry
// points. A successful request deliberately says nothing about membership.
export async function requestPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: emailReturnUrl(window.location.origin + '/reset-password'),
  });
  if (error) throw error;
}

export function resetRequestError(error: unknown) {
  if (error && typeof error === 'object' && 'status' in error && error.status === 429) {
    return 'Please wait a minute before requesting another link. Check your inbox for the latest email.';
  }
  return 'We couldn’t confirm the request. Check your inbox and connection before trying again.';
}
