/**
 * Whether guests can see and book the company now (the server's
 * `companyStanding.js`).
 */

const INACTIVE_STANDINGS = ['SUSPENDED', 'NOT_APPROVED'];

/** @param {{standing?: string}|null|undefined} company - as the API returns it */
export function isCompanyInactive(company) {
  return INACTIVE_STANDINGS.includes(company?.standing);
}

export default isCompanyInactive;
