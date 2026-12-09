import {
  SOLLER_AGE_BANDS,
  SOLLER_AVAILABILITY_CHECK,
  SOLLER_CUSTOMER_CANCELLATION,
  SOLLER_SELLING_PRICES,
  SOLLER_SALES,
  SOLLER_SUPPLIER_CALENDAR,
} from "../../data/booking/soller-valldemossa";

export type GuestCounts = { adults: number; children: number; infants: number };

export type PaymentStatus = "unpaid" | "paid";
export type SupplierBookingStatus = "pending" | "confirmed" | "declined";

export type BookingLifecycle = {
  payment: PaymentStatus;
  supplier: SupplierBookingStatus;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function quoteBooking(guests: GuestCounts): {
  currency: "EUR";
  adultCents: number;
  childCents: number;
  infantCents: number;
  totalCents: number;
  pricesApproved: true;
} {
  if (guests.adults < 1 || guests.children < 0 || guests.infants < 0) {
    throw new Error("GUEST_COUNTS");
  }
  const adultCents = guests.adults * SOLLER_SELLING_PRICES.adultCents;
  const childCents = guests.children * SOLLER_SELLING_PRICES.childCents;
  const infantCents = guests.infants * SOLLER_SELLING_PRICES.infantCents;
  return {
    currency: "EUR",
    adultCents,
    childCents,
    infantCents,
    totalCents: adultCents + childCents + infantCents,
    pricesApproved: true,
  };
}

/** Infants are free and still occupy a supplier place. */
export function supplierCapacitySeats(guests: GuestCounts): number {
  return guests.adults + guests.children + guests.infants;
}

export type CampaignLink = {
  date: string | null;
  ship: string | null;
  source: string | null;
  campaign: string | null;
};

const CAMPAIGN_TOKEN = /^[A-Za-z0-9._-]{1,64}$/;

function campaignToken(value: string | null): string | null {
  const trimmed = (value ?? "").trim();
  return CAMPAIGN_TOKEN.test(trimmed) ? trimmed : null;
}

export function readCampaignLink(search: string): CampaignLink {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const date = (params.get("date") ?? "").trim();
  const ship = (params.get("ship") ?? "").trim();
  return {
    date: DATE.test(date) ? date : null,
    ship: ship.length > 0 && ship.length <= 80 && !/[<>]/.test(ship) ? ship : null,
    source: campaignToken(params.get("utm_source") ?? params.get("src")),
    campaign: campaignToken(params.get("utm_campaign")),
  };
}

export function campaignSearchParams(link: CampaignLink, extra?: Record<string, string>): string {
  const params = new URLSearchParams();
  if (link.date) params.set("date", link.date);
  if (link.ship) params.set("ship", link.ship);
  if (link.source) params.set("utm_source", link.source);
  if (link.campaign) params.set("utm_campaign", link.campaign);
  for (const [key, value] of Object.entries(extra ?? {})) {
    if (value) params.set(key, value);
  }
  return params.toString();
}

export function campaignBookingHref(search: string): string {
  const query = campaignSearchParams(readCampaignLink(search));
  return query ? `/book/soller-valldemossa/?${query}` : "/book/soller-valldemossa/";
}

/**
 * Payment received is not supplier confirmation.
 * Checkout cannot reach this state while sales are inactive.
 */
export function statusAfterPaymentReceived(): BookingLifecycle {
  return { payment: "paid", supplier: "pending" };
}

export function statusAfterSupplierConfirmation(current: BookingLifecycle): BookingLifecycle {
  if (current.payment !== "paid") throw new Error("SUPPLIER_CONFIRM_REQUIRES_PAYMENT");
  return { payment: "paid", supplier: "confirmed" };
}

export type CheckoutRefusal = {
  ok: false;
  code: "PAYMENTS_CLOSED";
  message: string;
};

export type SupplierAvailabilityCheck = {
  date: string;
  ship: string;
  guests: GuestCounts;
  placesAvailable: boolean;
  checkedBy: string;
  checkedAt: string;
};

/**
 * A recorded supplier check is necessary and not sufficient. Payment stays
 * closed until the departure itself is approved and live payments are opened.
 */
export function canAcceptPayment(input: {
  date: string;
  ship: string;
  availabilityCheck: SupplierAvailabilityCheck | null;
}): false {
  if (SOLLER_SALES.livePaymentsOpen || SOLLER_SALES.status === "active") {
    throw new Error("LIVE_PAYMENTS_FLAG_MUST_STAY_CLOSED");
  }
  if (SOLLER_CUSTOMER_CANCELLATION.customerText.length === 0) {
    throw new Error("CUSTOMER_CANCELLATION_REQUIRED");
  }
  if (!SOLLER_AVAILABILITY_CHECK.requiredBeforePayment) {
    throw new Error("AVAILABILITY_CHECK_REQUIRED");
  }
  void input;
  return false;
}

/** Live Stripe checkout is refused until approved departures exist and payments are opened. */
export function requestCheckout(input: {
  date?: string | null;
  ship?: string | null;
  guests: GuestCounts;
  availabilityCheck?: SupplierAvailabilityCheck | null;
}): CheckoutRefusal {
  canAcceptPayment({
    date: input.date ?? "",
    ship: input.ship ?? "",
    availabilityCheck: input.availabilityCheck ?? null,
  });
  return {
    ok: false,
    code: "PAYMENTS_CLOSED",
    message:
      "Payment is not open for this sailing yet. The prices and the 48-hour cancellation terms are already set.",
  };
}

const MADRID = "Europe/Madrid";

function zoneOffsetMinutes(instant: Date, timeZone: string): number {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = Object.fromEntries(fmt.formatToParts(instant).map((part) => [part.type, part.value]));
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return Math.round((asUtc - instant.getTime()) / 60000);
}

function madridLocalToUtc(local: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!match) throw new Error("DEPARTURE_LOCAL");
  const [, year, month, day, hour, minute] = match;
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  const hh = Number(hour);
  const mm = Number(minute);
  let utc = Date.UTC(y, m - 1, d, hh, mm);
  for (let pass = 0; pass < 2; pass += 1) {
    utc = Date.UTC(y, m - 1, d, hh, mm) - zoneOffsetMinutes(new Date(utc), MADRID) * 60000;
  }
  return new Date(utc);
}

function formatMadrid(instant: Date): string {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: MADRID,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  const parts = Object.fromEntries(fmt.formatToParts(instant).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** 48 hours before a known local departure. Null until the supplier departure time exists. */
export function cancellationDeadline(localDeparture: string | null): {
  hoursBeforeDeparture: 48;
  timezone: "Europe/Madrid";
  deadlineLocal: string | null;
} {
  if (!localDeparture) {
    return { hoursBeforeDeparture: 48, timezone: MADRID, deadlineLocal: null };
  }
  const deadline = new Date(madridLocalToUtc(localDeparture).getTime() - 48 * 60 * 60 * 1000);
  return { hoursBeforeDeparture: 48, timezone: MADRID, deadlineLocal: formatMadrid(deadline) };
}

export function supplierCalendarCovers2027(date: string): boolean {
  if (!DATE.test(date) || !date.startsWith("2027-")) return false;
  return SOLLER_SUPPLIER_CALENDAR.seasons.some((season) => date >= season.start && date <= season.end);
}

export function ageBandSummary(): string {
  return SOLLER_AGE_BANDS.map((band) => band.label).join(", ");
}
