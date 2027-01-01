import { describe, test, expect } from 'vitest';
import { resolveDashboardRequest } from './dashboardPeriod.js';

const custom = (from, to) =>
  resolveDashboardRequest({ range: 'custom', from, to });
const USUAL = { request: { range: '30d' }, isTooLong: false };

describe('resolveDashboardRequest', () => {
  test('a usual range is asked about as it is; an unknown one is not', () => {
    expect(
      resolveDashboardRequest({ range: '7d', from: '', to: '' }).request,
    ).toEqual({ range: '7d' });
    expect(
      resolveDashboardRequest({ range: 'forever', from: '', to: '' }),
    ).toEqual(USUAL);
  });

  test('custom dates go out once both are there and in order', () => {
    expect(custom('2026-03-01', '2026-03-01').request).toEqual({
      range: 'custom',
      from: '2026-03-01',
      to: '2026-03-01',
    });
    expect(custom('2026-03-01', '')).toEqual(USUAL);
    expect(custom('2026-03-02', '2026-03-01')).toEqual(USUAL);
    expect(custom('soon', '2026-03-01')).toEqual(USUAL);
  });

  test('a period of more than 366 days is refused before it is sent', () => {
    expect(custom('2025-01-01', '2026-01-01').isTooLong).toBe(false);
    expect(custom('2025-01-01', '2026-01-02')).toEqual({
      request: { range: '30d' },
      isTooLong: true,
    });
  });
});
