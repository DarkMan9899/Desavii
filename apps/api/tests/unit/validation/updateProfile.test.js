import { describe, test, expect } from '@jest/globals';
import { updateProfileSchema } from '../../../src/modules/users/validators/userValidators.js';

const parse = (body) =>
  updateProfileSchema.safeParse({ params: { id: '1' }, query: {}, body });

describe('updateProfileSchema', () => {
  test('a phone number can be given, and taken away with null', () => {
    expect(parse({ phone: ' +37411000000 ' }).data.body.phone).toBe(
      '+37411000000',
    );
    expect(parse({ phone: null }).data.body.phone).toBeNull();
  });

  test.each(['', '  ', '12', '1'.repeat(31)])(
    'refuses "%s" as a phone number',
    (phone) => {
      expect(parse({ phone }).success).toBe(false);
    },
  );

  test('refuses a change of nothing', () => {
    expect(parse({}).success).toBe(false);
  });
});
