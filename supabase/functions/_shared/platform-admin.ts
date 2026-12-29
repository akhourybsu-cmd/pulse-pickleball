/** Keep the caller's JWT for the owner check, even in service-backed handlers.
 * userId must come from auth.getUser. Only an explicit grant is sufficient. */
export async function isVerifiedOwner(req: Request, userId: string, deps = {
  url: Deno.env.get('SUPABASE_URL') ?? '', key: Deno.env.get('SUPABASE_ANON_KEY') ?? '', fetch,
}): Promise<boolean> {
  const authorization = req.headers.get('authorization');
  if (!authorization?.match(/^Bearer \S+$/i) || !userId || !deps.key || !deps.url) return false;
  try {
    const response = await deps.fetch(`${deps.url}/rest/v1/rpc/platform_admin_access`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: { Authorization: authorization, apikey: deps.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_user_id: userId }),
    });
    return response.ok && await response.json() === 'granted';
  } catch {
    return false;
  }
}
