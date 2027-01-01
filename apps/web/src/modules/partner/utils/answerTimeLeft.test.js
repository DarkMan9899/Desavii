import { describe, test, expect } from 'vitest';
import { answerTimeLeft } from './answerTimeLeft.js';

const NOW = Date.parse('2026-12-26T10:00:00Z');

describe('answerTimeLeft', () => {
  test.each([
    ['2026-12-28T10:00:00Z', 'hoursLeft', 48, false],
    ['2026-12-26T22:00:00Z', 'hoursLeft', 12, false],
    ['2026-12-26T21:59:00Z', 'hoursLeft', 11, true],
    ['2026-12-26T10:59:00Z', 'minutesLeft', 59, true],
    ['2026-12-26T10:00:30Z', 'expiring', 0, true],
    ['2026-12-26T09:00:00Z', 'expiring', 0, true],
  ])('a request to answer by %s: %s %i', (answerBy, key, value, isUrgent) => {
    expect(answerTimeLeft(answerBy, NOW)).toEqual({ key, value, isUrgent });
  });
});
