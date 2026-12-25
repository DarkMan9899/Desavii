/** Phase 1.8 (D07): who must use two-factor authentication. */

import { describe, test, expect } from '@jest/globals';
import {
  hasSatisfiedTwoFactor,
  isAccountBlocked,
  isTwoFactorMandatory,
} from '../../../../src/core/domain/twoFactorPolicy.js';

const NOT_VERIFIED = { isTwoFactorEnabled: false, twoFactorVerifiedAt: null };

describe('isTwoFactorMandatory', () => {
  test.each([['ADMIN'], ['SUPER_ADMIN'], ['MODERATOR']])(
    '%s must use it, also next to ordinary roles',
    (role) => {
      expect(isTwoFactorMandatory([role])).toBe(true);
      expect(isTwoFactorMandatory(['CUSTOMER', 'PARTNER_OWNER', role])).toBe(
        true,
      );
    },
  );

  test.each([['CUSTOMER'], ['MANAGER'], ['SUPPORT'], ['MARKETING']])(
    '%s may choose',
    (role) => {
      expect(isTwoFactorMandatory([role])).toBe(false);
    },
  );
});

describe('hasSatisfiedTwoFactor', () => {
  test.each([
    ['ordinary account, not enabled', ['CUSTOMER'], false, null, true],
    ['ordinary account, enabled', ['CUSTOMER'], true, null, false],
    ['ordinary account, verified', ['CUSTOMER'], true, new Date(), true],
    ['privileged account, not enrolled', ['ADMIN'], false, null, false],
    ['privileged account, enrolled', ['MODERATOR'], true, null, false],
    ['privileged account, verified', ['ADMIN'], true, new Date(), true],
  ])(
    '%s',
    (_name, roleCodes, isTwoFactorEnabled, twoFactorVerifiedAt, expected) => {
      expect(
        hasSatisfiedTwoFactor({
          roleCodes,
          isTwoFactorEnabled,
          twoFactorVerifiedAt,
        }),
      ).toBe(expected);
    },
  );

  test('an account with no roles at all is not exempt once enabled', () => {
    expect(
      hasSatisfiedTwoFactor({
        ...NOT_VERIFIED,
        roleCodes: [],
        isTwoFactorEnabled: true,
      }),
    ).toBe(false);
  });
});

describe('isAccountBlocked', () => {
  test.each([
    ['SUSPENDED', true],
    ['BANNED', true],
    ['ACTIVE', false],
    ['PENDING', false],
  ])('%s → %s', (status, expected) => {
    expect(isAccountBlocked(status)).toBe(expected);
  });
});
