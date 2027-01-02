import { describe, expect, test } from 'vitest';
import sectionStart from './sectionStart.js';

describe('sectionStart', () => {
  test.each([
    ['/hy/partner', '/hy/partner'],
    ['/en/partner/bookings', '/en/partner/bookings'],
    ['/en/partner/ai/usage', '/en/partner/ai/usage'],
    ['/en/partner/bookings/155', '/en/partner/bookings'],
    ['/en/partner/listings/7/rooms', '/en/partner/listings'],
    ['/en/partner/listings/new', '/en/partner/listings'],
    ['/ru/partner/analytics/listings/7', '/ru/partner/analytics'],
    ['/en/partner/messages/12', '/en/partner/messages'],
  ])('%s → %s', (from, to) => {
    expect(sectionStart(from)).toBe(to);
  });
});
