import { describe, test, expect } from '@jest/globals';
import {
  COMPANY_DECISIONS,
  isCompanyDecision,
  isDecisionStillTrue,
} from '../../../../src/core/domain/companyDecisions.js';

const REASON = 'Wrong address';
const company = (
  verificationStatusCode,
  moderationStatusCode,
  reasons = {},
) => ({
  verificationStatusCode,
  moderationStatusCode,
  reviewNote: null,
  suspensionReason: null,
  ...reasons,
});

const ACTIVE = company('APPROVED', 'APPROVED');
const SUSPENDED = company('APPROVED', 'FLAGGED', { suspensionReason: REASON });
const SENT_AGAIN = company('PENDING', 'APPROVED');
const REJECTED = company('REJECTED', 'APPROVED', { reviewNote: REASON });
const RETURNED = company('NEEDS_CHANGES', 'PENDING', { reviewNote: REASON });
const REJECTED_WHILE_SUSPENDED = company('REJECTED', 'FLAGGED', {
  reviewNote: REASON,
  suspensionReason: REASON,
});

const STATES = {
  ACTIVE,
  SUSPENDED,
  SENT_AGAIN,
  REJECTED,
  RETURNED,
  REJECTED_WHILE_SUSPENDED,
};

describe('companyDecisions', () => {
  test.each([
    ['partner.approved', { isSuspended: false }, ['ACTIVE']],
    ['partner.approved', { isSuspended: true }, ['SUSPENDED']],
    // A message from before suspensions were mentioned.
    ['partner.approved', {}, ['ACTIVE']],
    [
      'partner.rejected',
      { reviewNote: REASON },
      ['REJECTED', 'REJECTED_WHILE_SUSPENDED'],
    ],
    ['partner.rejected', { reviewNote: 'Another reason' }, []],
    // A message from before reasons were sent along.
    ['partner.rejected', {}, ['REJECTED', 'REJECTED_WHILE_SUSPENDED']],
    ['partner.needs_changes', { reviewNote: REASON }, ['RETURNED']],
    ['partner.needs_changes', { reviewNote: 'Another reason' }, []],
    [
      'partner.suspended',
      { reviewNote: REASON },
      ['SUSPENDED', 'REJECTED_WHILE_SUSPENDED'],
    ],
    ['partner.suspended', { reviewNote: 'Another reason' }, []],
    ['partner.restored', {}, ['ACTIVE']],
  ])('%s saying %j is still true for %j only', (eventType, told, expected) => {
    const trueFor = Object.keys(STATES).filter((name) =>
      isDecisionStillTrue(eventType, told, STATES[name]),
    );
    expect(trueFor).toEqual(expected);
  });

  test('knows its five decisions and nothing else', () => {
    expect([...COMPANY_DECISIONS].sort()).toEqual([
      'partner.approved',
      'partner.needs_changes',
      'partner.rejected',
      'partner.restored',
      'partner.suspended',
    ]);
    expect(isCompanyDecision('partner.staff_added')).toBe(false);
    expect(isCompanyDecision('manager.company_assigned')).toBe(false);
  });
});
