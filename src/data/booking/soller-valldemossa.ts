/**
 * Sóller and Valldemossa — prices, customer cancellation and the compatible
 * 2027 sailings are approved. Live payment stays closed until the booking checks pass.
 */

export const SOLLER_PRODUCT_SLUG = "soller-valldemossa";
export const SOLLER_PRODUCT_PATH = "/shore-excursions/soller-valldemossa/";
export const SOLLER_BOOKING_PATH = "/book/soller-valldemossa/";

/** Public operator name only. Costs, commission and booking URL are confidential. */
export const SOLLER_SUPPLIER = {
  name: "No Frills Excursions",
} as const;

/** Selling prices approved by Graham on 2026-12-06. */
export const SOLLER_SELLING_PRICES = {
  approval: "approved" as const,
  approvedBy: "Graham",
  approvedOn: "2026-12-06",
  currency: "EUR" as const,
  adultCents: 8900,
  childCents: 5500,
  infantCents: 0,
} as const;

export const SOLLER_CUSTOMER_CANCELLATION = {
  approval: "approved" as const,
  approvedBy: "Graham",
  approvedOn: "2026-12-06",
  freeUntilHoursBeforeDeparture: 48,
  timezone: "Europe/Madrid" as const,
  noRefundInsideHours: 48,
  fullRefundIfSupplierCannotProvide: true,
  customerText:
    "Free cancellation up to 48 hours before departure. Inside 48 hours, the payment is non-refundable. If we cannot provide the excursion, the amount paid is refunded in full.",
} as const;

export const SOLLER_AGE_BANDS = [
  { id: "adult" as const, label: "Adults (13+)", minAge: 13, maxAge: null, pricing: "approved" as const },
  { id: "child" as const, label: "Children (3–12)", minAge: 3, maxAge: 12, pricing: "approved" as const },
  { id: "infant" as const, label: "Infants (0–2)", minAge: 0, maxAge: 2, pricing: "free" as const },
] as const;

/**
 * Supplier widget (fetched 2026-12-06) lists the product every day in 2027
 * and 2028, plus 19 November 2026. `diasAntelacion` is 0. The page also says
 * places are limited and must be checked. None of that is an approved departure.
 */
export const SOLLER_SUPPLIER_CALENDAR = {
  checkedOn: "2026-12-06",
  advanceDays: 0,
  placesHeld: false,
  limitedPlaces: true,
  seasons: [
    { start: "2026-11-19", end: "2026-11-19", weekdays: "Thursday" },
    { start: "2027-01-01", end: "2027-12-31", weekdays: "every day" },
    { start: "2028-01-01", end: "2028-12-31", weekdays: "every day" },
  ],
} as const;

/** No public clock time. The supplier emails the point and time after booking. */
export const SOLLER_DEPARTURE = {
  meeting: "Palma cruise terminal",
  publishedDepartureTime: null,
  arrangements: "Exact pickup point and departure time are emailed after the supplier booking is placed.",
} as const;

/**
 * Booking.com may list the product. No departure is approved, so the
 * inventory state is pending and must not take payment.
 */
export const SOLLER_BOOKING_COM = {
  channel: "booking.com" as const,
  productSlug: SOLLER_PRODUCT_SLUG,
  status: "pending_departure_approval" as const,
  livePaymentsOpen: false,
  approvedDepartureCount: 0,
} as const;

/**
 * Graham confirmed on 6 December 2026 that No Frills runs this excursion on
 * every 2027 cruise date. That confirmation replaces a separate supplier email
 * for each sailing. It does not hold places or approve a departure for payment.
 */
export const SOLLER_OWNER_AVAILABILITY = {
  status: "owner_confirmed" as const,
  confirmedBy: "Graham",
  confirmedOn: "2026-12-06",
  scope: "Every cruise date in 2027",
  perSailingSupplierEmail: false,
  capacityCheckBeforePayment: true,
  bookPromptlyAfterPayment: true,
} as const;

/**
 * Date availability for 2027 is owner-confirmed. Payment still needs a checked
 * place for the actual party, an approved departure, and live payments opened.
 */
export const SOLLER_AVAILABILITY_CHECK = {
  requiredBeforePayment: true,
  acceptsPaymentNow: false,
  placesHeldByCheck: false,
  infantsCountTowardCapacity: true,
  blocker: "The compatible 2027 sailings are commercially approved. Payment stays closed until the booking checks pass, and each party still needs a capacity check.",
  steps: [
    "No Frills availability for every 2027 cruise date is already confirmed by Graham. Do not send a separate supplier email for each sailing.",
    "The 104 sailings with a verified arrival, a verified departure and at least seven hours in port are commercially approved as one batch. Do not approve them one by one.",
    "Before payment, check that No Frills has places for the full party, including infants aged 0–2. Infants are free and still take a place.",
    "Record who checked, when, and whether places were available. The check does not hold the places.",
    "Take payment only after that capacity check, and only when live payments are open.",
    "Once payment is received, book the same party with No Frills promptly. Do not wait for the customer's 48-hour deadline. Payment received is not supplier confirmation.",
  ],
} as const;

export const SOLLER_SALES: {
  status: "inactive" | "active";
  livePaymentsOpen: boolean;
  commercialApproval: "approved";
  approvedBy: string;
  approvedAt: string;
  approvalBasis: string;
  /** Payment stays closed. The compatibility rule is the commercial approval, not this list. */
  approvedDepartures: readonly string[];
} = {
  status: "inactive",
  livePaymentsOpen: false,
  commercialApproval: "approved",
  approvedBy: "Graham",
  approvedAt: "2026-12-06",
  approvalBasis:
    "No Frills operates this excursion on every 2027 cruise date. A sailing is compatible when the timetable has a verified arrival, a verified departure and at least seven hours in port.",
  approvedDepartures: [],
};
