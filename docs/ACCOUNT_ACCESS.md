# PULSE account access

## Hosted configuration

Use the production Supabase project `rqfqwavhtfwwtmfjnxkx` for the live web app. The Google web client must allow `https://rqfqwavhtfwwtmfjnxkx.supabase.co/auth/v1/callback` and its Google consent screen must be published. Supabase returns the player to `https://pulsepb.com/auth`. The browser that starts Google sign-in needs site storage until it finishes. Manual linking from Profile is a separate provider setting.

Email confirmation stays enabled. The signed Supabase Send Email hook points to `https://rqfqwavhtfwwtmfjnxkx.supabase.co/functions/v1/auth-email-hook`. Its signing secret and the Resend sending credential belong in Edge Function secrets. Keep link tracking disabled for authentication email. Redirects must allow the PULSE web origin, including the query parameters on `/auth` and `/reset-password`.

New web clients mark signup, resend and recovery requests with `confirm=1`. For those production requests the hook sends a PULSE link with the credential in the fragment. PULSE strips it before routing. Supabase verifies the one-time credential only when the player continues. Older clients, staging and other actions keep the Supabase verification URL. Preserve the confirmation screen when rolling back so outstanding links still open.

## Delivery checks

In Resend, subscribe the signed webhook at `https://rqfqwavhtfwwtmfjnxkx.supabase.co/functions/v1/handle-email-suppression` to `email.delivered`, `email.delivery_delayed`, `email.failed`, `email.bounced`, `email.complained` and `email.suppressed`. The endpoint uses its own `RESEND_WEBHOOK_SECRET`. Keep existing subscriptions. Check the provider dashboard for disabled webhooks or failed deliveries if the event totals stay empty.

[System Health](https://pulsepb.com/admin/system-health) shows verified administrators the UTC day’s email activity. Account totals group by the time of the original send and link events to the Resend message ID. A message accepted by Resend may later fail. Delivered means the receiving mail server accepted it. Only the recipient can confirm placement in the inbox. A missing event may indicate an unsubscribed event type. Review aggregate data first and keep addresses, passwords, codes, and action URLs out of tickets.

Check the outbound sender domain in Resend. Separately confirm inbound MX routing and the actual support mailbox at the mail host before relying on replies to `support@pulsepb.com`. A sending subdomain’s feedback MX handles bounces.

## Release checks

The backend deployment checks hosted settings read-only and prints fixed labels. The Firebase preflight verifies public provider availability. Neither check creates an account or sends email.

Use the following commands after installing project dependencies. The browser tests use an installed Playwright-compatible browser. Set `CHROMIUM_PATH` for a system Chromium or `ENGINE=webkit` for WebKit.

```sh
npm run backend:health
npm run build
node tests/auth/browser/check-account.mjs
node tests/launch/check-browser.mjs
node tests/launch/check-admin.mjs
deno run --config supabase/functions/auth-email-hook/deno.json --no-lock --node-modules-dir=none --allow-env tests/auth/check-email-hooks.mjs
```

The account browser test uses intercepted provider responses. The Deno test injects fixture settings in its own process and intercepts signed hook deliveries with networking disabled. For a live acceptance check, have the account holder complete Google consent from an invitation, request one reset for a controlled account, confirm inbox placement, set the new password privately and sign back in. Check System Health for the corresponding events. Never ask for a forwarded link or code.
