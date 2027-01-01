import { describe, expect, test } from 'vitest';
import { buildHourAxis, placeOnAxis } from './hourAxis.js';

const unit = (start, end) => ({ time_slot_start: start, time_slot_end: end });

describe('hourAxis', () => {
  test('runs from an hour before the first start to an hour after the last end', () => {
    const axis = buildHourAxis([
      unit('09:30:00', '14:30:00'),
      unit('16:00:00', '18:00:00'),
    ]);
    expect(axis).toMatchObject({ first: 8, count: 11 });
    expect(axis.labels[0]).toBe('08:00');
    expect(axis.labels.at(-1)).toBe('18:00');
  });

  test('never leaves the day, and shows a departure before dawn where it is', () => {
    const early = unit('00:30:00', '05:00:00');
    const axis = buildHourAxis([early, unit('20:00:00', '23:30:00')]);
    expect(axis).toMatchObject({ first: 0, count: 24 });
    expect(placeOnAxis(early, axis).top).toBeCloseTo(0.5 / 24);
  });

  test('a departure that ends after midnight fills the day it starts on', () => {
    const night = unit('22:00:00', '02:00:00');
    const axis = buildHourAxis([night]);
    expect(axis).toMatchObject({ first: 21, count: 3 });
    const { top, height } = placeOnAxis(night, axis);
    expect(top + height).toBeCloseTo(1);
  });

  test('a short departure keeps room for its text', () => {
    const short = unit('10:00:00', '10:15:00');
    const axis = buildHourAxis([short]);
    expect(placeOnAxis(short, axis).height).toBeCloseTo(1 / axis.count);
  });
});
