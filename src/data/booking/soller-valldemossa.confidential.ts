/**
 * Server / ops only. Never import from `"use client"` modules or public pages.
 */
export const SOLLER_SUPPLIER_COSTS = {
  approval: "recorded" as const,
  currency: "EUR" as const,
  adultCents: 6250,
  childCents: 3750,
  infantCents: 0,
} as const;

export const SOLLER_SUPPLIER_COMMERCIAL = {
  commissionRate: 0,
  commissionNote: "0% until a commission is formally agreed.",
  permission: "Graham has spoken to the supplier and may place bookings on their website.",
  bookingUrl: "https://www.nofrills-excursions.com/excursions/mallorca-shore-excursion-soller-valldemosa/",
  termsUrl: "https://www.nofrills-excursions.com/legals/",
  fulfilment: "manual_website" as const,
} as const;

export const SOLLER_SUPPLIER_CANCELLATION = {
  approval: "recorded" as const,
  customerText: null as string | null,
  source: SOLLER_SUPPLIER_COMMERCIAL.termsUrl,
  checkedOn: "2026-12-06",
  internalNote:
    "Supplier terms, fetched 2026-12-06: No Frills accepts a free cancellation until 24 hours before the activity starts (Europe/Madrid). Inside 24 hours, No Frills does not refund. Our customer deadline is 48 hours before departure. Once payment is received, book with No Frills promptly. Payment received, supplier pending and supplier confirmed stay separate. The time between the 48-hour customer deadline and the 24-hour supplier deadline is an operational cancellation buffer if the customer cancels after the supplier booking is placed. Do not wait for the customer's 48-hour deadline before placing the supplier booking.",
} as const;
