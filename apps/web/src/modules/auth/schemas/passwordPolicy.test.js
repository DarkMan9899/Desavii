import { describe, test, expect } from 'vitest';
import {
  isPasswordLengthValid,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from './passwordPolicy.js';

describe('new-password length rule (TD-052)', () => {
  // apps/api `core/domain/passwordPolicy.js`; its own unit test fixes the
  // same two numbers.
  test('uses the same limits as the API', () => {
    expect([PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH]).toEqual([15, 128]);
  });

  test.each([
    ['14 characters', 'a'.repeat(14), false],
    ['15 characters of one kind', 'a'.repeat(15), true],
    ['128 characters', 'a'.repeat(128), true],
    ['129 characters', 'a'.repeat(129), false],
    ['an Armenian phrase', 'կապույտ լիճ լեռներում', true],
    ['a Russian phrase', 'синее озеро в горах', true],
    ['15 emoji', '🏔'.repeat(15), true],
    ['8 emoji, 16 UTF-16 units', '🏔'.repeat(8), false],
    ['15 letters typed as letter + accent', 'e\u0301'.repeat(15), true],
    ['14 letters typed as letter + accent', 'e\u0301'.repeat(14), false],
    ['spaces around a word, not trimmed', `   ${'a'.repeat(9)}   `, true],
  ])('%s', (_name, password, expected) => {
    expect(isPasswordLengthValid(password)).toBe(expected);
  });
});
