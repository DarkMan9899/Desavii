/**
 * The steps of the login page. The two `TWO_FACTOR_*` values are the API's
 * own `next_step` values (`apps/api` `twoFactorLoginService.js`).
 */
export const SIGN_IN_STEP = Object.freeze({
  PASSWORD: 'PASSWORD',
  VERIFICATION: 'TWO_FACTOR_VERIFICATION',
  ENROLLMENT: 'TWO_FACTOR_ENROLLMENT',
  RECOVERY_CODES: 'RECOVERY_CODES',
});

const DEAD_CHALLENGE_CODES = new Set([
  'TWO_FACTOR_CHALLENGE_EXPIRED',
  'TWO_FACTOR_ATTEMPTS_EXCEEDED',
]);

/** True when the challenge is over and only the password can start a new one. */
export function isChallengeOver(error) {
  return DEAD_CHALLENGE_CODES.has(error?.code);
}
