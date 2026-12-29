import { requireCallerMfa } from '../_shared/mfa.ts';
// Compatibility endpoint for previously installed clients. Sign-in and
// recovery now use Auth's own request limits and signed email hook.
import * as React from 'npm:react@18.3.1'
import { renderAsync } from 'npm:@react-email/components@0.0.22'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { InviteEmail } from '../_shared/email-templates/invite.tsx'
import { EmailChangeEmail } from '../_shared/email-templates/email-change.tsx'
import { deliverAuthEmail } from '../_shared/resend.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const SITE_NAME = 'PULSE Pickleball'
const ROOT_DOMAIN = 'pulsepb.com'
const FROM = 'PULSE <support@pulsepb.com>'

type AuthEmailType = 'recovery' | 'signup' | 'magiclink' | 'email_change' | 'invite'

const SUBJECTS = {
  invite: "You've been invited to PULSE",
  email_change: 'Confirm your new PULSE email',
}

const TEMPLATES = {
  invite: InviteEmail,
  email_change: EmailChangeEmail,
}

const ALLOWED: AuthEmailType[] = ['recovery', 'signup', 'magiclink', 'email_change', 'invite']

const ok = (body: Record<string, unknown> = { success: true }) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

const bad = (message: string, status = 400) =>
  new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })

  if (req.method !== 'POST') return bad('Method not allowed', 405)

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  )

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return bad('Invalid JSON body')
  }

  const type = String(body?.type ?? '') as AuthEmailType
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const newEmail =
    typeof body?.newEmail === 'string' ? body.newEmail.trim().toLowerCase() : ''
  let redirectTo = `https://${ROOT_DOMAIN}/`
  if (typeof body?.redirectTo === 'string') {
    try {
      const url = new URL(body.redirectTo)
      if (['https://pulsepb.com', 'https://www.pulsepb.com'].includes(url.origin)) redirectTo = url.href
    } catch { /* Use the canonical URL. */ }
  }

  if (!ALLOWED.includes(type)) return bad('Unsupported email type')
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return bad('Valid email required')
  if (type === 'email_change' && !newEmail) return bad('newEmail required for email_change')

  if (type === 'recovery' || type === 'signup' || type === 'magiclink') {
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } })
    try {
      const { error } = type === 'recovery'
        ? await client.auth.resetPasswordForEmail(email, { redirectTo: new URL('/reset-password', redirectTo).href })
        : type === 'signup'
        ? await client.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectTo } })
        : await client.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo, shouldCreateUser: false } })
      if (error?.status === 429) return bad('Please wait before trying again', 429)
      if (error && (!error.status || error.status >= 500)) return bad('Email temporarily unavailable', 503)
      // A valid request returns the same response regardless of membership.
      return ok()
    } catch { return bad('Email temporarily unavailable', 503) }
  }

  // Invitations and email changes require the caller's own verified session.
  const jwt = req.headers.get('Authorization')?.replace('Bearer ', '') ?? ''
  const mfaDenial = await requireCallerMfa(req); if (mfaDenial) return mfaDenial;
  const { data: caller } = await admin.auth.getUser(jwt)
  if (!caller?.user || (type === 'email_change' && caller.user.email?.toLowerCase() !== email)) {
    return bad('Unauthorized', 401)
  }

  try {
    const options = { redirectTo }
    const { data: link, error: linkError } = await admin.auth.admin.generateLink(
      type === 'email_change'
        ? { type: 'email_change_new', email, newEmail, options }
        : { type, email, options },
    )

    if (linkError || !link?.properties?.action_link) {
      // Never disclose whether an address exists.
      if (linkError && (!linkError.status || linkError.status >= 500)) return bad('Email temporarily unavailable', 503)
      return ok()
    }

    const recipient = type === 'email_change' ? newEmail : email
    const props = {
      siteName: SITE_NAME,
      siteUrl: `https://${ROOT_DOMAIN}`,
      recipient,
      confirmationUrl: link.properties.action_link,
      email,
      oldEmail: email,
      newEmail,
    }

    const message = React.createElement<typeof props>(TEMPLATES[type], props)
    const html = await renderAsync(message)
    const text = await renderAsync(message, { plainText: true })

    await deliverAuthEmail({ to: recipient, from: FROM, subject: SUBJECTS[type], html, text },
      type, row => admin.from('email_send_log').insert(row))
    return ok()
  } catch {
    console.error('Auth email delivery failed', { type })
    return bad('Failed to send email', 500)
  }
})
