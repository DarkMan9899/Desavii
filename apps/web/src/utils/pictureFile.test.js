import { describe, test, expect } from 'vitest';
import {
  findPictureIssue,
  MAX_PICTURE_BYTES,
  PICTURE_ISSUES,
} from './pictureFile.js';

describe('findPictureIssue', () => {
  test('takes a picture of exactly the largest size', () => {
    expect(
      findPictureIssue({ type: 'image/webp', size: MAX_PICTURE_BYTES }),
    ).toBeNull();
  });

  test('names what is wrong with any other file', () => {
    expect(findPictureIssue({ type: 'image/gif', size: 1 })).toBe(
      PICTURE_ISSUES.TYPE,
    );
    expect(
      findPictureIssue({ type: 'image/png', size: MAX_PICTURE_BYTES + 1 }),
    ).toBe(PICTURE_ISSUES.SIZE);
  });
});
