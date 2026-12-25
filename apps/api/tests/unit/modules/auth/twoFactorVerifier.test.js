/** Phase 1.8: how long repeated wrong codes lock the authenticator. */

import { describe, test, expect } from '@jest/globals';
import { resolveLockedUntil } from '../../../../src/modules/auth/services/twoFactorVerifier.js';

const NOW = new Date('2026-12-24T10:00:00Z');
const MS_PER_MINUTE = 60_000;

describe('resolveLockedUntil', () => {
  test.each([
    [1, null],
    [9, null],
    [10, 15],
    [11, null],
    [20, 30],
    [30, 60],
    [70, 960],
    [80, 1440],
    [90, 1440],
  ])('%i wrong codes in a row → %s minutes', (failures, minutes) => {
    const lockedUntil = resolveLockedUntil(failures, NOW);
    expect(lockedUntil && (lockedUntil - NOW) / MS_PER_MINUTE).toBe(minutes);
  });

  test('100 in a row lock it until a recovery code or a reset', () => {
    const lockedUntil = resolveLockedUntil(100, NOW);
    expect(lockedUntil.getUTCFullYear()).toBe(9999);
  });
});
