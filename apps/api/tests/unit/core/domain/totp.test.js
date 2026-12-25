/**
 * Phase 1.8: authenticator codes. The first test pins the implementation to
 * the published RFC 6238 Appendix B vectors, the rest to our acceptance
 * window and single use.
 */

import { describe, test, expect } from '@jest/globals';
import { Secret, TOTP, URI } from 'otpauth';
import {
  TOTP_PERIOD_SECONDS,
  buildTotpUri,
  createTotpSecret,
  matchTotpStep,
} from '../../../../src/core/domain/totp.js';

const RFC_SECRET = Secret.fromUTF8('12345678901234567890').base32;
const STEP_MS = TOTP_PERIOD_SECONDS * 1000;
const NOW = 1_800_000_015_000;
const CURRENT_STEP = Math.floor(NOW / STEP_MS);

function codeAt(secret, timestamp) {
  return new TOTP({ secret: Secret.fromBase32(secret) }).generate({
    timestamp,
  });
}

describe('matchTotpStep', () => {
  test.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1234567890, '005924'],
    [20000000000, '353130'],
  ])('accepts the RFC 6238 code of second %i', (seconds, code) => {
    expect(
      matchTotpStep({
        secret: RFC_SECRET,
        code,
        timestamp: seconds * 1000,
      }),
    ).toBe(Math.floor(seconds / TOTP_PERIOD_SECONDS));
  });

  test.each([
    ['the current step', 0, CURRENT_STEP],
    ['one step late', -1, CURRENT_STEP - 1],
    ['two steps late', -2, null],
    ['one step early', 1, null],
  ])('%s', (_name, offset, expected) => {
    const secret = createTotpSecret();
    const code = codeAt(secret, NOW + offset * STEP_MS);
    expect(matchTotpStep({ secret, code, timestamp: NOW })).toBe(expected);
  });

  test('refuses a code at or before the last accepted step', () => {
    const secret = createTotpSecret();
    const attempt = (offset, lastUsedStep) =>
      matchTotpStep({
        secret,
        code: codeAt(secret, NOW + offset * STEP_MS),
        lastUsedStep,
        timestamp: NOW,
      });
    expect(attempt(0, CURRENT_STEP)).toBeNull();
    expect(attempt(-1, CURRENT_STEP - 1)).toBeNull();
    expect(attempt(-1, CURRENT_STEP)).toBeNull();
    expect(attempt(0, CURRENT_STEP - 1)).toBe(CURRENT_STEP);
  });

  test('refuses text that is not a code', () => {
    const secret = createTotpSecret();
    expect(matchTotpStep({ secret, code: '', timestamp: NOW })).toBeNull();
    expect(matchTotpStep({ secret, code: 'abcdef' })).toBeNull();
  });
});

describe('enrollment details', () => {
  test('every secret is new and has 160 bits', () => {
    const [a, b] = [createTotpSecret(), createTotpSecret()];
    expect(a).not.toBe(b);
    expect(Secret.fromBase32(a).bytes).toHaveLength(20);
  });

  test('the address names Desavii, the account and the same secret', () => {
    const secret = createTotpSecret();
    const parsed = URI.parse(buildTotpUri(secret, 'ani@example.test'));
    expect(parsed).toMatchObject({
      issuer: 'Desavii',
      label: 'ani@example.test',
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
    });
    expect(parsed.secret.base32).toBe(secret);
  });
});
