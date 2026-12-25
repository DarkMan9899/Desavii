import { describe, test, expect, jest } from '@jest/globals';
import requireVerifiedEmail from '../../../src/guards/requireVerifiedEmail.js';

function run(isEmailVerified) {
  const next = jest.fn();
  requireVerifiedEmail({ principal: { userId: 1, isEmailVerified } }, {}, next);
  return next.mock.calls[0];
}

describe('requireVerifiedEmail', () => {
  test('lets a verified account through', () => {
    expect(run(true)).toEqual([]);
  });

  test.each([[false], [undefined]])(
    'stops an account whose verification is %s',
    (isEmailVerified) => {
      expect(run(isEmailVerified)[0]).toMatchObject({
        code: 'EMAIL_NOT_VERIFIED',
        httpStatus: 403,
      });
    },
  );
});
