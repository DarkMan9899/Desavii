/**
 * TD-052 / D27: the rule for new passwords — 15 to 128 characters of any
 * script, no composition requirements, and a blocklist.
 */

import { describe, test, expect } from '@jest/globals';
import {
  PASSWORD_ISSUE,
  countPasswordCharacters,
  findPasswordLengthIssue,
  isBlocklistedPassword,
} from '../../../../src/core/domain/passwordPolicy.js';
import { isCommonPassword } from '../../../../src/infrastructure/security/commonPasswords.js';

const PERSON = {
  email: 'ani.sargsyan@example.test',
  firstName: 'Ани',
  lastName: 'Սարգսյան',
};

function isBlocked(password, context = PERSON) {
  return isBlocklistedPassword(password, context, isCommonPassword);
}

describe('password length', () => {
  test.each([
    [14, PASSWORD_ISSUE.TOO_SHORT],
    [15, null],
    [64, null],
    [128, null],
    [129, PASSWORD_ISSUE.TOO_LONG],
  ])('%i characters → %s', (length, issue) => {
    expect(findPasswordLengthIssue('ա'.repeat(length))).toBe(issue);
  });

  test('counts characters, not bytes or UTF-16 units', () => {
    expect(countPasswordCharacters('🏔️'.repeat(1))).toBe(2);
    expect(countPasswordCharacters('😀😀😀')).toBe(3);
  });

  test('counts composed and decomposed text alike', () => {
    expect(countPasswordCharacters('й'.normalize('NFD'))).toBe(1);
    expect(countPasswordCharacters('й'.normalize('NFC'))).toBe(1);
  });

  test('counts leading and trailing spaces instead of trimming them', () => {
    expect(findPasswordLengthIssue(`  ${'q'.repeat(11)}  `)).toBeNull();
  });

  test.each([
    ['lower case only', 'quiet river stones'],
    ['Armenian', 'կապույտ լեռան ճանապարհ'],
    ['Cyrillic', 'тихая горная дорога'],
  ])('needs no mix of character kinds: %s', (_name, password) => {
    expect(findPasswordLengthIssue(password)).toBeNull();
    expect(isBlocked(password)).toBe(false);
  });
});

describe('password blocklist', () => {
  test.each([
    ['a leaked password from the list', '1q2w3e4r5t6y7u8i9o0p'],
    ['the same in another case', '1Q2W3E4R5T6Y7U8I9O0P'],
    ['one repeated character', 'aaaaaaaaaaaaaaaa'],
    ['a repeated short unit', 'abcabcabcabcabcabc'],
    ['a keyboard run', 'qwertyuiopasdfghjkl'],
    ['a backwards alphabet', 'zyxwvutsrqponmlkj'],
    ['the service name and digits', 'Desavii-2026-2026'],
    ['the own address', 'ani.sargsyan@example.test'],
    ['the own name in another script', 'Սարգսյան Ани 2026'],
  ])('refuses %s', (_name, password) => {
    expect(isBlocked(password)).toBe(true);
  });

  test('allows a passphrase that merely contains the own name', () => {
    expect(isBlocked('Ани любит горы и море')).toBe(false);
  });

  test('works without any personal details', () => {
    expect(isBlocked('quiet river stones', {})).toBe(false);
  });
});
