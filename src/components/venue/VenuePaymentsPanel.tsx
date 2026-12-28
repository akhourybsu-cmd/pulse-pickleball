import { useEffect, useReducer, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, ExternalLink, Loader2, ShieldCheck, CheckCircle2, Circle, RefreshCw } from "lucide-react";
import { Link } from 'react-router-dom';
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { formatMoney, openStripe, paymentApi } from "@/lib/payments";
import { useAuthState } from "@/hooks/useAuthState";
import { emptyPaymentDraft, paymentDraftConflict, paymentDraftDirty, paymentDraftFrom, paymentDraftReducer, validatePaymentDraft, type VenuePaymentDraft } from "@/lib/venues/paymentDraft";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { venuePaymentReadiness, type VenuePaymentSetup } from '@/lib/venues/paymentReadiness';
import { VenueStripeReturn } from './VenueStripeReturn';
import { VenueAddonCheckout } from './VenueAddonCheckout';
import { stripeRequirementLabels, stripeSetupGuidance } from '@/lib/venues/stripeSetupGuidance';

interface CancellationRequest {
  id: string;
  order_id: string;
  status: string;
  player_name?: string;
  note?: string;
  resolution_note?: string;
  refund_review_only?: boolean;
  payment_orders: Pick<import("@/lib/payments").PaymentOrder,
    "description" | "amount_cents" | "refunded_cents" | "livemode" | "start_time" | "canceled_at" | "payment_intent_id"> & { account_id: string | null } | null;
}

const decisions = [
  ["refund_pending", "Cancel & refund", "The remaining payment will be returned to the original payment method. An active booking stays reserved until the refund succeeds. Stripe fees may not be returned."],
  ["cancel_without_refund", "Cancel without refund", "The booking or event place will be released. No money will be refunded."],
  ["declined", "Decline request", "The booking and payment will remain unchanged."],
] as const;
type ResolutionConfirmation = { orderId: string; decision: string; label: string; impact: string; note: string; description: string; remaining: number };

export function VenuePaymentsPanel({ venueId }: { venueId: string }) {
  const { user } = useAuthState();
  const client = useQueryClient();
  const scope = `${venueId}:${user?.id ?? ''}`;
  const query = useQuery({
    queryKey: ["venue-payments", venueId, user?.id],
    queryFn: () => paymentApi<VenuePaymentSetup>("venue", { venue_id: venueId }),
    enabled: !!user,
    staleTime: 30_000,
  });
  const requests = useQuery({
    queryKey: ["venue-payment-requests", venueId, user?.id],
    queryFn: () => paymentApi<{ requests: CancellationRequest[] }>("cancellations", { venue_id: venueId }),
    enabled: !!user && !!query.data && query.data.mode !== "off",
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
  const [draftState, dispatch] = useReducer(paymentDraftReducer, emptyPaymentDraft);
  const dirty = paymentDraftDirty(draftState);
  const conflict = paymentDraftConflict(draftState);
  const [showErrors, setShowErrors] = useState(false);
  const errors = showErrors && draftState.draft ? validatePaymentDraft(draftState.draft) : {};
  const edit = (patch: Partial<VenuePaymentDraft>) => dispatch({ type: 'edit', patch });
  const [busy, setBusy] = useState<string | null>(null);
  const lock = useRef(false);
  const [resolution, setResolution] = useState<Record<string, string>>({});
  const [confirmation, setConfirmation] = useState<ResolutionConfirmation | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [newAccountOpen, setNewAccountOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  useEffect(() => {
    if (!query.data) return;
    dispatch({ type: 'receive', scope, value: paymentDraftFrom(query.data) });
  }, [query.data, scope]);
  useEffect(() => {
    setResolution({}); setConfirmation(null); setShowErrors(false); setResetOpen(false); setActionError(null);
  }, [scope]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const action = async (name: string, values: Record<string, unknown> = {}) => {
    if (lock.current) return;
    lock.current = true;
    setActionError(null);
    setBusy(name);
    try {
      const result = await paymentApi<{ url?: string; refreshed?: boolean; saved?: boolean; checked?: boolean; resolved?: boolean }>(name, {
        venue_id: venueId,
        ...values,
      });
      if (!result || (['onboard', 'connect_existing'].includes(name) && !result.url) || (name === 'refresh_account' && result.refreshed !== true) || (name === 'save_venue' && result.saved !== true) || (name === 'resolve_cancellation' && result.resolved !== true) || (name === 'check_refund' && result.checked !== true)) throw new Error('The change was not confirmed. Refresh and check before trying again.');
      if (result.url) openStripe(result.url);
      else {
        if (name === 'save_venue') dispatch({ type: 'saved', scope });
        if (name === 'resolve_cancellation') setConfirmation(null);
        toast.success(name === 'save_venue' ? 'Prices and policy saved' : name === 'resolve_cancellation' ? 'Decision recorded — refreshing payment status' : name === 'check_refund' ? 'Latest refund status checked — no new refund issued' : 'Stripe connection checked');
        const refreshed = await query.refetch();
        const refreshedRequests = query.data?.mode !== 'off' ? await requests.refetch() : null;
        if (refreshed.isError || refreshedRequests?.isError) toast.warning('Your action succeeded, but the latest status could not load. Please refresh.');
        void client.invalidateQueries({ queryKey: ['venue-day', venueId] });
        void client.invalidateQueries({ queryKey: ['group-detail'] });
        void client.invalidateQueries({ queryKey: ['venue-courts-settings', venueId] });
        void client.invalidateQueries({ queryKey: ['court-payment-details'] });
        void client.invalidateQueries({ queryKey: ['court-quote'] });
        void client.invalidateQueries({ queryKey: ['payment-history', venueId] });
      }
    } catch (error) {
      const message = (error as Error).message;
      setActionError(message);
      toast.error(message);
      // A refund request can be recorded before Stripe reports a failure.
      // Re-read its status so the owner cannot mistake it for an untouched request.
      if (name === 'resolve_cancellation') await requests.refetch();
    } finally {
      lock.current = false;
      setBusy(null);
    }
  };
  if (query.isPending)
    return (
      <div className="p-5" role="status">
        Loading venue payment settings…
      </div>
    );
  if (query.isError)
    return (
      <div className="rounded-2xl border p-5" role="alert">
        <p>{query.error.message}</p>
        <Button
          variant="outline"
          className="mt-3"
          onClick={() => query.refetch()}
        >
          Retry
        </Button>
      </div>
    );
  if (!query.data || !draftState.draft || draftState.scope !== scope) return <p role="status" className="p-5">Preparing your payment settings…</p>;
  const data = query.data;
  const { prices, policy, email, timezone, taxes, accepting } = draftState.draft;
  const currentRequest = requests.data?.requests?.find((request) => request.order_id === confirmation?.orderId);
  const requestPriority: Record<string,number> = { refund_failed: 0, requested: 1, refund_pending: 2 };
  const openRequests = [...(requests.data?.requests || [])].sort((a,b) => (requestPriority[a.status] ?? 3) - (requestPriority[b.status] ?? 3));
  const confirmationCurrent = !!currentRequest?.payment_orders && currentRequest.status === 'requested' && Math.max(0, currentRequest.payment_orders.amount_cents - (currentRequest.payment_orders.refunded_cents ?? 0)) === confirmation?.remaining;
  const readiness = venuePaymentReadiness(data);
  const connected = readiness.connected;
  const stripeGuidance = stripeSetupGuidance(data, connected);
  const requirementsDue = stripeRequirementLabels(data.account?.requirements_due);
  const requirementsPending = stripeRequirementLabels(data.account?.requirements_pending);
  const testSandbox = data.mode === 'test' && data.venue.payment_test_sandbox === true;
  const setupBlocked = !!busy || dirty || data.mode === 'off' || data.ready !== true || data.transferred || (!data.venue.verification_approved_at && !testSandbox);
  return (
    <div className="space-y-6 font-sans">
      <VenueStripeReturn venueId={venueId} enabled={data.mode !== 'off' && data.ready !== false} onChecked={() => query.refetch()} />
      {actionError && <p role="alert" className="rounded-xl border border-destructive/25 bg-destructive/5 p-4 text-sm leading-6">{actionError}</p>}
      {!!requests.data?.requests?.length && <a href="#payment-requests" className="flex min-h-14 flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm leading-6 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <span><strong>{requests.data.requests.length} payment {requests.data.requests.length === 1 ? 'item needs' : 'items need'} attention</strong><span className="block">Review player requests and refunds in one place.</span></span><span className="font-semibold">Review requests →</span>
      </a>}
      {testSandbox && <section aria-label="Private payment sandbox" className="rounded-2xl border border-primary/30 bg-primary/5 p-5 text-sm leading-6">
        <h2 className="font-semibold">Private Stripe sandbox · Only you</h2>
        <p className="mt-2">Test this venue’s separate Stripe account, rental checkout, refunds and PULSE subscriptions. Use Stripe test cards only. No real money, payouts or reservations are created, and your included sample features stay free.</p>
        <p className="mt-2 text-muted-foreground">Save a test price on one court below, then open Booking to try checkout. Keep other courts at $0 for free sample reservations. The live-payment switch stays off.</p>
      </section>}
      <section id="payment-requests" className="scroll-mt-24 rounded-2xl border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" />
          <h2 className="font-sans text-lg font-semibold">
            Requests to resolve
          </h2>
          <Button className="ml-auto min-h-11" variant="outline" disabled={requests.isFetching || !!busy || data.mode === 'off'} onClick={() => requests.refetch()}><RefreshCw className="mr-2 h-4 w-4" />Refresh requests</Button>
        </div>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Review each player's request, then choose whether to keep or cancel their reservation. Refunds are tracked separately; a failed refund always needs follow-up. This list updates automatically while the page is open.
        </p>
        {data.mode === 'off' ? <p className="mt-4 text-sm text-muted-foreground">Payment requests will appear here when payments are available.</p> : requests.isPending ? <p role="status" className="mt-4 text-sm text-muted-foreground">Loading payment requests…</p> : requests.isError ? (
          <p role="alert" className="mt-4 text-sm">
            Couldn’t load requests.{" "}
            <Button variant="link" onClick={() => requests.refetch()}>
              Retry
            </Button>
          </p>
        ) : !requests.data?.requests?.length ? (
          <p className="mt-4 text-sm text-muted-foreground">
            No open payment requests.
          </p>
        ) : (
          <div className="mt-5 grid items-start gap-4 lg:grid-cols-2">
            {openRequests.map((request) => !request.payment_orders ? <p key={request.id} role="alert" className="rounded-xl border p-4 text-sm">Payment details are unavailable for this request. Refresh before taking action.</p> : (
              <div key={request.id} className={`min-w-0 rounded-xl border p-4 ${request.status === 'refund_failed' ? 'border-amber-500/40 bg-amber-500/5' : ''}`}>
                <p className="break-words text-sm font-semibold">{request.player_name || 'Player'}{request.payment_orders.livemode === false ? ' · Test purchase' : ''}</p>
                <p className="break-words font-semibold">
                  {request.payment_orders.description}
                </p>
                <p className="mt-1 text-sm">
                  Paid {formatMoney(request.payment_orders.amount_cents)} · Refunded {formatMoney(request.payment_orders.refunded_cents ?? 0)}
                </p>
                <p className="mt-1 text-sm font-medium">
                  {request.status === 'refund_failed' ? 'Refund needs attention' : request.status === 'refund_pending' ? 'Refund processing' : 'Cancellation requested'}
                </p>
                {request.payment_orders.start_time && <p className="mt-2 text-sm text-muted-foreground">{new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: data.settings?.timezone || 'UTC' }).format(new Date(request.payment_orders.start_time))} · Venue time</p>}
                {request.status !== 'requested' && <div className="mt-3 space-y-2 text-sm leading-6">
                  <p>{request.status === 'refund_failed' ? 'The refund did not complete. Open this payment in Stripe to review the reason, then contact the player to arrange the next step. Do not issue another refund until you have reviewed the original attempt.' : 'Stripe is processing the refund or waiting for required information. Checking its status will not issue another refund.'}</p>
                  <p className="font-medium">{request.payment_orders.livemode === false ? 'Test only — no real court reservation exists.' : request.payment_orders.canceled_at ? 'Reservation already canceled. The court has not been rebooked.' : 'Reservation still active. The court has not been released.'}</p>
                </div>}
                {!request.refund_review_only && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6">
                  {request.note}
                </p>}
                {request.resolution_note && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">Your last response: {request.resolution_note}</p>}
                {request.status === 'requested' && <><Label htmlFor={`resolve-${request.id}`} className="mt-4 block">
                  Your response to the player
                </Label>
                <Textarea
                  id={`resolve-${request.id}`}
                  className="mt-2"
                  value={resolution[request.id] || ""}
                  onChange={(e) =>
                    setResolution({
                      ...resolution,
                      [request.id]: e.target.value,
                    })
                  }
                  maxLength={1000}
                  disabled={!!busy}
                  aria-describedby={`resolve-hint-${request.id}`}
                />
                <p id={`resolve-hint-${request.id}`} className="mt-2 text-xs leading-5 text-muted-foreground">Write at least 5 characters explaining your decision. The player will see this response.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {decisions.filter(([decision]) => decision !== 'refund_pending' || request.payment_orders.amount_cents > (request.payment_orders.refunded_cents ?? 0)).map(([decision, originalLabel, originalImpact]) => {
                    const fullyRefunded = request.payment_orders.refunded_cents >= request.payment_orders.amount_cents;
                    const label = fullyRefunded && decision === 'cancel_without_refund' ? 'Cancel reservation' : originalLabel;
                    const impact = fullyRefunded && decision === 'cancel_without_refund' ? 'The payment has already been fully refunded. This releases the court without issuing another refund.' : originalImpact;
                    return (
                    <Button
                      key={decision}
                      variant={
                        decision === "refund_pending" ? "default" : "outline"
                      }
                      disabled={
                        !!busy ||
                        requests.isFetching ||
                        (resolution[request.id] || "").trim().length < 5
                      }
                      className="h-auto min-h-11 whitespace-normal text-left"
                      onClick={() => setConfirmation({ orderId: request.order_id, decision, label, impact, note: resolution[request.id].trim(), description: request.payment_orders.description, remaining: Math.max(0, request.payment_orders.amount_cents - (request.payment_orders.refunded_cents ?? 0)) })}
                    >
                      {label}
                    </Button>
                  ); })}
                </div></>}
                {request.status !== 'requested' && <div className="mt-4 flex flex-wrap gap-2">
                  <Button className="h-auto min-h-11 whitespace-normal" variant="outline" disabled={!!busy || requests.isFetching || data.transferred} onClick={() => action('check_refund', { order_id: request.order_id })}>Check refund status</Button>
                  {data.account?.account_id && request.payment_orders.account_id === data.account.account_id && !data.transferred && <Button asChild variant="outline" className="h-auto min-h-11 whitespace-normal"><a href={`https://dashboard.stripe.com/${encodeURIComponent(data.account.account_id)}/${data.mode === 'test' ? 'test/' : ''}payments/${encodeURIComponent(request.payment_orders.payment_intent_id || '')}`} target="_blank" rel="noopener noreferrer">Review this payment in Stripe<ExternalLink className="ml-2 h-4 w-4" /></a></Button>}
                </div>}
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="rounded-2xl border bg-card p-5 sm:p-6">
        <Building2 className="h-5 w-5 text-primary" />
        <h2 className="mt-3 break-words font-sans text-xl font-semibold">
          {data.venue.name} · Payments
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Rental payments go directly to your venue’s Stripe account. Your venue
          controls its bank account, payouts, refunds and disputes. Stripe
          processing fees apply; PULSE adds no rental commission.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/40 p-4">
          <div>
            <p className="text-sm font-semibold">
              {data.mode === "off"
                ? "Payment setup pending"
                : stripeGuidance.title}
            </p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {data.mode === "test"
                ? "Test environment — no real collections or payouts."
                : "Only the current venue owner can change financial settings."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="h-auto min-h-11 whitespace-normal"
              disabled={setupBlocked || !!data.account?.disconnected_at}
              onClick={() => data.account ? void action('onboard') : setNewAccountOpen(true)}
            >
              {busy === "onboard" && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {connected ? "Review Stripe setup" : data.account ? 'Continue Stripe setup' : 'Create a venue Stripe account'}
            </Button>
            {(!data.account || data.account.disconnected_at) && <Button variant="outline" className="h-auto min-h-11 whitespace-normal" disabled={setupBlocked || !data.connect_existing_available} onClick={() => void action('connect_existing')}>{data.account ? 'Reconnect existing Stripe account' : 'Connect existing Stripe account'}</Button>}
            {data.account && (
              <Button
                variant="ghost"
                disabled={!!busy || data.mode === 'off' || data.transferred || !!data.account.disconnected_at}
                onClick={() => action("refresh_account")}
              >
                {busy === 'refresh_account' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Check connection
              </Button>
            )}
          </div>
        </div>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">{stripeGuidance.detail}</p>
        {stripeGuidance.showRequirements && (requirementsDue.length > 0 || requirementsPending.length > 0) && <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
          {requirementsDue.length > 0 && <div className="min-w-0 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4"><h3 className="text-sm font-semibold">To complete in Stripe</h3><ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-6">{requirementsDue.map(label => <li key={label}>{label}</li>)}</ul></div>}
          {requirementsPending.length > 0 && <div className="min-w-0 rounded-xl border bg-muted/20 p-4"><h3 className="text-sm font-semibold">Under review by Stripe</h3><ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-6">{requirementsPending.map(label => <li key={label}>{label}</li>)}</ul></div>}
        </div>}
        {dirty && <p className="mt-3 text-sm text-muted-foreground">Save or discard your changes before leaving for Stripe setup. Checking the connection will keep your draft.</p>}
        {!data.account && !data.connect_existing_available && <p className="mt-3 text-sm leading-6 text-muted-foreground">Already use Stripe for this venue? PULSE must enable existing-account linking first. Do not create a second account just to work around that step.</p>}
        {data.account && <div className="mt-4 space-y-1 text-xs leading-5 text-muted-foreground"><p className="break-all">Connected account: {data.account.account_id} · {data.mode === 'test' ? 'Sandbox' : 'Live'}</p><p>{data.account.updated_at ? `Last checked ${new Date(data.account.updated_at).toLocaleString()}. Use Check connection for the latest Stripe status.` : 'Check connection to confirm the latest Stripe status.'}</p>{stripeGuidance.showRequirements && data.account.requirements_deadline && <p>Stripe requirements deadline: {new Date(data.account.requirements_deadline).toLocaleDateString()}.</p>}</div>}
        {!data.venue.verification_approved_at && !testSandbox && <p className="mt-3 text-sm text-muted-foreground">Complete venue ownership verification before connecting Stripe or accepting payments.</p>}
        {connected && (
          <a
            href={`https://dashboard.stripe.com/${encodeURIComponent(data.account!.account_id)}/${data.mode === 'test' ? 'test/' : ''}dashboard`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-primary"
          >
            Open this venue’s Stripe dashboard <ExternalLink className="h-4 w-4" />
          </a>
        )}
      </section>
      <section aria-labelledby="venue-payment-checklist" className="rounded-2xl border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="venue-payment-checklist" className="text-lg font-semibold">{data.mode === 'test' ? 'Sandbox setup checklist' : 'Ready to accept payments?'}</h2><span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">{readiness.complete} of {readiness.steps.length} setup checks</span></div>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">This checklist uses saved settings for {data.venue.name} only. Connecting Stripe or buying a PULSE feature does not automatically enable rental charges.</p>
        <ol className="mt-4 divide-y">{readiness.steps.map(step => <li key={step.id} className="flex gap-3 py-4"><span className="mt-0.5 shrink-0">{step.complete ? <CheckCircle2 className="h-5 w-5 text-primary" /> : <Circle className="h-5 w-5 text-muted-foreground" />}</span><div className="min-w-0"><p className="text-sm font-semibold">{step.title} <span className="font-normal text-muted-foreground">· {step.complete ? 'Complete' : 'Needs setup'}</span></p><p className="mt-1 text-sm leading-6 text-muted-foreground">{step.complete && step.id === 'platform' && data.mode === 'live' ? 'Live checkout configuration is present. Each venue must still finish its own setup.' : step.detail}</p>{step.id === 'owner' && !step.complete && <Link className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4" to={`/player/venue-requests?venue=${venueId}`}>Review ownership verification</Link>}</div></li>)}</ol>
        <p className="rounded-xl bg-muted/40 p-3 text-sm leading-6">Venue rental income belongs to this venue. Your $10/month PULSE feature subscriptions are separate purchases, managed in <Link to="/player/payments" className="font-semibold underline underline-offset-4">Payments & purchases</Link>.</p>
      </section>
      <section className="rounded-2xl border bg-card p-5 sm:p-6" aria-busy={busy === 'save_venue'}>
        <h2 className="font-sans text-lg font-semibold">
          Court rates & checkout policy
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Set an all-inclusive hourly rate in USD. Bookings are prorated by
          duration. $0 means a free court; the “premium” badge does not add a
          hidden surcharge.
        </p>
        {dirty && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3" role="status">
          <p className="text-sm">{conflict ? 'Saved settings changed elsewhere. Your draft is preserved; reload saved settings before editing again.' : 'Unsaved changes — save before leaving this page.'}</p>
          <Button variant="outline" disabled={!!busy} onClick={() => setResetOpen(true)}>Discard draft</Button>
        </div>}
        <fieldset disabled={!!busy} className="min-w-0">
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {data.courts.map((court) => (
            <div key={court.id} className="min-w-0 rounded-xl border p-4">
              <Label htmlFor={`rate-${court.id}`} className="block break-words leading-5">
                {court.name}
              </Label>
              {court.is_active === false && <p className="mt-1 text-xs text-muted-foreground">Inactive · not bookable</p>}
              <div className="mt-3 flex items-center gap-2">
                <span className="text-muted-foreground">$</span>
                <Input
                  id={`rate-${court.id}`}
                  inputMode="decimal"
                  value={prices[court.id] || ""}
                  onChange={(e) =>
                    edit({ prices: { ...prices, [court.id]: e.target.value } })
                  }
                  className="h-11 min-w-0"
                  aria-invalid={!!errors[`rate-${court.id}`]}
                  aria-describedby={errors[`rate-${court.id}`] ? `rate-error-${court.id}` : undefined}
                />
                <span className="shrink-0 text-sm text-muted-foreground">
                  USD / hour
                </span>
              </div>
              {errors[`rate-${court.id}`] && <p id={`rate-error-${court.id}`} className="mt-2 text-sm text-destructive">{errors[`rate-${court.id}`]}</p>}
            </div>
          ))}
        </div>
        {!data.courts.length && (
          <p className="mt-4 text-sm text-muted-foreground">
            Add courts in facility settings before setting rental prices.
          </p>
        )}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="payment-support">Venue support email</Label>
            <Input
              id="payment-support"
              type="email"
              value={email}
              onChange={(e) => edit({ email: e.target.value })}
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? 'payment-email-error' : undefined}
              maxLength={254}
            />
            {errors.email && <p id="payment-email-error" className="text-sm text-destructive">{errors.email}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="payment-timezone">Venue time zone</Label>
            <Input
              id="payment-timezone"
              placeholder="America/New_York"
              value={timezone}
              onChange={(e) => edit({ timezone: e.target.value })}
              aria-invalid={!!errors.timezone}
              aria-describedby={errors.timezone ? 'payment-timezone-error' : undefined}
            />
            {errors.timezone && <p id="payment-timezone-error" className="text-sm text-destructive">{errors.timezone}</p>}
            <p className="text-xs text-muted-foreground">
              Use the venue’s location, not the player’s device time zone.
            </p>
          </div>
        </div>
        <div className="mt-5 space-y-2">
          <Label htmlFor="payment-policy">Cancellation & refund policy</Label>
          <Textarea
            id="payment-policy"
            value={policy}
            onChange={(e) => edit({ policy: e.target.value })}
            aria-invalid={!!errors.policy}
            aria-describedby={errors.policy ? 'payment-policy-error' : 'payment-policy-hint'}
            maxLength={2000}
            rows={5}
            placeholder="Explain deadlines, refund eligibility, weather closures and how players contact you."
          />
          {errors.policy && <p id="payment-policy-error" className="text-sm text-destructive">{errors.policy}</p>}
          <p id="payment-policy-hint" className="text-xs leading-5 text-muted-foreground">
            Players must agree before paying. Each purchase retains the policy
            they accepted, even if you change it later. Minimum 20 characters · {policy.trim().length}/2,000.
          </p>
        </div>
        <label className="mt-5 flex items-start gap-3 text-sm leading-6">
          <Checkbox
            checked={taxes}
            onCheckedChange={(v) => edit({ taxes: v === true })}
            aria-invalid={!!errors.taxes}
            aria-describedby={errors.taxes ? 'payment-taxes-error' : undefined}
            className="mt-1"
          />
          <span>
            I confirm my rates include any applicable taxes. My venue is
            responsible for determining and remitting its taxes.
          </span>
        </label>
        {errors.taxes && <p id="payment-taxes-error" className="mt-2 text-sm text-destructive">{errors.taxes}</p>}
        <div className="mt-5 flex items-start justify-between gap-4 rounded-xl border p-4">
          <div>
            <Label htmlFor="accept-payments">
              Accept paid court reservations
            </Label>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {testSandbox ? 'Live collections are permanently disabled for this private sample. Test checkout uses your saved prices without turning this switch on. Set a court to $0 to keep its sample reservations free.' : 'Requires a verified venue and a live Stripe connection. Saving a draft does not start charging players. A court with a saved price stays unavailable for free reservations while payments are off. Set its price to $0 if it should be free.'}
            </p>
          </div>
          <Switch
            id="accept-payments"
            checked={accepting}
            onCheckedChange={value => edit({ accepting: value })}
            disabled={!!busy || (!accepting && !readiness.canEnable)}
            className="shrink-0"
          />
        </div>
        <Button
          className="mt-5 h-11 rounded-xl"
          disabled={!!busy || !dirty || conflict}
          onClick={() => {
            setShowErrors(true);
            if (Object.keys(validatePaymentDraft(draftState.draft!)).length) {
              toast.error('Check the highlighted fields before saving.');
              return;
            }
            void action("save_venue", {
              cancellation_policy: policy,
              support_email: email,
              timezone,
              tax_inclusive_acknowledged: taxes,
              accepting_payments: accepting,
              rates: Object.entries(prices).map(([id, price]) => ({
                id,
                price,
              })),
            });
          }}
        >
          {busy === "save_venue" && (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          )}
          Save prices & policy
        </Button>
        </fieldset>
      </section>
      <AlertDialog open={newAccountOpen} onOpenChange={setNewAccountOpen}><AlertDialogContent className="max-h-[90dvh] overflow-y-auto font-sans"><AlertDialogHeader><AlertDialogTitle>Create a separate Stripe {data.mode === 'test' ? 'test ' : ''}account?</AlertDialogTitle><AlertDialogDescription>{data.mode === 'test' ? `This prepares a simulated Stripe account for ${data.venue.name}. Use test information only. No real bank account, funds or payouts are involved. ` : `This will prepare a new Stripe business account for ${data.venue.name}. Its funds, bank account and payout settings are separate from PULSE and your other venues. `}If this venue already uses Stripe, cancel and choose Connect existing Stripe account instead. No subscription or payment starts here.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => void action('onboard', { create_new_account: true })}>Create venue account</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
      {testSandbox && <section aria-labelledby="sample-subscriptions" className="rounded-2xl border bg-card p-5 sm:p-6">
        <h2 id="sample-subscriptions" className="text-lg font-semibold">Test PULSE feature subscriptions</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">These are simulated $10/month purchases from PULSE, separate from this venue’s rental income. They never replace your included sample access. Review or cancel test subscriptions in Payments & purchases.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">{[{ key: 'court_booking', title: 'Court booking' }, { key: 'facility_tools', title: 'Facility operations' }].map(module => <div key={module.key} className="min-w-0 rounded-xl border p-4"><p className="font-semibold">{module.title} · Test only</p><VenueAddonCheckout venueId={venueId} moduleKey={module.key} title={module.title} venueName={data.venue.name} verified={testSandbox} canPurchase disabled={dirty || !!busy} /></div>)}</div>
      </section>}
      <AlertDialog open={!!confirmation} onOpenChange={open => { if (!open && !busy) setConfirmation(null); }}>
        <AlertDialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl font-sans">
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmation?.label}?</AlertDialogTitle>
            <AlertDialogDescription className="leading-6">{confirmation?.impact}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="min-w-0 rounded-xl bg-muted/40 p-4 text-sm leading-6">
            <p className="break-words font-semibold">{confirmation?.description}</p>
            {confirmation?.decision === 'refund_pending' && <p>Remaining payment: {formatMoney(confirmation.remaining)}</p>}
            <p className="mt-3 text-muted-foreground">Your response to the player</p>
            <p className="whitespace-pre-wrap break-words">{confirmation?.note}</p>
          </div>
          {!confirmationCurrent && <p role="alert" className="text-sm text-destructive">This request has changed. Go back and review its current status before taking action.</p>}
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel disabled={!!busy}>Go back</AlertDialogCancel>
            <AlertDialogAction className="h-auto min-h-11 whitespace-normal" disabled={!!busy || requests.isError || requests.isFetching || !confirmationCurrent} onClick={event => {
              event.preventDefault();
              if (confirmation) void action('resolve_cancellation', { order_id: confirmation.orderId, decision: confirmation.decision, note: confirmation.note, confirm: true });
            }}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{confirmation?.label}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent className="w-[calc(100%-2rem)] rounded-2xl font-sans">
          <AlertDialogHeader><AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle><AlertDialogDescription>Your rates, policy and payment preferences will return to the latest saved settings.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep editing</AlertDialogCancel><AlertDialogAction onClick={() => { dispatch({ type: 'reset' }); setShowErrors(false); }}>Discard draft</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
