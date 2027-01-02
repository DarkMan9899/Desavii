/**
 * The figures of the analytics pages: each one's name and value, in the
 * order they are read. A rate without anything to divide by has no value.
 */

import { formatCount, formatPercent } from '../../../partnerAnalytics/index.js';

export const LISTING_SERIES = [
  'views',
  'impressions',
  'daily_unique_visitors',
  'booking_requests',
];

const RATES = new Set([
  'view_to_request_conversion',
  'search_ctr',
  'promotion_ctr',
]);

/**
 * @param {Function} t
 * @param {string} locale
 * @param {object} data - what the analytics API returned
 * @param {Array<[string, string]>} fields - field of `data` and the key of
 *   its name under `partner.analytics`
 * @returns {Array<{id: string, label: string, value: string}>}
 */
export function analyticsFigures(t, locale, data, fields) {
  return fields.map(([field, nameKey]) => ({
    id: field,
    label: t(`partner.analytics.${nameKey}`),
    value: RATES.has(field)
      ? formatPercent(data[field], locale)
      : formatCount(data[field], locale),
  }));
}

/** The lines the trend of a listing (or of all of them) can show. */
export function listingSeries(t) {
  return LISTING_SERIES.map((id) => ({
    id,
    label: t(`partner.analytics.chart.series.${id}`),
  }));
}
