/**
 * Bookings module response DTOs (BACKEND_ARCHITECTURE.md Ch.9).
 */

import { isBookingPaymentRequired } from '../../../core/domain/bookingPaymentRequirement.js';
import { resolveBookingMode } from '../../../core/domain/hourlyStay.js';
import { Money } from '../../../core/domain/money.js';
import { PREORDER_PAYMENT } from '../../../core/domain/restaurantPreorder.js';
import { CATALOG_SETTLEMENT } from '../../../core/domain/listingCatalog.js';

/**
 * Restaurant menu pre-order (docs/BOOKING_WIDGET_REBUILD.md §5): the
 * booking-time snapshot of every pre-ordered dish — its title, section and
 * price as the customer accepted them, never re-read from today's menu.
 * `null` for a reservation without a pre-order and for every other item.
 * Paid at the restaurant: the subtotal is never part of the booking total.
 */
function toMenuPreorderResponse(lines = []) {
  if (lines.length === 0) return null;
  const { currencyCode } = lines[0];
  const priced = lines.map((line) => {
    const unitPrice = Money.fromDecimalString(
      line.unitPriceAmount,
      currencyCode,
    );
    return { line, lineTotal: unitPrice.multiply(line.quantity) };
  });
  const subtotal = priced.reduce(
    (sum, { lineTotal }) => sum.add(lineTotal),
    Money.zero(currencyCode),
  );
  return {
    lines: priced.map(({ line, lineTotal }) => ({
      menu_item_id: line.menuItemId,
      title: line.title,
      section_title: line.sectionTitle,
      language_code: line.languageCode,
      quantity: line.quantity,
      unit_price_amount: line.unitPriceAmount,
      line_total_amount: lineTotal.toDecimalString(),
    })),
    subtotal_amount: subtotal.toDecimalString(),
    currency: currencyCode,
    payment: PREORDER_PAYMENT.PAY_AT_VENUE,
  };
}

/**
 * Phase B5: the booking-time snapshot of every optional extra requested
 * with this item — exactly as accepted (title, basis, multiplier, line
 * total), never re-read from today's catalog. Requested, settled at the
 * venue and subject to partner confirmation: never part of the booking
 * total, never a payment. `null` when the item has none.
 */
function toExtrasResponse(lines = []) {
  if (lines.length === 0) return null;
  const { currencyCode } = lines[0];
  const subtotal = lines.reduce(
    (sum, line) =>
      sum.add(Money.fromDecimalString(line.lineTotalAmount, currencyCode)),
    Money.zero(currencyCode),
  );
  return {
    lines: lines.map((line) => ({
      catalog_item_id: line.catalogItemId,
      offering_type: line.offeringType,
      title: line.title,
      section_title: line.sectionTitle,
      language_code: line.languageCode,
      pricing_basis: line.pricingBasis,
      quantity: line.quantity,
      multiplier: line.multiplier,
      unit_price_amount: line.unitPriceAmount,
      line_total_amount: line.lineTotalAmount,
    })),
    subtotal_amount: subtotal.toDecimalString(),
    currency: currencyCode,
    payment: CATALOG_SETTLEMENT.PAY_AT_VENUE,
  };
}

function toBookingItemResponse(item) {
  return {
    id: item.id,
    bookable_unit_id: item.bookableUnitId,
    // P2.2B: live-joined from `bookable_units`/`bookable_unit_types`
    // (`mysqlBookingRepository.js#findItemsForBooking`) — lets customer,
    // partner, and admin consumers of this same shape all identify which
    // room/unit type was actually booked, without a second round-trip to
    // `GET /availability/:listingId/units`. No booking-time snapshot: a
    // unit later renamed by its partner will show its CURRENT label here,
    // not what it was called at booking time (see P2.2B implementation
    // report — deliberately deferred, no migration in this slice).
    unit_label: item.unitLabel ?? null,
    bookable_unit_type: item.bookableUnitTypeCode ?? null,
    date_from: item.dateFrom,
    date_to: item.dateTo,
    // Sprint A (Time-Aware Booking Foundation): snapshotted at
    // booking-creation time from the selected unit's `time_slot_start`/
    // `time_slot_end` (`bookingService.js#resolveItem`) — `null` for every
    // non-time-slot unit type and every booking created before this
    // capability existed. Same one shape read by customer, partner, and
    // admin (this DTO is shared across all three, see file header).
    start_time: item.startTime ?? null,
    end_time: item.endTime ?? null,
    // Sprint B (Car Rental Pickup/Return Interval): same shared shape,
    // present only for a VEHICLE booking. `null` everywhere else.
    pickup_location: item.pickupLocation ?? null,
    return_location: item.returnLocation ?? null,
    quantity: item.quantity,
    // Step L6.2H2B: a restaurant reservation's party size (shared by the
    // customer, Partner and admin views). `null` when not recorded — every
    // non-restaurant item and every booking from before it was stored.
    guest_count: item.guestCount ?? null,
    // Step L6.3B: NIGHTLY / HOURLY for a lodging item, null otherwise. An
    // HOURLY item's date_from = date_to (the stay date) and start_time/
    // end_time are its booked hours.
    booking_mode: resolveBookingMode(
      item.bookableUnitTypeCode,
      item.bookingMode,
    ),
    unit_price_amount: item.unitPriceAmount,
    guests: (item.guests ?? []).map((guest) => ({
      id: guest.id,
      full_name: guest.fullName,
      document_number: guest.documentNumber,
    })),
    menu_preorder: toMenuPreorderResponse(item.menuSelections),
    extras: toExtrasResponse(item.catalogSelections),
  };
}

function toCustomerDisplayName({ customerFirstName, customerLastName }) {
  return (
    [customerFirstName, customerLastName].filter(Boolean).join(' ') || undefined
  );
}

/**
 * The booked place as a customer recognises it. `listing_is_public` tells
 * whether its page can still be opened: the booking outlives the listing.
 */
function toListingPreviewResponse(booking) {
  return {
    listing_type: booking.listingTypeCode,
    listing_slug: booking.listingSlug,
    listing_cover_url: booking.listingCoverUrl,
    listing_is_public: booking.listingIsPublic,
  };
}

export function toBookingResponse(booking) {
  return {
    id: booking.id,
    booking_reference: booking.bookingReference,
    customer_user_id: booking.customerUserId,
    partner_id: booking.partnerId,
    // Resolved via `partnerService.getOwnerUserId` (see
    // `bookingService.js`'s `#hydrate`) — the user id a customer's
    // "Message partner" entry point sends as `participantUserIds` to
    // `POST /messaging/conversations`. `null` for a partner with no
    // owner_user_id set (a real, if rare, data gap) rather than a
    // fabricated id. Additive to the single-booking shape only, never
    // the list summary (`toBookingSummaryResponse`) — no per-row N+1.
    partner_owner_user_id: booking.partnerOwnerUserId ?? null,
    listing_id: booking.listingId,
    // Step L6.2H3B: names a departure's people count in booking views.
    listing_category_slug: booking.listingCategorySlug ?? null,
    booking_type: booking.bookingTypeCode,
    status: booking.statusCode,
    customer_notes: booking.customerNotes,
    guest_contact_snapshot: booking.guestContactSnapshot,
    currency: booking.currencyCode,
    subtotal_amount: booking.subtotalAmount,
    fees_amount: booking.feesAmount,
    discount_amount: booking.discountAmount,
    total_amount: booking.totalAmount,
    // Pass 8 (Multi-Currency / CBA FX Pricing) — the immutable FX display
    // snapshot taken at booking creation (see migration 0047). All five
    // are `null` for a booking with no display currency on record — the
    // frontend then shows `total_amount`/`currency` (AMD) as-is, the same
    // as it always has. Never recomputed after creation, regardless of
    // any later CBA rate change (brief §26).
    display_currency: booking.displayCurrencyCode ?? null,
    fx_amd_per_unit: booking.fxAmdPerUnit ?? null,
    fx_effective_at: booking.fxEffectiveAt ?? null,
    display_subtotal_amount: booking.displaySubtotalAmount ?? null,
    display_total_amount: booking.displayTotalAmount ?? null,
    payment_method: booking.paymentMethod,
    payment_status: booking.paymentStatusCode,
    // Step L6.2H2B: server-computed — whether a platform payment may ever be
    // started for this booking (never for a restaurant reservation or a
    // zero total). The frontend never decides this itself.
    payment_required: isBookingPaymentRequired(booking),
    requested_at: booking.requestedAt,
    confirmed_at: booking.confirmedAt,
    rejected_at: booking.rejectedAt,
    cancelled_at: booking.cancelledAt,
    completed_at: booking.completedAt,
    cancellation_reason: booking.cancellationReason,
    refund_status: booking.refundStatus,
    created_at: booking.createdAt,
    updated_at: booking.updatedAt,
    customer_display_name: toCustomerDisplayName(booking),
    partner_display_name: booking.partnerDisplayName ?? undefined,
    listing_title: booking.listingTitle ?? undefined,
    ...toListingPreviewResponse(booking),
    // Until when the company can answer; `null` once it did.
    answer_by: booking.answerBy,
    items: (booking.items ?? []).map(toBookingItemResponse),
  };
}

export function toBookingSummaryResponse(booking) {
  return {
    id: booking.id,
    booking_reference: booking.bookingReference,
    // Stage 11.4 (Admin Platform — Booking Operations): additive —
    // `toBookingResponse` (the single-booking shape) always had these;
    // the admin bookings list needs them too, to link each row to the
    // customer/partner's own admin detail page (Stages 11.1/11.2).
    customer_user_id: booking.customerUserId,
    partner_id: booking.partnerId,
    listing_id: booking.listingId,
    booking_type: booking.bookingTypeCode,
    status: booking.statusCode,
    currency: booking.currencyCode,
    total_amount: booking.totalAmount,
    // Pass 8 — same immutable FX display snapshot `toBookingResponse`
    // carries (see its own comment); the "My Trips"/admin list needs it
    // too, so a booking shows the same currency there as on its own
    // detail page.
    display_currency: booking.displayCurrencyCode ?? null,
    display_total_amount: booking.displayTotalAmount ?? null,
    requested_at: booking.requestedAt,
    // Admin Sprint 4: only present when the repository was asked for
    // `includeNames` (a company's and the admin's lists) — `undefined` on
    // a customer's own list, same additive reasoning as the rest of this
    // function's Stage 11.4 fields.
    customer_display_name: toCustomerDisplayName(booking),
    partner_display_name: booking.partnerDisplayName ?? undefined,
    listing_title: booking.listingTitle ?? undefined,
    // Phase 8 (Auth / User Dashboard): earliest date_from / latest date_to
    // across the booking's items — added additively so the dashboard can
    // tell an upcoming trip apart from history without fetching each
    // booking's full item detail. Null for a booking with no items yet
    // (shouldn't happen post-creation, but the LEFT JOIN makes it possible
    // in principle).
    date_from: booking.tripDateFrom ?? null,
    date_to: booking.tripDateTo ?? null,
    // Only in a customer's own list.
    ...toListingPreviewResponse(booking),
    listing_category_slug: booking.listingCategorySlug ?? undefined,
    ...booking.trip,
  };
}

/** Stage 11.4: one `booking_status_history` row. */
export function toBookingStatusHistoryResponse(entry) {
  return {
    id: entry.id,
    from_status: entry.from_status_code,
    to_status: entry.to_status_code,
    changed_by: entry.changed_by,
    changed_at: entry.created_at,
  };
}
