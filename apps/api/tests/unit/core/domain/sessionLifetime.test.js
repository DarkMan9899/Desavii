/** TD-102 (owner decision): 24 hours for privileged roles, 30 days for others. */

import { describe, test, expect } from '@jest/globals';
import {
  isSessionOver,
  sessionDeadline,
} from '../../../../src/core/domain/sessionLifetime.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SIGN_IN = new Date('2026-12-25T10:00:00.000Z');

function after(ms) {
  return new Date(SIGN_IN.getTime() + ms);
}

function openedAgo(ms, roleCodes) {
  return { createdAt: new Date(Date.now() - ms), roleCodes };
}

describe('sessionDeadline', () => {
  test.each([['SUPER_ADMIN'], ['ADMIN'], ['MODERATOR']])(
    '%s: 24 hours after the sign-in, also next to ordinary roles',
    (role) => {
      const roleCodes = ['CUSTOMER', 'PARTNER_OWNER', role];
      expect(sessionDeadline({ createdAt: SIGN_IN, roleCodes })).toEqual(
        after(DAY),
      );
    },
  );

  test.each([['CUSTOMER'], ['MANAGER'], ['SUPPORT'], ['MARKETING']])(
    '%s: 30 days after the sign-in',
    (role) => {
      expect(
        sessionDeadline({ createdAt: SIGN_IN, roleCodes: [role] }),
      ).toEqual(after(30 * DAY));
    },
  );

  test('a role gained later shortens a session that is already open', () => {
    expect(
      sessionDeadline({
        createdAt: SIGN_IN,
        expiresAt: after(30 * DAY),
        roleCodes: ['CUSTOMER', 'MODERATOR'],
      }),
    ).toEqual(after(DAY));
  });

  test('a role lost later gives no time back', () => {
    expect(
      sessionDeadline({
        createdAt: SIGN_IN,
        expiresAt: after(DAY),
        roleCodes: ['CUSTOMER'],
      }),
    ).toEqual(after(DAY));
  });
});

describe('isSessionOver', () => {
  test.each([
    ['ADMIN', DAY - HOUR, false],
    ['ADMIN', DAY, true],
    ['CUSTOMER', 30 * DAY - HOUR, false],
    ['CUSTOMER', 30 * DAY, true],
  ])('%s, %d ms after the sign-in: %s', (role, age, expected) => {
    expect(isSessionOver(openedAgo(age, [role]))).toBe(expected);
  });
});
