"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CruiseDateCalendar } from "@/components/booking/CruiseDateCalendar";
import { shipForDate } from "@/components/booking/cruise-calendar";
import {
  SOLLER_DEPARTURE,
  SOLLER_PRODUCT_SLUG,
  SOLLER_SELLING_PRICES,
} from "@/data/booking/soller-valldemossa";
import { quoteBooking, readCampaignLink, type CampaignLink } from "@/lib/booking/soller";
import {
  approvedDepartureKeys,
  customerCancellationForSailing,
  departureApprovalList,
} from "@/lib/booking/soller-availability";
import { enquiryHref, sailingStatus } from "@/lib/gold-standard/sailing";
import { trackFunnel } from "@/components/gold-standard/track";

const EMPTY: CampaignLink = { date: null, ship: null, source: null, campaign: null };
const BOOKINGS_API = "https://bookings.cadizshoreexcursions.com/api/bookings/checkout";

function shipSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "ship";
}

function euros(cents: number): string {
  return cents === 0 ? "Free" : `€${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

export function SollerBookingJourney() {
  const [link, setLink] = useState<CampaignLink>(EMPTY);
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  const [changedParty, setChangedParty] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sessionId = useRef("");
  const calls = useMemo(() => departureApprovalList().map((row) => ({ date: row.date, ship: row.ship })), []);
  const openDates = useMemo(() => [...new Set(calls.map((call) => call.date))], [calls]);

  useEffect(() => {
    let next = EMPTY;
    try {
      const raw = sessionStorage.getItem("wat_campaign_v1");
      const stored = raw ? (JSON.parse(raw) as Partial<CampaignLink>) : {};
      const fromUrl = readCampaignLink(window.location.search);
      next = {
        date: fromUrl.date ?? stored.date ?? null,
        ship: fromUrl.ship ?? stored.ship ?? null,
        source: fromUrl.source ?? stored.source ?? null,
        campaign: fromUrl.campaign ?? stored.campaign ?? null,
      };
      if (next.date) {
        const dayShips = calls.filter((call) => call.date === next.date).map((call) => call.ship);
        const ship = shipForDate(dayShips, next.ship ?? "");
        next = { ...next, ship: ship || null };
      }
      sessionStorage.setItem("wat_campaign_v1", JSON.stringify(next));
    } catch {
      next = readCampaignLink(window.location.search);
    }
    setLink(next);
    sessionId.current = crypto.randomUUID();
    trackFunnel({ event: "checkout_start", productId: SOLLER_PRODUCT_SLUG, outcome: "checkout", source: next.source ?? undefined });
    const status = sailingStatus({ date: next.date, ship: next.ship, approved: approvedDepartureKeys() });
    if (status === "unapproved") {
      trackFunnel({ event: "unavailable_departure", productId: SOLLER_PRODUCT_SLUG, outcome: "unavailable", supplierChecked: false });
    }
  }, []);

  useEffect(() => {
    if (!changedParty) return;
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        trackFunnel({ event: "abandonment", productId: SOLLER_PRODUCT_SLUG, outcome: "closed" });
      }
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [changedParty]);

  const shipsForLink = calls.filter((call) => call.date === link.date).map((call) => call.ship);
  const quote = quoteBooking({ adults, children, infants });
  const status = sailingStatus({ date: link.date, ship: link.ship, approved: approvedDepartureKeys() });
  const enquire = enquiryHref(link, { adults, children, infants });
  const selectedCall = useMemo(
    () => departureApprovalList().find((row) => row.date === link.date && row.ship === link.ship) ?? null,
    [link.date, link.ship],
  );
  const freeCancel = link.date && link.ship ? customerCancellationForSailing(link.date, link.ship) : null;
  const freeCancelLabel = freeCancel?.sentence ?? "Free cancellation until 48 hours before the ship's published arrival.";

  function setParty(next: { adults?: number; children?: number; infants?: number }) {
    const party = {
      adults: next.adults ?? adults,
      children: next.children ?? children,
      infants: next.infants ?? infants,
    };
    setAdults(party.adults);
    setChildren(party.children);
    setInfants(party.infants);
    setChangedParty(true);
    trackFunnel({
      event: "passenger_selection",
      productId: SOLLER_PRODUCT_SLUG,
      adults: party.adults,
      children: party.children,
      infants: party.infants,
      valueCents: quoteBooking(party).totalCents,
      currency: "EUR",
    });
  }

  return (
    <div className="mx-auto mt-6 max-w-xl rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex gap-4">
        <img src="/images/gs-valldemossa.jpg" alt="" width={72} height={72} className="h-[4.5rem] w-[4.5rem] shrink-0 rounded-xl object-cover" />
        <div>
          <h1 className="font-display text-2xl text-gray-900">Sóller and Valldemossa</h1>
          <p className="text-lg font-semibold text-gray-900">Adults €89 · children €55 · infants free</p>
          <p className="text-sm text-gray-500">Guided excursion with transport included</p>
        </div>
      </div>

      <ul className="mt-5 space-y-3 text-base text-gray-900">
        <li className="flex items-start gap-3">
          <PinIcon />
          <span>
            {SOLLER_DEPARTURE.meeting}
            <span className="mt-0.5 block text-sm text-gray-500">{SOLLER_DEPARTURE.arrangements}</span>
          </span>
        </li>
        <li className="flex items-start gap-3">
          <CheckIcon />
          <span>
            Full refund if we cannot provide your excursion
            <span className="mt-0.5 block text-sm text-gray-500">
              {freeCancelLabel} After that, the payment is not refunded, unless we cannot provide the excursion.
            </span>
          </span>
        </li>
      </ul>
      <div className="mt-5 border-t border-gray-200 pt-5">
        <CruiseDateCalendar
          openDates={openDates}
          value={link.date ?? ""}
          onChange={(iso) => {
            const dayShips = calls.filter((call) => call.date === iso).map((call) => call.ship);
            const ship = shipForDate(dayShips, link.ship ?? "");
            setLink((current) => ({ ...current, date: iso, ship: ship || null }));
          }}
        />
        {shipsForLink.length > 1 ? (
          <label className="mt-4 block text-sm text-gray-500">
            Your cruise ship
            <select
              required
              value={link.ship ?? ""}
              onChange={(event) => setLink((current) => ({ ...current, ship: event.target.value }))}
              className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-base text-gray-900"
            >
              <option value="">Select your ship</option>
              {shipsForLink.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
        ) : shipsForLink.length === 1 ? (
          <p className="mt-3 text-sm text-gray-700">Your ship: {shipsForLink[0]}</p>
        ) : null}
        {status === "unapproved" ? (
          <p className="mt-3 text-sm text-gray-600">This sailing is not on the bookable list.</p>
        ) : null}
      </div>
      <div className="mt-5 space-y-3 border-t border-gray-200 pt-5" aria-label="Passengers">
        <PartyField label="Adults, 13 and over" hint={euros(SOLLER_SELLING_PRICES.adultCents)} value={adults} min={1} onChange={(adults) => setParty({ adults })} />
        <PartyField label="Children, 3–12" hint={euros(SOLLER_SELLING_PRICES.childCents)} value={children} min={0} onChange={(children) => setParty({ children })} />
        <PartyField label="Infants, 0–2" hint="Free, and still a place" value={infants} min={0} onChange={(infants) => setParty({ infants })} />
      </div>

      <div className="mt-5 flex items-baseline justify-between">
        <span className="text-base font-semibold text-gray-900">Total price</span>
        <span className="text-xl font-semibold text-gray-900">{euros(quote.totalCents)}</span>
      </div>

      {status === "approved" ? (
        <form
          className="mt-5 space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!link.date || !link.ship || submitting) return;
            if (adults + children + infants > 8) {
              setError("Online booking takes up to 8 guests. Ask us about a larger party.");
              return;
            }
            if (!agreed) {
              setError("Please confirm the booking conditions.");
              return;
            }
            setSubmitting(true);
            setError(null);
            try {
              const response = await fetch(BOOKINGS_API, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  productId: SOLLER_PRODUCT_SLUG,
                  bookingSessionId: sessionId.current,
                  guests: { adults, children, infants },
                  customer: { name, email, phone },
                  cruise: {
                    date: link.date,
                    shipName: link.ship,
                    shipSlug: shipSlug(link.ship),
                    cruiseLine: "",
                    isCustomShip: false,
                    scheduleMatched: true,
                    arrival: selectedCall?.arrival || undefined,
                    departure: selectedCall?.departure || undefined,
                  },
                  confirmationAcknowledged: true,
                  clientDisplayedTotalCents: quote.totalCents,
                }),
              });
              const data = (await response.json().catch(() => null)) as { ok?: boolean; checkoutUrl?: string; url?: string; message?: string } | null;
              const checkoutUrl = data?.checkoutUrl || data?.url;
              if (response.ok && data?.ok && checkoutUrl) {
                window.location.assign(checkoutUrl);
                return;
              }
              setError(data?.message ?? "Payment could not be started. No payment was taken.");
              setSubmitting(false);
            } catch {
              setError("Payment could not be started. No payment was taken.");
              setSubmitting(false);
            }
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm text-gray-500 sm:col-span-2">
              Lead passenger
              <input required value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" className="mt-1.5 w-full rounded-xl border border-gray-200 px-4 py-3" />
            </label>
            <label className="block text-sm text-gray-500">
              Email
              <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" className="mt-1.5 w-full rounded-xl border border-gray-200 px-4 py-3" />
            </label>
            <label className="block text-sm text-gray-500">
              Mobile
              <input required type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" className="mt-1.5 w-full rounded-xl border border-gray-200 px-4 py-3" />
            </label>
          </div>
          <label className="flex items-start gap-3 text-sm text-gray-600">
            <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} className="mt-1" />
            <span>I agree to the booking conditions shown above.</span>
          </label>
          {error ? <p role="alert" className="text-sm text-red-800">{error}</p> : null}
          <button type="submit" className="btn-primary w-full" disabled={submitting}>
            {submitting ? "Opening secure payment…" : "Continue to booking"}
          </button>
        </form>
      ) : null}

      <div className="flex flex-wrap gap-3">
        {status === "approved" ? null : (
          <Link
            href={enquire}
            className="btn-primary"
            onClick={() =>
              trackFunnel({
                event: "availability_check",
                productId: SOLLER_PRODUCT_SLUG,
                outcome: "enquiry",
                supplierChecked: false,
                adults,
                children,
                infants,
              })
            }
          >
            {status === "unapproved" ? "Request availability" : "Check availability"}
          </Link>
        )}
        <Link href="/shore-excursions/soller-valldemossa/" className="btn-secondary">
          Back to the excursion
        </Link>
      </div>
    </div>
  );
}

function PinIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0 text-gray-700" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z" />
      <circle cx="12" cy="11" r="1.6" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="8" />
      <path d="M8.5 12.2 11 14.5 15.5 9.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PartyField({
  label,
  hint,
  value,
  min,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 text-sm text-gray-900">
      <span>
        {label}
        <span className="mt-0.5 block text-gray-500">{hint}</span>
      </span>
      <select
        className="rounded-xl border border-gray-200 bg-white px-3 py-2"
        value={value}
        onChange={(event) => onChange(Math.min(8, Math.max(min, Number(event.target.value) || min)))}
      >
        {Array.from({ length: 9 - min }, (_, index) => min + index).map((count) => (
          <option key={count} value={count}>{count}</option>
        ))}
      </select>
    </label>
  );
}
