import { describe, expect, test } from 'vitest';
import { companyVisibility } from './companyVisibility.js';

describe('companyVisibility', () => {
  test.each([
    ['APPROVED', 'ACTIVE', 'APPROVED'],
    ['FLAGGED', 'SUSPENDED', 'FLAGGED'],
    ['APPROVED', 'NOT_APPROVED', 'HIDDEN'],
    ['FLAGGED', 'NOT_APPROVED', 'FLAGGED'],
    ['PENDING', 'NOT_APPROVED', 'PENDING'],
  ])('%s and %s reads %s', (moderationStatus, standing, expected) => {
    expect(
      companyVisibility({ moderation_status: moderationStatus, standing }),
    ).toBe(expected);
  });
});
