import { describe, test, expect, jest } from '@jest/globals';
import { AdminService } from '../../../../src/modules/admin/services/adminService.js';

const PRINCIPAL = { userId: 1, roles: ['ADMIN'] };
const COMPARISON = { current: 2, previous: 1 };

const LOADERS = {
  users: 'getUserStats',
  partners: 'getPartnerStats',
  listings: 'getListingStats',
  bookings: 'getBookingStats',
  reviews: 'getReviewStats',
  inquiries: 'getInquiryStats',
  promotions: 'getPromotionStats',
  inventory: 'getInventoryStats',
  recentActivity: 'getRecentActivity',
};

function createService(permissions) {
  const repository = {
    readToday: jest.fn().mockResolvedValue('2026-03-02'),
    getUserStats: jest.fn().mockResolvedValue({
      total: 5,
      created: COMPARISON,
      byDay: [{ day: '2026-03-01', total: 2 }],
    }),
    getBookingStats: jest.fn().mockResolvedValue({
      total: 3,
      created: COMPARISON,
      byDay: [],
    }),
  };
  Object.values(LOADERS).forEach((name) => {
    repository[name] ??= jest.fn().mockResolvedValue({ total: 1 });
  });
  const permissionResolver = {
    resolvePermissions: jest.fn().mockResolvedValue(new Set(permissions)),
  };
  return {
    repository,
    service: new AdminService({
      adminRepository: repository,
      permissionResolver,
    }),
  };
}

describe('AdminService.getDashboard', () => {
  test.each([
    ['user.list', ['users']],
    ['partner.verify', ['partners']],
    ['partner.moderate', ['partners']],
    ['listing.moderate', ['listings']],
    ['booking.view_all', ['bookings']],
    ['review.moderate', ['reviews']],
    ['contact.manage', ['inquiries']],
    ['promotion.mark_paid', ['promotions']],
    ['inventory.view_all', ['inventory']],
    ['audit.view', ['recentActivity']],
    ['unrelated.permission', []],
  ])(
    '%s reads only what it opens; the rest is null and never queried',
    async (permission, visible) => {
      const { service, repository } = createService([permission]);

      const dashboard = await service.getDashboard(PRINCIPAL);

      Object.entries(LOADERS).forEach(([subject, loader]) => {
        const isVisible = visible.includes(subject);
        expect(dashboard[subject] === null).toBe(!isVisible);
        expect(repository[loader]).toHaveBeenCalledTimes(isVisible ? 1 : 0);
      });
    },
  );

  test('gives every day of the period a value, zero when nothing happened', async () => {
    const { service, repository } = createService([
      'user.list',
      'booking.view_all',
    ]);

    const dashboard = await service.getDashboard(PRINCIPAL, {
      range: 'custom',
      from: '2026-02-28',
      to: '2026-03-02',
    });

    expect(repository.getUserStats).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2026-02-28', to: '2026-03-02' }),
    );
    expect(dashboard.users.byDay).toEqual([
      { day: '2026-02-28', total: 0 },
      { day: '2026-03-01', total: 2 },
      { day: '2026-03-02', total: 0 },
    ]);
    expect(dashboard.bookings.byDay).toHaveLength(3);
  });
});
