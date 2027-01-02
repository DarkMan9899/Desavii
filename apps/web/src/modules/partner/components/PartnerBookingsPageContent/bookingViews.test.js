import { describe, expect, test } from 'vitest';
import { activeBookingView, bookingViews } from './bookingViews.js';

const views = bookingViews('2026-12-28');
const NOTHING = { keyword: '', status: '', from: '', to: '', sort: 'newest' };

describe('bookingViews', () => {
  test('today is one day; the next days start tomorrow and cross the year', () => {
    expect(views.find(({ id }) => id === 'today').filters).toEqual({
      status: 'CONFIRMED',
      from: '2026-12-28',
      to: '2026-12-28',
    });
    expect(views.find(({ id }) => id === 'nextDays').filters).toEqual({
      status: 'CONFIRMED',
      from: '2026-12-29',
      to: '2027-01-04',
    });
  });

  test('the active view is the one with exactly the chosen filters, in any order', () => {
    expect(activeBookingView(views, NOTHING)).toBe('all');
    expect(
      activeBookingView(views, {
        ...NOTHING,
        status: 'PENDING_VENDOR',
        sort: 'oldest',
      }),
    ).toBe('requests');
  });

  test('one more filter is no longer that view', () => {
    expect(
      activeBookingView(views, {
        ...NOTHING,
        status: 'PENDING_VENDOR',
        keyword: 'Anna',
      }),
    ).toBeUndefined();
  });
});
