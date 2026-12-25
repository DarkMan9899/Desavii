/** Phase 1.8: authenticator secrets are encrypted and tied to one account. */

import { describe, test, expect } from '@jest/globals';
import {
  decryptTwoFactorSecret,
  encryptTwoFactorSecret,
} from '../../../../src/infrastructure/security/twoFactorSecretCipher.js';

const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

describe('twoFactorSecretCipher', () => {
  test('restores the secret for the account it was encrypted for', () => {
    const stored = encryptTwoFactorSecret(SECRET, 7);
    expect(stored).not.toContain(SECRET);
    expect(decryptTwoFactorSecret(stored, 7)).toBe(SECRET);
  });

  test('refuses a secret copied onto another account', () => {
    const stored = encryptTwoFactorSecret(SECRET, 7);
    expect(() => decryptTwoFactorSecret(stored, 8)).toThrow();
  });

  test('never encrypts the same secret to the same text twice', () => {
    expect(encryptTwoFactorSecret(SECRET, 7)).not.toBe(
      encryptTwoFactorSecret(SECRET, 7),
    );
  });
});
