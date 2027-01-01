import { describe, test, expect } from 'vitest';
import formatStay from './formatStay.js';

const day = (value) => `<${value}>`;

describe('formatStay', () => {
  test('names both ends of a period, without an hour', () => {
    expect(
      formatStay(
        { date_from: '2026-08-01', date_to: '2026-08-03', start_time: '14:00' },
        day,
      ),
    ).toBe('<2026-08-01> – <2026-08-03>');
  });

  test('names one day once, with the hour when there is one', () => {
    const oneDay = { date_from: '2026-08-01', date_to: '2026-08-01' };
    expect(formatStay(oneDay, day)).toBe('<2026-08-01>');
    expect(formatStay({ ...oneDay, start_time: '19:30:00' }, day)).toBe(
      '<2026-08-01>, 19:30',
    );
  });

  test('says so when a booking has no dates', () => {
    expect(formatStay({ date_from: null, date_to: null }, day)).toBe('—');
  });
});
