/** How long a booking request still waits for the company's answer. */

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const URGENT_HOURS = 12;

/**
 * @param {string} answerBy - the moment the request expires by itself
 * @returns {{key: 'hoursLeft'|'minutesLeft'|'expiring', value: number, isUrgent: boolean}}
 */
export function answerTimeLeft(answerBy, now = Date.now()) {
  const left = new Date(answerBy).getTime() - now;
  const isUrgent = left < URGENT_HOURS * HOUR_MS;
  // Expired requests are closed every few minutes, not at the very moment.
  if (left < MINUTE_MS) return { key: 'expiring', value: 0, isUrgent };
  return left < HOUR_MS
    ? { key: 'minutesLeft', value: Math.floor(left / MINUTE_MS), isUrgent }
    : { key: 'hoursLeft', value: Math.floor(left / HOUR_MS), isUrgent };
}

export default answerTimeLeft;
