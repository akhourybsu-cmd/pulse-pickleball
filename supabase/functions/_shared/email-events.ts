// Only delivery failures that identify an undeliverable address or complaint
// should affect suppression. A delay is a status update, never a block.
const outcomes = {
  'email.delivered': { status: 'delivered', reason: null, message: null },
  'email.delivery_delayed': { status: 'delayed', reason: null, message: 'Delivery delayed by recipient server' },
  'email.failed': { status: 'failed', reason: null, message: 'Provider reported a delivery failure' },
  'email.bounced': { status: 'bounced', reason: 'bounce', message: 'Email bounced' },
  'email.complained': { status: 'complained', reason: 'complaint', message: 'Recipient reported spam' },
  'email.suppressed': { status: 'suppressed', reason: 'suppression', message: 'Message suppressed by Resend' },
  'suppression.added': { status: 'suppressed', reason: 'suppression', message: 'Address suppressed by Resend' },
} as const;

export function deliveryOutcome(type: string) {
  return Object.hasOwn(outcomes, type) ? outcomes[type as keyof typeof outcomes] : null;
}
