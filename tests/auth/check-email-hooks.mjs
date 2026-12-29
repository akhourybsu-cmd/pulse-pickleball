// Run with Deno and --allow-env only. Serve and fetch are replaced before
// importing the handlers. No listening socket or outgoing delivery is needed.
import { Webhook } from 'npm:standardwebhooks@1.1.1';
import assert from 'node:assert/strict';
const url = 'https://rqfqwavhtfwwtmfjnxkx.supabase.co';
const secret = btoa('fixture-verification-key');
const env = {
  SUPABASE_URL: url,
  SUPABASE_SERVICE_ROLE_KEY: 'test-admin',
  RESEND_API_KEY: 'test-mail',
  SEND_EMAIL_HOOK_SECRET: 'v1,whsec_' + secret,
  RESEND_WEBHOOK_SECRET: 'whsec_' + secret,
};
for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
let hook;
Object.defineProperty(Deno, 'serve', {
  value: (fn) => {
    hook = fn;
  },
});
const logs = [],
  emails = [],
  blocks = [];
globalThis.fetch = async (input, init) => {
  const req = new Request(input, init);
  const body = await req.json();
  if (req.url.startsWith('https://api.resend.com/emails')) {
    emails.push({ ...body, key: req.headers.get('Idempotency-Key') });
    return Response.json({ id: 'fixture-' + emails.length });
  }
  if (req.url.startsWith(url + '/rest/v1/email_send_log')) logs.push(body);
  else if (req.url.startsWith(url + '/rest/v1/suppressed_emails')) blocks.push(body);
  else throw new Error('Unexpected request');
  return new Response(null, { status: 201 });
};
await import('../../supabase/functions/auth-email-hook/index.ts');
const signer = new Webhook(secret);
let count = 0;
function request(payload, prefix = 'webhook') {
  const body = JSON.stringify(payload),
    id = 'event-' + ++count,
    at = new Date();
  return new Request('https://fixture.test/', {
    method: 'POST',
    body,
    headers: {
      [prefix + '-id']: id,
      [prefix + '-timestamp']: String(Math.floor(+at / 1000)),
      [prefix + '-signature']: signer.sign(id, at, body),
    },
  });
}
for (const type of ['signup', 'recovery', 'email_change', 'invite', 'magiclink', 'reauthentication']) {
  const payload = {
    user: { email: 'test@example.test', new_email: 'second@example.test' },
    email_data: {
      token: '123456',
      token_hash: 'fixture-hash',
      token_new: '789000',
      token_hash_new: 'fixture-second',
      redirect_to: 'https://pulsepb.com/' + (type === 'recovery' ? 'reset-password' : 'auth') + '?confirm=1',
      email_action_type: type,
    },
  };
  const delivery = request(payload);
  const resp = await hook(delivery);
  assert.equal(resp.status, 200);
  assert.equal(emails.length, logs.length);
  assert.equal(logs.at(-1).status, 'sent');
  assert.equal(logs.at(-1).message_id, 'fixture-' + emails.length);
  assert.equal(logs.at(-1).template_name, type);
  const email = emails.at(-1);
  assert.ok(email.key.startsWith('auth/event-'));
  assert.ok(email.text && email.html && email.from);
  if (type === 'signup' || type === 'recovery') {
    assert.ok(
      email.html.includes('https://pulsepb.com/auth/confirm#type=' + type + '&amp;token_hash=fixture-hash')
    );
    assert.ok(
      email.text.includes('https://pulsepb.com/auth/confirm#type=' + type + '&token_hash=fixture-hash')
    );
  }
  if (type === 'email_change') assert.notEqual(email.key, emails.at(-2).key);
  console.log(type, 'signed, rendered, logged');
}
await import('../../supabase/functions/handle-email-suppression/index.ts');
for (const type of ['delivered', 'delivery_delayed', 'failed', 'bounced', 'complained', 'suppressed']) {
  const resp = await hook(
    request({ type: 'email.' + type, data: { email_id: 'fixture-1', to: ['test@example.test'] } }, 'svix')
  );
  assert.equal(resp.status, 200);
  assert.equal(logs.at(-1).status, type === 'delivery_delayed' ? 'delayed' : type);
  console.log(type, 'signed, logged');
}
assert.equal(blocks.length, 3);
console.log('All provider interactions intercepted');
