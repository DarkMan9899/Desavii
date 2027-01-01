/**
 * Until when a company can answer a booking request. A request without an
 * answer expires by itself after that (`pendingVendorSlaSweep.js`).
 */

const HOUR_MS = 60 * 60 * 1000;

/**
 * @param {string|Date} requestedAt
 * @param {number} answerWithinHours `config.booking.pendingVendorSlaHours`
 * @returns {Date}
 */
export function resolveAnswerDeadline(requestedAt, answerWithinHours) {
  return new Date(
    new Date(requestedAt).getTime() + answerWithinHours * HOUR_MS,
  );
}
