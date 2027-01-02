/**
 * The decisions about a company that its owner is told about, and whether
 * what was said then is still true. A message can wait for hours while email
 * is down; one that contradicts the company's state by then must not arrive,
 * because the decision that changed it has a message of its own.
 */

import { EVENT_TYPES } from '../events/eventTypes.js';
import { COMPANY_STANDINGS, companyStanding } from './companyStanding.js';

const SUSPENDED = 'FLAGGED';

const hasStanding = (state, standing) => companyStanding(state) === standing;

// The same outcome with another reason is another decision. A message from
// before reasons were sent along has none to compare.
const wasReturnedAs =
  (statusCode) =>
  (state, { reviewNote }) =>
    state.verificationStatusCode === statusCode &&
    state.reviewNote === (reviewNote ?? state.reviewNote);

const IS_STILL_TRUE = Object.freeze({
  [EVENT_TYPES.PARTNER_APPROVED]: (state, { isSuspended }) =>
    hasStanding(
      state,
      isSuspended ? COMPANY_STANDINGS.SUSPENDED : COMPANY_STANDINGS.ACTIVE,
    ),
  [EVENT_TYPES.PARTNER_REJECTED]: wasReturnedAs('REJECTED'),
  [EVENT_TYPES.PARTNER_NEEDS_CHANGES]: wasReturnedAs('NEEDS_CHANGES'),
  [EVENT_TYPES.PARTNER_SUSPENDED]: (state, { reviewNote }) =>
    state.moderationStatusCode === SUSPENDED &&
    state.suspensionReason === (reviewNote ?? null),
  [EVENT_TYPES.PARTNER_RESTORED]: (state) =>
    hasStanding(state, COMPANY_STANDINGS.ACTIVE),
});

export const COMPANY_DECISIONS = Object.freeze(Object.keys(IS_STILL_TRUE));

export const isCompanyDecision = (eventType) =>
  COMPANY_DECISIONS.includes(eventType);

/**
 * @param {string} eventType - one of `COMPANY_DECISIONS`
 * @param {{reviewNote?: string|null, isSuspended?: boolean}} told - what the
 *   message says
 * @param {{verificationStatusCode: string, moderationStatusCode: string,
 *   reviewNote: string|null, suspensionReason: string|null}} state - the
 *   company now
 */
export function isDecisionStillTrue(eventType, told, state) {
  return IS_STILL_TRUE[eventType](state, told);
}
