import { describe, expect, test } from '@jest/globals';
import { resolveAnswerDeadline } from '../../../../src/core/domain/bookingAnswerDeadline.js';

describe('resolveAnswerDeadline', () => {
  test('a request waits for the given number of hours from the moment it was made', () => {
    expect(
      resolveAnswerDeadline('2026-12-26T10:30:00.000Z', 48).toISOString(),
    ).toBe('2026-12-28T10:30:00.000Z');
    expect(
      resolveAnswerDeadline(
        new Date('2026-12-26T10:30:00.000Z'),
        6,
      ).toISOString(),
    ).toBe('2026-12-26T16:30:00.000Z');
  });
});
