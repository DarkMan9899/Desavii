/**
 * Account security — raw endpoint calls for the signed-in user's own second
 * factor and sessions (`apps/api/src/modules/auth/module.routes.js`).
 * `secondFactor` is `{ code }`, `{ recovery_code }`, or `{}` when none is
 * set up yet.
 */

import apiClient from './client.js';

function unwrap(request) {
  return request.then((response) => response.data);
}

export function getTwoFactorStatus() {
  return unwrap(apiClient.get('/auth/two-factor'));
}

export function startTwoFactorSetup({ password, secondFactor }) {
  return unwrap(
    apiClient.post('/auth/two-factor/setup', { password, ...secondFactor }),
  );
}

export function confirmTwoFactorSetup({ challengeToken, code }) {
  return unwrap(
    apiClient.post('/auth/two-factor/setup/confirm', {
      challenge_token: challengeToken,
      code,
    }),
  );
}

export function regenerateRecoveryCodes({ password, secondFactor }) {
  return unwrap(
    apiClient.post('/auth/two-factor/recovery-codes', {
      password,
      ...secondFactor,
    }),
  );
}

export function disableTwoFactor({ password, secondFactor }) {
  return unwrap(
    apiClient.post('/auth/two-factor/disable', { password, ...secondFactor }),
  );
}

export function listSessions() {
  return unwrap(apiClient.get('/auth/sessions'));
}

export function endSession(sessionId) {
  return unwrap(apiClient.delete(`/auth/sessions/${sessionId}`));
}
