import { describe, test, expect } from 'vitest';
import { isEmailAddress, isWebAddress } from './contactFormat.js';

describe('contactFormat', () => {
  test.each([
    ['a@b.am', true],
    [' a@b.am ', true],
    ['a@b', false],
    ['a b@c.am', false],
    ['', false],
  ])('isEmailAddress(%j) is %s', (value, expected) => {
    expect(isEmailAddress(value)).toBe(expected);
  });

  test.each([
    ['https://desavii.example/path', true],
    ['HTTP://desavii.example', true],
    ['desavii.example', false],
    ['ftp://desavii.example', false],
    ['https://', false],
    // eslint-disable-next-line no-script-url -- the value that must be refused
    ['javascript:alert(1)', false],
  ])('isWebAddress(%j) is %s', (value, expected) => {
    expect(isWebAddress(value)).toBe(expected);
  });
});
