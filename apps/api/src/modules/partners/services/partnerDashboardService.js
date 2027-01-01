/**
 * PartnerDashboardService — one company's working day: requests waiting for
 * an answer, today's and the next bookings, listings that need attention,
 * and what happened in a chosen period.
 *
 * Any role in the company may open it. A subject the viewer's role cannot
 * open is not read and comes back as `null`, never as zero.
 *
 * `getCompaniesOverview` is the same day across several companies, for the
 * people the platform assigned to them (`managers` module).
 */

import { resolveAnswerDeadline } from '../../../core/domain/bookingAnswerDeadline.js';
import {
  listDays,
  resolveDashboardPeriod,
} from '../../../core/domain/dashboardPeriod.js';
import {
  PARTNER_CAPABILITIES,
  companyRoleHasCapability,
} from '../../../core/domain/partnerCapabilities.js';
import {
  assertPartnerCapability,
  resolveCompanyRole,
} from '../authorization/partnerAuthorization.js';

const NO_BOOKINGS = Object.freeze({ pending: 0, today: 0, upcoming: 0 });
const NO_LISTINGS = Object.freeze({ byStatus: {}, attention: 0 });
const NO_UNITS = Object.freeze({ units: 0, unavailable: 0 });

export class PartnerDashboardService {
  #dashboardRepository;

  #answerWithinHours;

  /**
   * @param {{dashboardRepository: object, answerWithinHours: number}} deps
   *   `answerWithinHours` - how long a request waits before it expires.
   */
  constructor({ dashboardRepository, answerWithinHours }) {
    this.#dashboardRepository = dashboardRepository;
    this.#answerWithinHours = answerWithinHours;
  }

  /**
   * @param {object} principal
   * @param {number} partnerId
   * @param {{range?: string, from?: string, to?: string}} request
   * @param {string|null} languageCode - for the titles of listings
   */
  async getDashboard(principal, partnerId, request, languageCode) {
    await assertPartnerCapability(
      principal,
      partnerId,
      PARTNER_CAPABILITIES.VIEW_BOOKINGS,
    );
    const [companyRole, today] = await Promise.all([
      resolveCompanyRole(principal, partnerId),
      this.#dashboardRepository.readToday(),
    ]);
    const period = resolveDashboardPeriod(request, today);
    const read = (capability, load) =>
      companyRoleHasCapability(companyRole, capability) ? load() : null;

    const repository = this.#dashboardRepository;
    const [pending, onToday, upcoming, activity, listings, availability] =
      await Promise.all([
        repository.getPendingBookings(partnerId, { languageCode }),
        repository.getBookingsOn(partnerId, { today, languageCode }),
        repository.getUpcomingBookings(partnerId, { today, languageCode }),
        repository.getBookingActivity(partnerId, period),
        read(PARTNER_CAPABILITIES.MANAGE_LISTINGS, () =>
          repository.getListingStats(partnerId, { languageCode }),
        ),
        read(PARTNER_CAPABILITIES.VIEW_AVAILABILITY, () =>
          repository.getAvailabilityOn(partnerId, today),
        ),
      ]);

    const receivedByDay = new Map(
      activity.byDay.map(({ day, total }) => [day, total]),
    );
    return {
      today,
      period,
      bookings: {
        pending: { ...pending, rows: pending.rows.map(this.#withDeadline) },
        today: onToday,
        upcoming,
        activity: {
          ...activity,
          byDay: listDays(period.from, period.to).map((day) => ({
            day,
            total: receivedByDay.get(day) ?? 0,
          })),
        },
      },
      listings,
      availability,
    };
  }

  /**
   * Where each of these companies stands today, and the requests that have
   * waited longest in any of them.
   *
   * Who may see it is the caller's to establish: every id must be a company
   * whose bookings, listings and availability the reader may view.
   *
   * @param {number[]} partnerIds
   * @param {string|null} languageCode - for the titles of listings
   */
  async getCompaniesOverview(partnerIds, languageCode) {
    const repository = this.#dashboardRepository;
    const today = await repository.readToday();
    if (partnerIds.length === 0) {
      return { today, pending: { total: 0, rows: [] }, companies: [] };
    }
    const [pending, bookings, listings, availability] = await Promise.all([
      repository.getPendingBookings(partnerIds, { languageCode }),
      repository.summarizeBookings(partnerIds, today),
      repository.summarizeListings(partnerIds),
      repository.summarizeAvailability(partnerIds, today),
    ]);
    return {
      today,
      pending: { ...pending, rows: pending.rows.map(this.#withDeadline) },
      companies: partnerIds.map((partnerId) => {
        const { oldestRequestAt = null, ...counts } =
          bookings.get(partnerId) ?? NO_BOOKINGS;
        return {
          partnerId,
          bookings: {
            ...counts,
            answerBy:
              oldestRequestAt &&
              resolveAnswerDeadline(oldestRequestAt, this.#answerWithinHours),
          },
          listings: listings.get(partnerId) ?? NO_LISTINGS,
          availability: availability.get(partnerId) ?? NO_UNITS,
        };
      }),
    };
  }

  /** A request without an answer expires by itself at this moment. */
  #withDeadline = (booking) => ({
    ...booking,
    answerBy: resolveAnswerDeadline(
      booking.requestedAt,
      this.#answerWithinHours,
    ),
  });
}

export default PartnerDashboardService;
