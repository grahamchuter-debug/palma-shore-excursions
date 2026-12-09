/**
 * Palma sandbox checkout. Live payments stay behind the code flag.
 * The only departure this module can price is a synthetic sailing, so a
 * genuine cruise call cannot be approved by a test.
 */
import { createHash } from "node:crypto";
import { SOLLER_SUPPLIER_COMMERCIAL, SOLLER_SUPPLIER_COSTS } from "../../data/booking/soller-valldemossa.confidential";
import { reportingRecord } from "../gold-standard/reporting";
import { departureKey } from "./departures";
import { LIVE_PAYMENTS_CODE_ENABLED } from "./palma-service";
import { quoteBooking, type GuestCounts } from "./soller";
import { verifyStripeSignature } from "./stripe-events";

export const SANDBOX_TEST_DEPARTURE = {
  date: "2099-01-15",
  ship: "Sandbox Test Ship",
  commercial: "test" as const,
} as const;

export const SANDBOX_DEPARTURE_KEY = departureKey(SANDBOX_TEST_DEPARTURE.date, SANDBOX_TEST_DEPARTURE.ship);

const EVENT_ID = /^evt_[A-Za-z0-9]+$/;
const REFERENCE = /^PMI-SBX-[A-Z2-9]{6}$/;

export type SandboxPaymentStatus = "unpaid" | "paid" | "failed" | "refunded";

export type SupplierFulfilment = {
  audience: "staff";
  commercial: "test";
  payment: "paid" | "refunded";
  supplier: "pending";
  bookingReference: string;
  departureKey: string;
  steps: readonly string[];
};

export type SandboxBooking = {
  bookingReference: string;
  idempotencyKey: string;
  departureKey: string;
  guests: GuestCounts;
  amountCents: number;
  supplierCostCents: number;
  paymentStatus: SandboxPaymentStatus;
  supplierStatus: "pending";
  stripeSessionId: string | null;
  commercial: "test";
  fulfilment: SupplierFulfilment | null;
};

export type StoredEvent = {
  providerEventId: string;
  kind: string;
  bookingReference: string | null;
  commercial: "test";
  reportable: false;
};

export function assertStripeTestSecret(key: string | undefined): { ok: true; secret: string } | { ok: false; code: "LIVE_KEY_REJECTED" | "MISSING_TEST_KEY"; message: string } {
  const value = typeof key === "string" ? key.trim() : "";
  if (value.startsWith("sk_live_") || value.startsWith("rk_live_")) {
    return {
      ok: false,
      code: "LIVE_KEY_REJECTED",
      message: "A live Stripe secret was supplied. Palma sandbox checkout refuses live keys. No payment was taken.",
    };
  }
  if (!value.startsWith("sk_test_")) {
    return {
      ok: false,
      code: "MISSING_TEST_KEY",
      message: "Sandbox checkout needs the Wow A Tour Stripe test secret. No payment was taken.",
    };
  }
  return { ok: true, secret: value };
}

export function supplierCostCents(guests: GuestCounts): number {
  return guests.adults * SOLLER_SUPPLIER_COSTS.adultCents + guests.children * SOLLER_SUPPLIER_COSTS.childCents + guests.infants * SOLLER_SUPPLIER_COSTS.infantCents;
}

export function sandboxBookingReference(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = "";
  for (const byte of bytes) suffix += alphabet[byte % alphabet.length];
  return `PMI-SBX-${suffix}`;
}

export function sandboxIdempotencyKey(input: { email: string; guests: GuestCounts; bookingSessionId: string }): string {
  const material = ["test", SANDBOX_DEPARTURE_KEY, input.guests.adults, input.guests.children, input.guests.infants, input.email.trim().toLowerCase(), input.bookingSessionId].join("|");
  return createHash("sha256").update(material).digest("hex");
}

export function staffFulfilment(booking: Pick<SandboxBooking, "bookingReference" | "guests" | "amountCents" | "supplierCostCents" | "paymentStatus">): SupplierFulfilment {
  const party = `${booking.guests.adults} adults, ${booking.guests.children} children aged 3–12, ${booking.guests.infants} infants aged 0–2`;
  const refunded = booking.paymentStatus === "refunded";
  return {
    audience: "staff",
    commercial: "test",
    payment: refunded ? "refunded" : "paid",
    supplier: "pending",
    bookingReference: booking.bookingReference,
    departureKey: SANDBOX_DEPARTURE_KEY,
    steps: refunded
      ? [
          "Sandbox payment refunded. Do not place this party with No Frills.",
          "Payment and supplier confirmation stay separate. The supplier was never confirmed.",
          "This booking is a test and is excluded from commercial reporting.",
        ]
      : [
          "Sandbox payment received. The supplier is still pending.",
          `Book this party manually: ${party}. Infants take a place.`,
          "Book promptly. Do not wait for the customer's 48-hour deadline.",
          "Do not send the customer to the supplier website.",
          `Staff booking page: ${SOLLER_SUPPLIER_COMMERCIAL.bookingUrl}`,
          "This booking is a test and is excluded from commercial reporting.",
        ],
  };
}

type GateEnv = { PAYMENTS_MODE?: string; BOOKINGS_ENABLED?: string; STRIPE_SECRET_KEY?: string };

export function sandboxCheckoutGate(
  env: GateEnv,
  input: { date?: string; ship?: string; guests?: Partial<GuestCounts> },
):
  | { ok: false; status: number; code: string; message: string }
  | { ok: true; guests: GuestCounts; amountCents: number; supplierCostCents: number } {
  if (LIVE_PAYMENTS_CODE_ENABLED || String(env.PAYMENTS_MODE) === "live" || String(env.PAYMENTS_MODE) !== "test") {
    return { ok: false, status: 403, code: "PAYMENTS_CLOSED", message: "Direct payment is not open. No payment was taken." };
  }
  if (String(env.BOOKINGS_ENABLED) === "false") {
    return { ok: false, status: 403, code: "PAYMENTS_CLOSED", message: "Direct payment is not open. No payment was taken." };
  }
  const date = (input.date ?? "").trim();
  const ship = (input.ship ?? "").trim();
  if (departureKey(date, ship) !== SANDBOX_DEPARTURE_KEY) {
    return {
      ok: false,
      status: 403,
      code: "DEPARTURE_UNAPPROVED",
      message: "This sailing is not on the approved departure list. No payment was taken.",
    };
  }
  const guests = {
    adults: Number(input.guests?.adults),
    children: Number(input.guests?.children ?? 0),
    infants: Number(input.guests?.infants ?? 0),
  };
  let quote;
  try {
    quote = quoteBooking(guests);
  } catch {
    return { ok: false, status: 400, code: "GUESTS", message: "Add at least one adult. No payment was taken." };
  }
  const secret = assertStripeTestSecret(env.STRIPE_SECRET_KEY);
  if (!secret.ok) return { ok: false, status: 503, code: secret.code, message: secret.message };
  return { ok: true, guests, amountCents: quote.totalCents, supplierCostCents: supplierCostCents(guests) };
}

export function checkoutForm(booking: SandboxBooking): URLSearchParams {
  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set("client_reference_id", booking.bookingReference);
  form.set("success_url", "https://palmashoreexcursions.com/book/soller-valldemossa/?sandbox=1&session_id={CHECKOUT_SESSION_ID}");
  form.set("cancel_url", "https://palmashoreexcursions.com/book/soller-valldemossa/");
  form.set("line_items[0][quantity]", "1");
  form.set("line_items[0][price_data][currency]", "eur");
  form.set("line_items[0][price_data][unit_amount]", String(booking.amountCents));
  form.set("line_items[0][price_data][product_data][name]", "Sóller and Valldemossa sandbox test");
  form.set("metadata[commercial]", "test");
  form.set("metadata[destination]", "palma");
  form.set("metadata[booking_ref]", booking.bookingReference);
  form.set("metadata[product_id]", "soller-valldemossa");
  form.set("payment_intent_data[metadata][commercial]", "test");
  form.set("payment_intent_data[metadata][booking_ref]", booking.bookingReference);
  form.set("payment_intent_data[metadata][destination]", "palma");
  return form;
}

type StripeObject = {
  amount_total?: number;
  amount?: number;
  amount_refunded?: number;
  refunded?: boolean;
  client_reference_id?: string | null;
  metadata?: { booking_ref?: string; commercial?: string; destination?: string };
  payment_status?: string;
  status?: string;
  payment_intent?: string | { id?: string; metadata?: { booking_ref?: string } } | null;
  livemode?: boolean;
};

export type IncomingEvent = {
  id?: string;
  type?: string;
  livemode?: boolean;
  data?: { object?: StripeObject };
};

export function interpretTestEvent(event: IncomingEvent):
  | { ok: false; status: number; code: string; message: string }
  | { ok: true; ignored: true; providerEventId: string }
  | { ok: true; ignored: false; providerEventId: string; kind: "payment_succeeded" | "payment_failed" | "refunded"; bookingReference: string | null; amountCents: number | null } {
  if (LIVE_PAYMENTS_CODE_ENABLED) {
    return { ok: false, status: 403, code: "PAYMENTS_CLOSED", message: "Direct payment is not open. No payment was taken." };
  }
  if (event.livemode === true || event.data?.object?.livemode === true) {
    return { ok: false, status: 403, code: "LIVE_EVENT_REFUSED", message: "A live Stripe event was refused. No payment was taken." };
  }
  const providerEventId = event.id ?? "";
  if (!EVENT_ID.test(providerEventId)) {
    return { ok: false, status: 400, code: "EVENT", message: "Unrecognised provider event." };
  }
  const object = event.data?.object ?? {};
  const bookingReference = object.metadata?.booking_ref ?? object.client_reference_id ?? (typeof object.payment_intent === "object" ? object.payment_intent?.metadata?.booking_ref : null) ?? null;
  if (bookingReference && !REFERENCE.test(bookingReference)) {
    return { ok: false, status: 403, code: "TEST_REFERENCE_REQUIRED", message: "Only a Palma sandbox reference can be settled here." };
  }
  if (object.metadata?.destination && object.metadata.destination !== "palma") {
    return { ok: false, status: 403, code: "DESTINATION", message: "This endpoint settles Palma sandbox events only." };
  }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    if (object.payment_status && object.payment_status !== "paid") {
      return { ok: true, ignored: true, providerEventId };
    }
    return { ok: true, ignored: false, providerEventId, kind: "payment_succeeded", bookingReference, amountCents: typeof object.amount_total === "number" ? object.amount_total : null };
  }
  if (event.type === "checkout.session.async_payment_failed" || event.type === "payment_intent.payment_failed") {
    return { ok: true, ignored: false, providerEventId, kind: "payment_failed", bookingReference, amountCents: null };
  }
  if (event.type === "charge.refunded" || (event.type === "refund.updated" && object.status === "succeeded")) {
    return { ok: true, ignored: false, providerEventId, kind: "refunded", bookingReference, amountCents: typeof object.amount_refunded === "number" ? object.amount_refunded : typeof object.amount === "number" ? object.amount : null };
  }
  return { ok: true, ignored: true, providerEventId };
}

export function commercialExclusion(kind: "payment_succeeded" | "payment_failed" | "refunded" | "supplier_confirmed", amountCents: number, costCents: number) {
  return reportingRecord({
    event: kind === "payment_failed" ? "payment_succeeded" : kind,
    source: "booking_service",
    productId: "soller-valldemossa",
    bookingReference: "PMI-SBX-TEST01",
    revenueCents: kind === "supplier_confirmed" || kind === "payment_failed" ? null : amountCents,
    supplierCostCents: kind === "supplier_confirmed" || kind === "payment_failed" ? null : costCents,
    commercial: "test",
  });
}
