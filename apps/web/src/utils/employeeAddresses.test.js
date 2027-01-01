import { describe, expect, test } from 'vitest';
import { toEmployeeAddress } from './employeeAddresses.js';

describe('toEmployeeAddress', () => {
  test.each([
    ['/en/partner', '/en/employee'],
    ['/en/partner/', '/en/employee'],
    ['/en/partner?range=7d', '/en/employee?range=7d'],
    [
      '/hy/partner/bookings?status=CONFIRMED#top',
      '/hy/employee/bookings?status=CONFIRMED#top',
    ],
    ['/hy/partner/bookings/7', '/hy/employee/bookings/7'],
    ['/ru/partner/calendar?listingId=3', '/ru/employee/calendar?listingId=3'],
    ['/ru/partner/listings/3', '/ru/employee/listings/3'],
    ['/en/partner/messages/9', '/en/employee/messages/9'],
    ['/en/partner/notifications', '/en/employee/notifications'],
    ['/en/partner/profile', '/en/employee/company'],
    ['/en/partner/staff', '/en/employee/company'],
  ])('%s is now %s', (before, now) => {
    expect(toEmployeeAddress(before)).toBe(now);
  });

  test.each([
    '/en/partner/apply',
    '/en/partner/register',
    '/en/partner/invitations/abc123',
    '/en/partner/analytics',
    '/en/partner/connections',
    '/en/partner/ai/usage',
    '/en/partner/listings/new',
    '/en/partner/listings/7/edit',
    '/en/partner/constructor',
    '/en/partners',
    '/en/manager/bookings/7',
    '/en',
  ])('%s has none', (path) => {
    expect(toEmployeeAddress(path)).toBeNull();
  });
});
