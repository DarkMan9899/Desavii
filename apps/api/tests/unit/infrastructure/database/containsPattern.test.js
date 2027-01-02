import { describe, test, expect } from '@jest/globals';
import { containsPattern } from '../../../../src/infrastructure/database/containsPattern.js';

describe('containsPattern', () => {
  test.each([
    ['Sevan Tours', '%Sevan Tours%'],
    ['100%', '%100\\%%'],
    ['front_desk', '%front\\_desk%'],
    ['a\\b', '%a\\\\b%'],
  ])('%s', (text, pattern) => {
    expect(containsPattern(text)).toBe(pattern);
  });
});
