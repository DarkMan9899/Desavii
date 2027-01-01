/**
 * The period the dashboard is asked about, as its address holds it
 * (`?range=custom&from=…&to=…`), checked by the API's own rules before
 * anything is sent.
 */

export const DASHBOARD_RANGES = ['today', '7d', '30d', '90d', 'custom'];
export const DEFAULT_RANGE = '30d';
export const CUSTOM_RANGE = 'custom';
export const MAX_CUSTOM_DAYS = 366;

const DAY_MS = 24 * 60 * 60 * 1000;

/** @returns {number} how many days it covers, both ends included; `NaN` for no dates */
export const countDays = (from, to) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;

/**
 * Until a custom period is complete, the usual one is asked about.
 *
 * @param {{range: string, from: string, to: string}} filters
 * @returns {{request: object, isTooLong: boolean}}
 */
export function resolveDashboardRequest({ range, from, to }) {
  const usual = { range: DEFAULT_RANGE };
  if (range !== CUSTOM_RANGE) {
    return {
      request: DASHBOARD_RANGES.includes(range) ? { range } : usual,
      isTooLong: false,
    };
  }
  const days = countDays(from, to);
  const isTooLong = days > MAX_CUSTOM_DAYS;
  return {
    request: days >= 1 && !isTooLong ? { range, from, to } : usual,
    isTooLong,
  };
}
