import { describe, test, expect } from '@jest/globals';
import {
  countDays,
  listDays,
  resolveDashboardPeriod,
  shiftDay,
} from '../../../../src/core/domain/dashboardPeriod.js';

const TODAY = '2026-03-02';

describe('dashboardPeriod', () => {
  test('moves across month and leap-year ends', () => {
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDay('2028-02-28', 1)).toBe('2028-02-29');
  });

  test('counts and lists both ends of a period', () => {
    expect(countDays('2026-02-27', '2026-03-02')).toBe(4);
    expect(listDays('2026-02-27', '2026-03-02')).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
      '2026-03-02',
    ]);
  });

  test.each([
    ['today', '2026-03-02', '2026-03-01', '2026-03-01'],
    ['7d', '2026-02-24', '2026-02-17', '2026-02-23'],
    ['30d', '2026-02-01', '2026-01-02', '2026-01-31'],
    ['90d', '2025-12-03', '2025-09-04', '2025-12-02'],
  ])(
    '%s ends today and is compared with as many days before it',
    (range, from, previousFrom, previousTo) => {
      const period = resolveDashboardPeriod({ range }, TODAY);
      expect(period).toEqual({
        range,
        from,
        to: TODAY,
        previousFrom,
        previousTo,
      });
      expect(countDays(previousFrom, previousTo)).toBe(countDays(from, TODAY));
    },
  );

  test('covers the last 30 days when no range is asked for', () => {
    expect(resolveDashboardPeriod({}, TODAY).range).toBe('30d');
  });

  test('uses the given days for a custom period', () => {
    expect(
      resolveDashboardPeriod(
        { range: 'custom', from: '2026-01-10', to: '2026-01-19' },
        TODAY,
      ),
    ).toEqual({
      range: 'custom',
      from: '2026-01-10',
      to: '2026-01-19',
      previousFrom: '2025-12-31',
      previousTo: '2026-01-09',
    });
  });
});
