// Shared Resend transport for all PULSE email (auth + transactional).
// Reads RESEND_API_KEY from the function
// environment. Throws an Error with a numeric `.status` on failure so the
// queue processor's rate-limit (429) / forbidden (403) / DLQ handling works.

export interface ResendSendArgs {
  to: string | string[];
  from: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  idempotencyKey?: string;
  /** If provided, adds one-click List-Unsubscribe headers. */
  unsubscribeUrl?: string;
}

export async function sendViaResend(args: ResendSendArgs): Promise<{ id: string }> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) {
    const e = new Error("RESEND_API_KEY not configured") as Error & { status: number };
    e.status = 500;
    throw e;
  }

  const headers: Record<string, string> = {};
  if (args.unsubscribeUrl) {
    headers["List-Unsubscribe"] = `<${args.unsubscribeUrl}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: {
      ...(args.idempotencyKey ? { "Idempotency-Key": args.idempotencyKey } : {}),
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: args.from,
      to: args.to,
      subject: args.subject,
      html: args.html,
      text: args.text,
      reply_to: args.replyTo,
      headers: Object.keys(headers).length ? headers : undefined,
    }),
  });

  if (!res.ok) {
    // Provider responses may include addresses or submitted fields.
    const retry = Number(res.headers.get("Retry-After"));
    throw Object.assign(new Error(`Resend send failed (${res.status})`), {
      status: res.status,
      retryAfterSeconds: Number.isFinite(retry) && retry > 0 ? Math.ceil(retry) : undefined,
    });
  }
  const result = await res.json();
  if (typeof result?.id !== "string" || !result.id.trim()) throw new Error("Missing Resend message ID");
  return { id: result.id };
}

interface AuthEmailLog {
  message_id: string;
  template_name: string;
  recipient_email: string;
  status: 'sent' | 'failed';
  error_message?: string;
}

// Once the provider accepts an email, a logging failure must not trigger
// a second send or invalidate a working code.
export async function deliverAuthEmail(
  email: ResendSendArgs & { to: string },
  template: string,
  log: (row: AuthEmailLog) => PromiseLike<{ error: { code?: string } | null }>,
) {
  const record = async (row: AuthEmailLog) => {
    try {
      const { error } = await log(row);
      if (!error || error.code === '23505') return;
    } catch { /* Report only the operation, never the recipient or link. */ }
    console.warn('Could not record auth email result', { template, status: row.status });
  };
  const common = { template_name: template, recipient_email: email.to };
  try {
    const { id } = await sendViaResend(email);
    await record({ ...common, message_id: id, status: 'sent' });
  } catch (failure) {
    await record({ ...common, message_id: crypto.randomUUID(), status: 'failed', error_message: 'Email provider did not confirm acceptance' });
    throw failure;
  }
}
