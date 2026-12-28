import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VenuePaymentsPanel } from '@/components/venue/VenuePaymentsPanel';
import { emptyPaymentDraft, paymentDraftFrom, paymentDraftReducer } from '@/lib/venues/paymentDraft';

const state = vi.hoisted(() => ({
  data: {} as import("@/lib/venues/paymentReadiness").VenuePaymentSetup,
  requests: { data: { requests: [] as Record<string, unknown>[] }, isPending: false, isError: false, isFetching: false },
  draft: null as typeof emptyPaymentDraft | null,
  buttons: [] as { label: string; disabled?: boolean; click?: () => unknown }[],
  keys: [] as unknown[][],
  api: vi.fn(), success: vi.fn(), error: vi.fn(), refetch: vi.fn(),
}));
vi.mock('@/hooks/useAuthState', () => ({ useAuthState: () => ({ user: { id: 'viewer' } }) }));
vi.mock('@/components/venue/VenueStripeReturn', () => ({ VenueStripeReturn: () => null }));
vi.mock('@/components/venue/VenueAddonCheckout', () => ({ VenueAddonCheckout: () => <div>Test subscription checkout</div> }));
vi.mock('react-router-dom', () => ({ Link: ({ to, children }: React.ComponentProps<"a"> & { to: string }) => <a href={to}>{children}</a> }));
vi.mock('@tanstack/react-query', () => ({
  useQuery: (query: { queryKey: unknown[] }) => {
    state.keys.push(query.queryKey);
    return query.queryKey[0] === 'venue-payments' ? { data: state.data, isPending: false, isError: false, refetch: state.refetch } : { ...state.requests, refetch: state.refetch };
  },
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock('react', async importOriginal => {
  const actual = await importOriginal<typeof import('react')>();
  const { paymentDraftReducer } = await import('@/lib/venues/paymentDraft');
  return { ...actual, useReducer: (...args: Parameters<typeof actual.useReducer>) => args[0] === paymentDraftReducer ? [state.draft, vi.fn()] : actual.useReducer(...args) };
});
vi.mock('@/components/ui/button', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/ui/button')>();
  const { Children, createElement } = await import('react');
  return { ...actual, Button: (props: React.PropsWithChildren<{ disabled?: boolean; onClick?: () => unknown }>) => {
    state.buttons.push({ label: Children.toArray(props.children).filter(child => typeof child === 'string').join('').trim(), disabled: props.disabled, click: props.onClick });
    return createElement(actual.Button, props);
  } };
});
vi.mock('sonner', () => ({ toast: { success: state.success, error: state.error, warning: vi.fn() } }));
vi.mock('@/lib/payments', () => ({ paymentApi: state.api, openStripe: vi.fn(), formatMoney: (cents: number) => `$${(cents / 100).toFixed(2)}` }));

const render = () => renderToStaticMarkup(<VenuePaymentsPanel venueId="venue" />);
beforeEach(() => {
  vi.clearAllMocks(); state.buttons = []; state.keys = [];
  state.data = { mode: 'live', venue: { name: 'Pickleball Palace', verification_approved_at: '2026-09-09' }, courts: [{ id: 'c1', name: 'Championship court with a long name', hourly_rate: 25, is_active: false }], account: { account_id: 'acct_venue', charges_enabled: true, payouts_enabled: true }, settings: { cancellation_policy: 'Cancel at least 24 hours before your reservation for a full refund.', support_email: 'support@palace.example', timezone: 'America/New_York', tax_inclusive_acknowledged: true, accepting_payments: false } };
  state.requests = { data: { requests: [] }, isPending: false, isError: false, isFetching: false };
  state.data.ready = true; state.data.booking_enabled = true; state.data.account.card_payments_active = true;
  state.draft = paymentDraftReducer(emptyPaymentDraft, { type: 'receive', scope: 'venue:viewer', value: paymentDraftFrom(state.data) });
  state.refetch.mockResolvedValue({ isError: false });
});
const request = (status = 'requested') => ({ id: 'r1', order_id: 'order', note: 'I cannot attend.', status, payment_orders: { description: 'Court rental', amount_cents: 5000, refunded_cents: 1000 } });

describe('venue payment presentation', () => {
  it('separates items to complete from items Stripe is already reviewing', () => {
    state.data.account.requirements_due = ['business_profile.url', 'external_account'];
    state.data.account.requirements_pending = ['individual.verification.document'];
    const html = render();
    for (const copy of ['Stripe needs more information', 'To complete in Stripe', 'Business website', 'Payout bank account', 'Under review by Stripe', 'Identity or business documents']) expect(html).toContain(copy);
    expect(html).not.toContain('business_profile.url');
    state.data.account.requirements_due = [];
    expect(render()).toContain('Stripe is reviewing your information');
  });
  it('opens Stripe setup for approved private testing without claiming business verification', () => {
    state.data.mode = 'test'; state.data.venue.verification_approved_at = null; state.data.venue.payment_test_sandbox = true;
    const html = render();
    expect(html).toContain('Private Stripe sandbox'); expect(html).toContain('Test PULSE feature subscriptions');
    expect(html).toContain('Live collections are permanently disabled');
    expect(html).not.toContain('Complete venue ownership verification before connecting');
    expect(state.buttons.find(button => button.label === 'Review Stripe setup')?.disabled).toBe(false);
    state.data.mode = 'live'; state.buttons = [];
    expect(render()).not.toContain('Private Stripe sandbox');
    expect(state.buttons.find(button => button.label === 'Review Stripe setup')?.disabled).toBe(true);
  });
  it('scopes private settings and request caches to the viewer', () => {
    const html = render();
    expect(state.keys).toEqual([['venue-payments', 'venue', 'viewer'], ['venue-payment-requests', 'venue', 'viewer']]);
    expect(html).toContain('Inactive · not bookable');
    expect(state.buttons.find(button => button.label === 'Save prices & policy')?.disabled).toBe(true);
  });
  it('distinguishes request loading, disabled payments, errors and empty results', () => {
    state.requests.isPending = true;
    expect(render()).toContain('Loading payment requests'); expect(render()).not.toContain('No open payment requests');
    state.data.mode = 'off'; expect(render()).toContain('when payments are available');
    state.data.mode = 'live'; state.requests.isPending = false; state.requests.isError = true;
    expect(render()).toContain('Couldn’t load requests');
    state.requests.isError = false; expect(render()).toContain('No open payment requests');
  });
  it('shows remaining refundable money and protects requests missing order details', () => {
    state.requests.data.requests = [request(), { id: 'missing', payment_orders: null }];
    const html = render(); expect(html).toContain('Paid $50.00'); expect(html).toContain('Refunded $10.00'); expect(html).toContain('Payment details are unavailable');
    expect(html).toContain('at least 5 characters');
  });
  it('offers a status check, never a new refund, while a refund is processing', () => {
    state.requests.data.requests = [request('refund_pending')];
    const html = render();
    expect(html).toContain('Check refund status');
    expect(html).not.toContain('Retry pending refund');
    expect(html).not.toContain('Cancel without refund'); expect(html).not.toContain('Decline request');
  });
  it('makes failed refunds actionable with the player name, correct payment link and honest reservation state', () => {
    state.requests.data.requests = [{ ...request('refund_failed'), player_name: 'Alex Test', payment_orders: { ...request().payment_orders, account_id: 'acct_venue', payment_intent_id: 'pi_failed', canceled_at: '2026-09-10', livemode: true } }];
    const html = render();
    expect(html).toContain('Alex Test'); expect(html).toContain('1 payment item needs attention');
    expect(html).toContain('Reservation already canceled'); expect(html).toContain('payments/pi_failed');
    expect(html).toContain('Check refund status'); expect(html).not.toContain('Cancel &amp; refund');
    expect(html).not.toContain('Your response to the player');
  });
  it('refreshes the action queue directly without submitting a decision', () => {
    render(); state.buttons.find(b => b.label === 'Refresh requests')!.click!();
    expect(state.refetch).toHaveBeenCalledTimes(1); expect(state.api).not.toHaveBeenCalled();
  });
  it('does not offer another refund when the full payment was already returned', () => {
    state.requests.data.requests = [{ ...request(), payment_orders: { ...request().payment_orders, refunded_cents: 5000 } }];
    const html = render(); expect(html).toContain('Cancel reservation'); expect(html).not.toContain('Cancel &amp; refund');
  });
  it('keeps the draft visible and blocks leaving for Stripe or overwriting a detected conflict', () => {
    state.draft = paymentDraftReducer(state.draft, { type: 'edit', patch: { policy: 'This is my unsaved cancellation policy.' } });
    state.draft = paymentDraftReducer(state.draft, { type: 'receive', scope: 'venue:viewer', value: { ...paymentDraftFrom(state.data), accepting: true } });
    const html = render();
    expect(html).toContain('This is my unsaved cancellation policy.'); expect(html).toContain('Saved settings changed elsewhere');
    expect(state.buttons.find(button => button.label === 'Review Stripe setup')?.disabled).toBe(true);
    expect(state.buttons.find(button => button.label === 'Save prices & policy')?.disabled).toBe(true);
  });
});

describe('payment action confirmation', () => {
  const prepareSave = () => {
    state.draft = paymentDraftReducer(state.draft, { type: 'edit', patch: { prices: { c1: '30.00' } } });
    render(); return state.buttons.find(button => button.label === 'Save prices & policy')!.click!;
  };
  it('does not call the API for invalid settings', () => {
    state.draft = paymentDraftReducer(state.draft, { type: 'edit', patch: { email: 'invalid' } });
    prepareSave()();
    expect(state.api).not.toHaveBeenCalled(); expect(state.error).toHaveBeenCalled();
  });
  it('does not claim an unconfirmed update succeeded', async () => {
    state.api.mockResolvedValue({ saved: false }); prepareSave()();
    await vi.waitFor(() => expect(state.error).toHaveBeenCalled());
    expect(state.success).not.toHaveBeenCalled(); expect(state.refetch).not.toHaveBeenCalled();
  });
  it('guards double clicks and refreshes only after a confirmed update', async () => {
    let finish!: (result: unknown) => void;
    state.api.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const click = prepareSave(); click(); click();
    expect(state.api).toHaveBeenCalledTimes(1);
    expect(state.api).toHaveBeenCalledWith('save_venue', expect.objectContaining({ venue_id: 'venue', rates: [{ id: 'c1', price: '30.00' }], accepting_payments: false }));
    finish({ saved: true });
    await vi.waitFor(() => expect(state.success).toHaveBeenCalledWith('Prices and policy saved'));
    expect(state.refetch).toHaveBeenCalled();
  });
});
