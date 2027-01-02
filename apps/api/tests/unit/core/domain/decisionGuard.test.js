import { describe, test, expect } from '@jest/globals';
import { assertUnchangedSince } from '../../../../src/core/domain/decisionGuard.js';

const RECORD = { updatedAt: new Date('2026-12-28T10:00:00.123Z') };

describe('assertUnchangedSince', () => {
  test.each([
    ['the same moment', '2026-12-28T10:00:00.123Z'],
    ['the same moment in another time zone', '2026-12-28T14:00:00.123+04:00'],
    ['no moment: the client does not ask for the check', undefined],
  ])('lets the decision through for %s', (_, seen) => {
    expect(() => assertUnchangedSince(RECORD, seen)).not.toThrow();
  });

  test.each([
    ['older', '2026-12-28T10:00:00.122Z'],
    ['newer', '2026-12-28T10:00:00.124Z'],
  ])('refuses a version that is one millisecond %s', (_, seen) => {
    expect(() => assertUnchangedSince(RECORD, seen)).toThrow(
      expect.objectContaining({ code: 'RECORD_CHANGED', httpStatus: 409 }),
    );
  });
});
