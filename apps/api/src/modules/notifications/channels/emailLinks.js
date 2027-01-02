/** Addresses on the website that emails point to, in the recipient's language. */

import config from '../../../config/index.js';
import { NOTIFICATION_AUDIENCE } from '../../../core/domain/notificationAudience.js';

export function siteUrl(locale, path = '') {
  return `${config.webAppUrl}/${locale}${path && `/${path}`}`;
}

/** The booking page of whoever receives the email; `null` without an id. */
export function bookingUrl(
  locale,
  bookingId,
  audience = NOTIFICATION_AUDIENCE.CUSTOMER,
) {
  return bookingId
    ? siteUrl(locale, `${audience}/bookings/${bookingId}`)
    : null;
}

/**
 * A page that is about one company. Its reader may have several: the website
 * selects the one named here, if they may open it.
 */
export function companyUrl(locale, path, companyId) {
  return `${siteUrl(locale, path)}?company=${companyId}`;
}

/** A link on its own line, or nothing when there is nowhere to point to. */
export function linkLine(label, url) {
  return url ? `\n\n${label}\n${url}` : '';
}
