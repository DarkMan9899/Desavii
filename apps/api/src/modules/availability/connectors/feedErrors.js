/**
 * Why another site's calendar could not be read. A sync run and a connection
 * store only the message, so the code a client translates is found from it.
 */

import { ExternalServiceError } from '../../../errors/AppError.js';

export const FEED_ERRORS = Object.freeze({
  FEED_URL_MISSING: 'This iCal connection has no feedUrl configured.',
  INVALID_FEED_URL: 'The iCal feed URL must be a valid https URL.',
  FEED_URL_UNRESOLVABLE: 'The iCal feed URL could not be resolved.',
  FEED_URL_BLOCKED:
    'The iCal feed URL resolves to a disallowed network address.',
  FEED_REDIRECTED:
    'The iCal feed redirected to another URL, which is not allowed.',
  FEED_RESPONSE_TOO_LARGE: 'The iCal feed response is too large.',
  FEED_HTTP_ERROR: 'iCal feed returned HTTP',
  FEED_UNREACHABLE: 'Failed to fetch the iCal feed.',
  FEED_NOT_A_CALENDAR: 'The iCal feed URL did not return a calendar.',
});

/** @param {keyof typeof FEED_ERRORS} code */
export function createFeedError(code, detail = '') {
  return new ExternalServiceError(`${FEED_ERRORS[code]}${detail}`, code);
}

/** The code behind a stored message; null when it isn't a calendar's. */
export function findFeedErrorCode(message) {
  if (!message) return null;
  const match = Object.entries(FEED_ERRORS).find(([, text]) =>
    message.startsWith(text),
  );
  return match ? match[0] : null;
}
