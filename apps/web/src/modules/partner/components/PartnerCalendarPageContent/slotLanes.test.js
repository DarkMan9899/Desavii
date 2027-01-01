import { describe, expect, test } from 'vitest';
import assignLanes from './slotLanes.js';

const slot = (id, start, end) => ({
  id,
  time_slot_start: start,
  time_slot_end: end,
});
const lanes = (units) =>
  assignLanes(units).map(({ unit, lane, laneCount }) => [
    unit.id,
    lane,
    laneCount,
  ]);

describe('assignLanes', () => {
  test('departures one after another keep the whole width', () => {
    expect(
      lanes([slot(2, '14:00', '16:00'), slot(1, '09:00', '14:00')]),
    ).toEqual([
      [1, 0, 1],
      [2, 0, 1],
    ]);
  });

  test('departures at the same time stand side by side', () => {
    expect(
      lanes([
        slot(1, '09:00', '13:00'),
        slot(2, '10:00', '12:00'),
        slot(3, '12:00', '15:00'),
        slot(4, '16:00', '17:00'),
      ]),
    ).toEqual([
      [1, 0, 2],
      [2, 1, 2],
      [3, 1, 2],
      [4, 0, 1],
    ]);
  });

  test('no departures, no lanes', () => {
    expect(assignLanes([])).toEqual([]);
  });
});
