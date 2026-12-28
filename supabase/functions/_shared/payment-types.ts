/** Server-side payment order. Processor credentials never belong on this row. */
export interface PaymentOrderRow {
  id: string;
  account_id: string;
  amount_cents: number;
  currency: string;
  billing_cadence: string;
  buyer_id: string | null;
  customer_id: string | null;
  checkout_session_id: string | null;
  payment_intent_id: string | null;
  policy_snapshot: string;
  created_at: string;
  expires_at: string;
  description: string;
  merchant_name: string;
  kind: string;
  status: string;
  livemode: boolean;
  provider: string;
  processor_checkout_url: string | null;
  processor_connection_id: string | null;
  processor_order_id: string | null;
  refund_state: string | null;
  refunded_cents: number;
  venue_sale_id: string | null;
  venue_id: string | null;
  program_event_id: string | null;
  start_time: string | null;
  end_time: string | null;
}

/** Action-specific fields are validated in each processor's handler. */
export interface DeskRequest {
  action: string;
  subscription_id?: string;
  confirm_cancel?: boolean;
  confirm_refund?: boolean;
  accept_terms?: boolean;
  amount_cents?: number;
  quantity?: number;
  version?: string;
  start_time?: string;
  end_time?: string;
  appointment_id?: string;
  court_id?: string;
  customer_id?: string;
  event_id?: string;
  order_id?: string;
  product_id?: string;
  request_key?: string;
  sale_id?: string;
}
