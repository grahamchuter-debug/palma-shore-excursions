import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { excursions } from "../../data/excursions";
import {
  SOLLER_AVAILABILITY_CHECK,
  SOLLER_OWNER_AVAILABILITY,
  SOLLER_BOOKING_COM,
  SOLLER_CUSTOMER_CANCELLATION,
  SOLLER_SALES,
  SOLLER_SELLING_PRICES,
} from "../../data/booking/soller-valldemossa";
import { SOLLER_SUPPLIER_COSTS } from "../../data/booking/soller-valldemossa.confidential";
import { approvalListCsv, candidateCallsCsv, customerCancellationForSailing, departureApprovalList, exportCandidateCalls, investigate2027CruiseCalls } from "./soller-availability";
import {
  campaignBookingHref,
  cancellationDeadline,
  canAcceptPayment,
  quoteBooking,
  readCampaignLink,
  requestCheckout,
  statusAfterPaymentReceived,
  statusAfterSupplierConfirmation,
  supplierCapacitySeats,
} from "./soller";
import { sellingContribution, supplierFulfilmentInstructions } from "./soller-ops";

const product = excursions.find((item) => item.slug === "soller-valldemossa");

test("the existing product URL stays and the SEG checkout link is gone", () => {
  assert.ok(product);
  assert.equal(product.slug, "soller-valldemossa");
  assert.equal(product.bookingUrl, "/book/soller-valldemossa/");
  assert.equal(product.supplier?.name, "No Frills Excursions");
  assert.equal(product.supplier?.kind, "direct");
  assert.equal(product.included.includes("English-speaking guide"), true);
  assert.equal(product.excluded?.includes("Food and drinks"), true);
  assert.doesNotMatch(product.bookingUrl, /shoreexcursionsgroup/i);
  assert.equal(JSON.stringify(product).includes("shoreexcursionsgroup.com"), false);
});

test("other Palma products still use their existing supplier link", () => {
  const caves = excursions.find((item) => item.slug === "caves-of-drach");
  assert.match(caves?.bookingUrl ?? "", /shoreexcursionsgroup\.com/);
});

test("approved prices include a free infant and infants count toward supplier capacity", () => {
  const quote = quoteBooking({ adults: 2, children: 1, infants: 1 });
  assert.equal(quote.totalCents, 8900 * 2 + 5500);
  assert.equal(quote.infantCents, 0);
  assert.equal(quote.pricesApproved, true);
  assert.equal(SOLLER_SELLING_PRICES.approval, "approved");
  assert.equal(SOLLER_SELLING_PRICES.approvedBy, "Graham");
  assert.equal(supplierCapacitySeats({ adults: 2, children: 1, infants: 1 }), 4);
  assert.equal(SOLLER_SUPPLIER_COSTS.adultCents, 6250);
  const [adult, child, infant] = sellingContribution();
  assert.equal(adult.contributionCents, 8900 - 6250);
  assert.equal(child.contributionCents, 5500 - 3750);
  assert.equal(infant.contributionCents, 0);
  assert.equal(adult.priceStatus, "approved");
  assert.equal(adult.commissionStatus, "unagreed");
  assert.equal(adult.commissionRate, 0);
});

test("campaign links keep a date and a ship, and checkout stays closed", () => {
  const search = "?date=2027-07-16&ship=MSC%20Fantasia";
  assert.deepEqual(readCampaignLink(search), {
    date: "2027-07-16",
    ship: "MSC Fantasia",
    source: null,
    campaign: null,
  });
  assert.equal(campaignBookingHref(search), "/book/soller-valldemossa/?date=2027-07-16&ship=MSC+Fantasia");
  const refused = requestCheckout({
    date: "2027-07-16",
    ship: "MSC Fantasia",
    guests: { adults: 2, children: 0, infants: 0 },
  });
  assert.equal(refused.ok, false);
  assert.equal(refused.code, "PAYMENTS_CLOSED");
  assert.equal(SOLLER_SALES.livePaymentsOpen, false);
  assert.equal(SOLLER_SALES.commercialApproval, "approved");
  assert.equal(SOLLER_SALES.approvedBy, "Graham");
  assert.equal(SOLLER_SALES.approvedDepartures.length, 0);
  assert.match(SOLLER_CUSTOMER_CANCELLATION.customerText, /48 hours before departure/);
  assert.match(SOLLER_CUSTOMER_CANCELLATION.customerText, /refunded in full/);
  const checked = canAcceptPayment({
    date: "2027-07-16",
    ship: "MSC Fantasia",
    availabilityCheck: {
      date: "2027-07-16",
      ship: "MSC Fantasia",
      guests: { adults: 2, children: 0, infants: 1 },
      placesAvailable: true,
      checkedBy: "Graham",
      checkedAt: "2026-12-06T12:00:00.000Z",
    },
  });
  assert.equal(checked, false);
  assert.equal(SOLLER_AVAILABILITY_CHECK.acceptsPaymentNow, false);
  assert.equal(SOLLER_BOOKING_COM.status, "pending_departure_approval");
});

test("payment received and supplier confirmed are separate", () => {
  const paid = statusAfterPaymentReceived();
  assert.deepEqual(paid, { payment: "paid", supplier: "pending" });
  assert.deepEqual(statusAfterSupplierConfirmation(paid), { payment: "paid", supplier: "confirmed" });
  assert.throws(() => statusAfterSupplierConfirmation({ payment: "unpaid", supplier: "pending" }));
});

test("back-office fulfilment is a manual supplier-website booking", () => {
  const steps = supplierFulfilmentInstructions({
    date: "2027-07-16",
    ship: "MSC Fantasia",
    guests: { adults: 2, children: 1, infants: 1 },
    reference: "W2PMI-TEST",
  });
  const text = steps.join("\n");
  assert.match(text, /nofrills-excursions\.com\/excursions\/mallorca-shore-excursion-soller-valldemosa/);
  assert.match(text, /adult €62\.50/);
  assert.match(text, /child €37\.50/);
  assert.match(text, /Commission 0%/);
  assert.match(text, /Supplier capacity: 4 places, including 1 infant/);
  assert.match(text, /48 hours before departure/);
  assert.match(text, /book this party on the supplier website promptly/);
  assert.match(text, /Do not wait for the customer's 48-hour cancellation deadline/);
  assert.match(text, /Payment received is not supplier confirmation/);
  assert.match(text, /Do not send the customer/);
});

test("2027 cruise calls are investigated and none are approved", () => {
  const report = investigate2027CruiseCalls();
  assert.equal(report.cruiseCalls, 212);
  assert.equal(report.callsWithAtLeastSixHours, 149);
  assert.equal(report.callsWithUnpublishedPortTime, 63);
  assert.equal(report.supplierPlacesHeld, false);
  assert.equal(report.supplierAdvanceDays, 0);
  assert.equal(report.ownerAvailability, "owner_confirmed");
  assert.equal(report.perSailingSupplierEmail, false);
  assert.equal(SOLLER_OWNER_AVAILABILITY.confirmedBy, "Graham");
  assert.equal(SOLLER_OWNER_AVAILABILITY.scope, "Every cruise date in 2027");
  assert.equal(SOLLER_OWNER_AVAILABILITY.capacityCheckBeforePayment, true);
  assert.equal(SOLLER_OWNER_AVAILABILITY.bookPromptlyAfterPayment, true);
  assert.equal(report.approvalList, 104);
  assert.equal(report.heldMissingTimings, 44);
  assert.equal(report.heldInsufficientTime, 1);
  assert.equal(report.approvedDepartures, 104);
  assert.equal(report.sampleCoveredBySupplierCalendar, true);
  assert.equal(report.sampleOutsideSupplierCalendar, false);
  assert.equal(report.supplierCalendar?.weekdays, "every day");
  const deadline = customerCancellationForSailing("2027-02-02", "Costa Toscana");
  assert.equal(deadline?.deadlineLocal, "2027-01-31T07:30");
  assert.match(deadline?.sentence ?? "", /07:30 on 31 January 2027, Madrid time/);
  assert.match(deadline?.sentence ?? "", /earliest the excursion can depart/);
  assert.equal((deadline?.sentence ?? "").includes("ship leaves"), false);
  assert.equal(customerCancellationForSailing("2027-04-25", "MSC Meraviglia"), null);
  assert.equal(cancellationDeadline(null).deadlineLocal, null);
  assert.equal(cancellationDeadline("2027-07-16T09:00").deadlineLocal, "2027-07-14T09:00");
  const rows = exportCandidateCalls();
  assert.equal(rows.length, 149);
  assert.equal(rows.filter((row) => row.departureApproved).length, 104);
  assert.equal(rows.every((row) => row.confirmationFlags.includes("owner_confirmed_supplier_availability")), true);
  assert.equal(rows.every((row) => row.confirmationFlags.includes("capacity_check_before_payment")), true);
  assert.equal(rows.some((row) => row.confirmationFlags.includes("supplier_availability_required")), false);
  const proposed = departureApprovalList();
  assert.equal(proposed.length, 104);
  assert.equal(proposed.every((row) => row.reviewStatus === "approval_list" && row.portHours >= 7), true);
  assert.match(approvalListCsv(), /,approved,/);
  assert.equal(approvalListCsv().includes("unavailable"), false);
  assert.equal(readFileSync(new URL("../../data/booking/soller-2027-departure-approval-list.csv", import.meta.url), "utf8"), approvalListCsv());
  const costa = rows.find((row) => row.date === "2027-02-09" && row.ship === "Costa Toscana");
  assert.equal(costa?.arrival, "07:30");
  assert.equal(costa?.departure, "17:00");
  assert.equal(costa?.confirmationFlags.includes("incomplete_published_times"), true);
  const tight = rows.find((row) => row.date === "2027-04-25" && row.ship === "MSC Meraviglia");
  assert.equal(tight?.confirmationFlags.includes("tight_port_window"), true);
  const csv = candidateCallsCsv();
  assert.equal(csv.split("\n").filter(Boolean).length, 150);
  assert.match(csv, /^date,ship,cruiseLine,arrival,departure/);
  assert.equal(readFileSync(new URL("../../data/booking/soller-2027-candidate-calls.csv", import.meta.url), "utf8"), csv);
});

test("public Soller modules do not embed supplier cost fields", () => {
  const data = readFileSync(new URL("../../data/booking/soller-valldemossa.ts", import.meta.url), "utf8");
  const lib = readFileSync(new URL("./soller.ts", import.meta.url), "utf8");
  assert.doesNotMatch(data, /6250|3750|commissionRate|Supplier cost/);
  assert.doesNotMatch(lib, /6250|3750|SOLLER_SUPPLIER_COSTS|Supplier cost/);
});
