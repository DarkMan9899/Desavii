/**
 * Managers module response DTOs (Sprint F).
 */

import { companyStanding } from '../../../core/domain/companyStanding.js';
import { toBookingRowResponse } from '../../partners/dto/partnerDashboardDto.js';

export function toManagerSummaryResponse(row) {
  return {
    user_id: row.user_id,
    first_name: row.first_name,
    last_name: row.last_name,
    email: row.email,
    created_at: row.created_at,
    assigned_company_count: Number(row.assigned_company_count ?? 0),
  };
}

export function toAssignmentResponse(row) {
  return {
    id: row.id,
    partner_id: row.partner_id,
    display_name: row.display_name,
    slug: row.slug,
    logo_url: row.logo_url ?? null,
    verification_status: row.verification_status_code,
    standing: companyStanding({
      verificationStatusCode: row.verification_status_code,
      moderationStatusCode: row.moderation_status_code,
    }),
    assigned_at: row.assigned_at,
  };
}

const sumOf = (companies, read) =>
  companies.reduce((sum, company) => sum + read(company), 0);

/**
 * Response of `GET /managers/mine/dashboard`: today in every company
 * assigned to the Manager. `counts` add them up; `pending` names the
 * requests that have waited longest, whatever company they are for.
 */
export function toMyDashboardResponse({
  today,
  pending,
  companies,
  assignments,
  listingsCreatedCount,
}) {
  const assignmentOf = new Map(assignments.map((row) => [row.partner_id, row]));
  return {
    today,
    counts: {
      companies: companies.length,
      pending_requests: pending.total,
      bookings_today: sumOf(companies, ({ bookings }) => bookings.today),
      upcoming_bookings: sumOf(companies, ({ bookings }) => bookings.upcoming),
      listings_need_attention: sumOf(
        companies,
        ({ listings }) => listings.attention,
      ),
      units: sumOf(companies, ({ availability }) => availability.units),
      units_unavailable_today: sumOf(
        companies,
        ({ availability }) => availability.unavailable,
      ),
    },
    listings_created_count: listingsCreatedCount,
    pending: {
      total: pending.total,
      items: pending.rows.map((row) => ({
        ...toBookingRowResponse(row),
        partner_id: row.partnerId,
        company_name: assignmentOf.get(row.partnerId).display_name,
      })),
    },
    companies: companies.map(
      ({ partnerId, bookings, listings, availability }) => ({
        ...toAssignmentResponse(assignmentOf.get(partnerId)),
        bookings: {
          pending: bookings.pending,
          answer_by: bookings.answerBy,
          today: bookings.today,
          upcoming: bookings.upcoming,
        },
        listings: {
          by_status: listings.byStatus,
          need_attention: listings.attention,
        },
        availability: {
          units: availability.units,
          unavailable_today: availability.unavailable,
        },
      }),
    ),
  };
}

export function toManagerDetailResponse({
  manager,
  assignments,
  bookingCount,
  listingsCreatedCount,
}) {
  return {
    manager: {
      user_id: manager.user_id,
      first_name: manager.first_name,
      last_name: manager.last_name,
      email: manager.email,
      created_at: manager.created_at,
    },
    assignments: assignments.map(toAssignmentResponse),
    dashboard: {
      counts: { companies: assignments.length, bookings: bookingCount },
    },
    listings_created_count: listingsCreatedCount,
  };
}

export function toAnalyticsResponse(analytics) {
  return {
    total: analytics.total,
    by_company: analytics.byCompany.map((row) => ({
      partner_id: row.partnerId,
      display_name: row.displayName,
      booking_count: row.total,
      accepted_booking_count: row.accepted,
    })),
    bookings_by_status: analytics.bookingsByStatus.map((row) => ({
      status_code: row.statusCode,
      total: row.total,
    })),
    by_listing: analytics.byListing.map((row) => ({
      listing_id: row.listingId,
      partner_id: row.partnerId,
      title: row.title,
      booking_count: row.bookingCount,
    })),
    booking_value_by_currency: analytics.bookingValueByCurrency.map((row) => ({
      currency_code: row.currencyCode,
      total: row.total,
      average: row.average,
      sample_size: row.sampleSize,
    })),
  };
}
