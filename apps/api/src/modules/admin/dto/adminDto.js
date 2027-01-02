/**
 * Admin module DTOs — response shaping only (BACKEND_ARCHITECTURE.md Ch.9).
 *
 * A value the viewer's role may not see is `null`. `counts` and
 * `pending_actions` describe the marketplace now; everything under `period`
 * and the series describe the chosen days, `previous` the same number of
 * days before them.
 *
 * `booking_value_by_currency` is deliberately never collapsed into a single
 * "revenue" number: the real `payments` module exists (Stripe-capable,
 * with refunds/ledger) but is paused platform-wide via `PAYMENTS_ENABLED`
 * (a boot-time env constant, no admin-editable path — see
 * `paymentService.js#assertPaymentsEnabled`) — this is the listed value
 * of Confirmed/Completed bookings, not money that has actually changed
 * hands, and the frontend labels it "Booking Value" accordingly.
 */

export function toDashboardResponse({
  period,
  users,
  partners,
  listings,
  bookings,
  reviews,
  inquiries,
  promotions,
  inventory,
  recentActivity,
}) {
  return {
    range: {
      key: period.range,
      from: period.from,
      to: period.to,
      previous_from: period.previousFrom,
      previous_to: period.previousTo,
    },
    counts: {
      users: users?.total ?? null,
      partners: partners?.total ?? null,
      active_partners: partners?.active ?? null,
      listings: listings?.total ?? null,
      published_listings: listings?.published ?? null,
      bookings: bookings?.total ?? null,
      completed_bookings: bookings?.completed ?? null,
      reviews: reviews?.total ?? null,
    },
    pending_actions: {
      pending_partners: partners?.pending ?? null,
      pending_listings: listings?.pending ?? null,
      pending_bookings: bookings?.pending ?? null,
      refund_reviews: bookings?.refundReviews ?? null,
      pending_reviews: reviews?.pending ?? null,
      new_inquiries: inquiries?.pending ?? null,
      requested_promotions: promotions?.requested ?? null,
      paid_promotions: promotions?.paid ?? null,
      failing_connections: inventory?.failingConnections ?? null,
      open_conflicts: inventory?.openConflicts ?? null,
    },
    period: {
      users: users?.created ?? null,
      partners: partners?.created ?? null,
      listings: listings?.created ?? null,
      bookings: bookings?.created ?? null,
      reviews: reviews?.created ?? null,
      review_reports: reviews?.reports ?? null,
      inquiries: inquiries?.created ?? null,
    },
    users_by_day: users?.byDay ?? null,
    bookings_by_day: bookings?.byDay ?? null,
    bookings_by_status: bookings?.byStatus ?? null,
    booking_value_by_currency:
      bookings?.valueByCurrency.map((entry) => ({
        currency_code: entry.currencyCode,
        total: entry.total,
      })) ?? null,
    recent_activity:
      recentActivity?.map((entry) => ({
        id: entry.id,
        action: entry.action,
        target_type: entry.targetType,
        target_id: entry.targetId,
        created_at: entry.createdAt,
        actor_name: entry.actorName,
      })) ?? null,
  };
}

export default toDashboardResponse;
