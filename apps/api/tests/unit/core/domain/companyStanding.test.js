/** Phase 03.1 — the one rule about which companies guests see and book. */

import { describe, test, expect } from '@jest/globals';
import { companyStanding } from '../../../../src/core/domain/companyStanding.js';
import { scopeActiveCompany } from '../../../../src/modules/partners/repositories/companyStandingSql.js';

describe('companyStanding', () => {
  test('a company is active only when it is approved and not suspended', () => {
    const verifications = [
      'DRAFT',
      'PENDING',
      'NEEDS_CHANGES',
      'APPROVED',
      'REJECTED',
    ];
    const moderations = ['PENDING', 'APPROVED', 'FLAGGED'];
    const active = verifications.flatMap((verificationStatusCode) =>
      moderations
        .filter(
          (moderationStatusCode) =>
            companyStanding({
              verificationStatusCode,
              moderationStatusCode,
            }) === 'ACTIVE',
        )
        .map((moderationStatusCode) => [
          verificationStatusCode,
          moderationStatusCode,
        ]),
    );
    expect(active).toEqual([['APPROVED', 'APPROVED']]);
  });

  test.each([
    ['APPROVED', 'FLAGGED', 'SUSPENDED'],
    // Lifting the suspension would not make these active.
    ['REJECTED', 'FLAGGED', 'NOT_APPROVED'],
    ['PENDING', 'APPROVED', 'NOT_APPROVED'],
  ])('%s and %s is %s', (verification, moderation, expected) => {
    expect(
      companyStanding({
        verificationStatusCode: verification,
        moderationStatusCode: moderation,
      }),
    ).toBe(expected);
  });
});

describe('scopeActiveCompany', () => {
  test('asks for both approvals of the company in the given column', () => {
    const sql = scopeActiveCompany('l.partner_id');
    expect(sql).toContain('company.id = l.partner_id');
    expect(sql).toContain("company_verification.code = 'APPROVED'");
    expect(sql).toContain("company_moderation.code = 'APPROVED'");
  });

  test.each(['l.partner_id OR 1=1', '', "x'; DROP TABLE partners"])(
    'refuses anything but a column name: %s',
    (column) => {
      expect(() => scopeActiveCompany(column)).toThrow(TypeError);
    },
  );
});
