/**
 * AdminService — the Admin dashboard: what needs attention, what happened
 * in a period, and how much there is in total.
 *
 * Everyone in the admin area may open the dashboard, but each number on it
 * belongs to a section with its own permission. A subject the viewer's role
 * cannot open is not read and comes back as `null`, never as zero.
 *
 * Per-entity admin actions (suspend a user, verify a partner, moderate a
 * listing) belong in their own modules (BACKEND_ARCHITECTURE.md §4).
 */

import {
  listDays,
  resolveDashboardPeriod,
} from '../../../core/domain/dashboardPeriod.js';

// The permission of the section each subject opens; any one is enough.
const SUBJECT_PERMISSIONS = Object.freeze({
  users: ['user.list'],
  partners: ['partner.verify', 'partner.moderate'],
  listings: ['listing.moderate'],
  bookings: ['booking.view_all'],
  reviews: ['review.moderate'],
  inquiries: ['contact.manage'],
  promotions: ['promotion.mark_paid'],
  inventory: ['inventory.view_all'],
  activity: ['audit.view'],
});

/** The database returns only days that have rows; a chart needs them all. */
function fillDays(series, { from, to }) {
  const totals = new Map(series.map(({ day, total }) => [day, total]));
  return listDays(from, to).map((day) => ({
    day,
    total: totals.get(day) ?? 0,
  }));
}

export class AdminService {
  #adminRepository;

  #permissionResolver;

  constructor({ adminRepository, permissionResolver }) {
    this.#adminRepository = adminRepository;
    this.#permissionResolver = permissionResolver;
  }

  /**
   * @param {{roles: string[]}} principal
   * @param {{range?: string, from?: string, to?: string}} request
   */
  async getDashboard(principal, request = {}) {
    const [permissions, today] = await Promise.all([
      this.#permissionResolver.resolvePermissions(principal.roles),
      this.#adminRepository.readToday(),
    ]);
    const period = resolveDashboardPeriod(request, today);
    const read = (subject, load) =>
      SUBJECT_PERMISSIONS[subject].some((key) => permissions.has(key))
        ? load()
        : null;

    const repository = this.#adminRepository;
    const [
      users,
      partners,
      listings,
      bookings,
      reviews,
      inquiries,
      promotions,
      inventory,
      recentActivity,
    ] = await Promise.all([
      read('users', () => repository.getUserStats(period)),
      read('partners', () => repository.getPartnerStats(period)),
      read('listings', () => repository.getListingStats(period)),
      read('bookings', () => repository.getBookingStats(period)),
      read('reviews', () => repository.getReviewStats(period)),
      read('inquiries', () => repository.getInquiryStats(period)),
      read('promotions', () => repository.getPromotionStats()),
      read('inventory', () => repository.getInventoryStats()),
      read('activity', () => repository.getRecentActivity()),
    ]);

    return {
      period,
      users: users && { ...users, byDay: fillDays(users.byDay, period) },
      partners,
      listings,
      bookings: bookings && {
        ...bookings,
        byDay: fillDays(bookings.byDay, period),
      },
      reviews,
      inquiries,
      promotions,
      inventory,
      recentActivity,
    };
  }
}

export default AdminService;
