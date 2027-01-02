import { describe, test, expect } from '@jest/globals';
import { isEssentialEmail } from '../../../../src/core/domain/essentialEmails.js';
import { EVENT_TYPES } from '../../../../src/core/events/eventTypes.js';

describe('essential emails', () => {
  test('the suspension of a company is the only one', () => {
    expect(Object.values(EVENT_TYPES).filter(isEssentialEmail)).toEqual([
      EVENT_TYPES.PARTNER_SUSPENDED,
    ]);
  });
});
