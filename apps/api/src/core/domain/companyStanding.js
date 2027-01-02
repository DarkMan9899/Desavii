/**
 * Company standing (Phase 03.1) — the one rule that decides whether a
 * company may be seen by guests and take new bookings.
 *
 * A company has two independent states: the decision on its application
 * (`verification_status`) and whether it is suspended
 * (`moderation_status`, where FLAGGED means suspended). It is active only
 * when it is approved AND not suspended; either one alone is not enough.
 * `companyStandingSql.js` is the same rule for SQL.
 *
 * It says nothing about a listing: a listing of an active company still
 * needs its own approval and publication.
 */

export const COMPANY_STANDINGS = Object.freeze({
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED',
  NOT_APPROVED: 'NOT_APPROVED',
});

const APPROVED = 'APPROVED';
const IN_GOOD_STANDING = 'APPROVED';

/**
 * A missing approval outranks a suspension: lifting the suspension would
 * not make such a company active.
 *
 * @param {{verificationStatusCode: string, moderationStatusCode: string}} company
 * @returns {'ACTIVE'|'SUSPENDED'|'NOT_APPROVED'}
 */
export function companyStanding({
  verificationStatusCode,
  moderationStatusCode,
}) {
  if (verificationStatusCode !== APPROVED) {
    return COMPANY_STANDINGS.NOT_APPROVED;
  }
  return moderationStatusCode === IN_GOOD_STANDING
    ? COMPANY_STANDINGS.ACTIVE
    : COMPANY_STANDINGS.SUSPENDED;
}

export default companyStanding;
