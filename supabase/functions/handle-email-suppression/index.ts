import { createClient } from 'npm:@supabase/supabase-js@2'
import { Resend } from 'npm:resend'

import { deliveryOutcome } from '../_shared/email-events.ts'

interface ResendWebhookEvent {
  type: string
  created_at?: string
  data?: {
    email?: string
    email_id?: string
    to?: string | string[]
    [key: string]: unknown
  }
}

function jsonResponse(data: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function getRecipients(event: ResendWebhookEvent): string[] {
  const recipients = new Set<string>()
  const to = event.data?.to
  if (typeof to === 'string') recipients.add(to)
  if (Array.isArray(to)) {
    for (const email of to) {
      if (typeof email === 'string') recipients.add(email)
    }
  }
  if (typeof event.data?.email === 'string') recipients.add(event.data.email)

  return [...recipients]
    .map((email) => email.trim().toLowerCase())
    .filter((email) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const resendApiKey = Deno.env.get('RESEND_API_KEY')
  const webhookSecret = Deno.env.get('RESEND_WEBHOOK_SECRET')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!resendApiKey || !webhookSecret || !supabaseUrl || !supabaseServiceKey) {
    console.error('Email suppression handler is missing required environment variables')
    return jsonResponse({ error: 'Server configuration error' }, 500)
  }

  let event: ResendWebhookEvent
  try {
    const rawBody = await req.text()
    const resend = new Resend(resendApiKey)
    event = resend.webhooks.verify({
      payload: rawBody,
      headers: {
        id: req.headers.get('svix-id') ?? '',
        timestamp: req.headers.get('svix-timestamp') ?? '',
        signature: req.headers.get('svix-signature') ?? '',
      },
      webhookSecret,
    }) as unknown as ResendWebhookEvent
  } catch {
    console.error('Invalid Resend webhook signature')
    return jsonResponse({ error: 'Invalid signature' }, 401)
  }

  const outcome = deliveryOutcome(event.type)
  if (!outcome) {
    return jsonResponse({ success: true, ignored: true })
  }

  const recipients = getRecipients(event)
  if (recipients.length === 0) {
    console.error('Resend event did not include a recipient', {
      eventType: event.type,
    })
    return jsonResponse({ error: 'Invalid payload' }, 400)
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false },
  })
  const messageId = typeof event.data?.email_id === 'string'
    ? event.data.email_id
    : null
  const metadata = {
    provider: 'resend',
    event_type: event.type,
    event_id: req.headers.get('svix-id'),
    event_created_at: event.created_at ?? null,
  }

  for (const email of recipients) {
    if (outcome.reason) {
      const { error } = await supabase.from('suppressed_emails')
        .upsert({ email, reason: outcome.reason, metadata }, { onConflict: 'email' })
      if (error) return jsonResponse({ error: 'Failed to write suppression' }, 500)
    }

    const { error } = await supabase.from('email_send_log').insert({
      message_id: messageId,
      template_name: 'system',
      recipient_email: email,
      status: outcome.status,
      error_message: outcome.message,
      metadata,
    })
    // A retried signed event can arrive after a previous successful insert.
    if (error && error.code !== '23505') return jsonResponse({ error: 'Failed to record event' }, 500)
  }

  return jsonResponse({ success: true })
})
