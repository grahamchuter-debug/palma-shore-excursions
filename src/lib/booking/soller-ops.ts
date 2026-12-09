/**
 * Ops / test helpers that touch supplier cost and fulfilment.
 * Do not import from `"use client"` modules.
 */
import {
  SOLLER_CUSTOMER_CANCELLATION,
  SOLLER_SELLING_PRICES,
  SOLLER_SUPPLIER,
} from "../../data/booking/soller-valldemossa";
import {
  SOLLER_SUPPLIER_CANCELLATION,
  SOLLER_SUPPLIER_COMMERCIAL,
  SOLLER_SUPPLIER_COSTS,
} from "../../data/booking/soller-valldemossa.confidential";
import {
  cancellationDeadline,
  quoteBooking,
  supplierCapacitySeats,
  type GuestCounts,
} from "./soller";

export type BandContribution = {
  band: "adult" | "child" | "infant";
  sellCents: number;
  costCents: number;
  contributionCents: number;
  commissionRate: 0;
  commissionStatus: "unagreed";
  priceStatus: "approved";
};

export function sellingContribution(): BandContribution[] {
  const pairs = [
    ["adult", SOLLER_SELLING_PRICES.adultCents, SOLLER_SUPPLIER_COSTS.adultCents],
    ["child", SOLLER_SELLING_PRICES.childCents, SOLLER_SUPPLIER_COSTS.childCents],
    ["infant", SOLLER_SELLING_PRICES.infantCents, SOLLER_SUPPLIER_COSTS.infantCents],
  ] as const;
  return pairs.map(([band, sellCents, costCents]) => ({
    band,
    sellCents,
    costCents,
    contributionCents: sellCents - costCents,
    commissionRate: SOLLER_SUPPLIER_COMMERCIAL.commissionRate as 0,
    commissionStatus: "unagreed" as const,
    priceStatus: "approved" as const,
  }));
}

export function supplierFulfilmentInstructions(input: {
  date: string;
  ship: string;
  guests: GuestCounts;
  reference: string;
}): string[] {
  const quote = quoteBooking(input.guests);
  const seats = supplierCapacitySeats(input.guests);
  const deadline = cancellationDeadline(null);
  return [
    `Once payment is received, book this party on the supplier website promptly: ${SOLLER_SUPPLIER_COMMERCIAL.bookingUrl}`,
    "Do not wait for the customer's 48-hour cancellation deadline. That gap is a cancellation buffer against the supplier's 24-hour deadline.",
    `Supplier: ${SOLLER_SUPPLIER.name}. ${SOLLER_SUPPLIER_COMMERCIAL.permission}`,
    `Reference ${input.reference}. Ship ${input.ship}. Date ${input.date}.`,
    `Supplier capacity: ${seats} places, including ${input.guests.infants} infant${input.guests.infants === 1 ? "" : "s"} aged 0–2.`,
    `Party: ${input.guests.adults} adults, ${input.guests.children} children aged 3–12, ${input.guests.infants} infants aged 0–2.`,
    `Supplier cost: adult €${(SOLLER_SUPPLIER_COSTS.adultCents / 100).toFixed(2)}, child €${(SOLLER_SUPPLIER_COSTS.childCents / 100).toFixed(2)}, infant €0. Commission ${SOLLER_SUPPLIER_COMMERCIAL.commissionRate}%.`,
    `Selling total €${(quote.totalCents / 100).toFixed(2)}. Prices approved by ${SOLLER_SELLING_PRICES.approvedBy} on ${SOLLER_SELLING_PRICES.approvedOn}.`,
    `Customer cancellation deadline: ${deadline.hoursBeforeDeparture} hours before departure (${deadline.timezone}). ${SOLLER_CUSTOMER_CANCELLATION.customerText}`,
    "Check supplier availability for this date and the full party, including infants, before payment. The check does not hold places.",
    "Payment received is not supplier confirmation. Confirm the booking only after No Frills accepts it.",
    "Do not send the customer to the supplier website and do not include supplier costs in the customer email.",
    SOLLER_SUPPLIER_CANCELLATION.internalNote,
  ];
}
