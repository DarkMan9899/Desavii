import { describe, expect, test } from '@jest/globals';
import {
  FEED_ERRORS,
  createFeedError,
  findFeedErrorCode,
} from '../../../../src/modules/availability/connectors/feedErrors.js';

describe('feedErrors (Availability module)', () => {
  test.each(Object.keys(FEED_ERRORS))(
    '%s is found again from the message it was stored as',
    (code) => {
      const { message, code: thrown } = createFeedError(code, ' 503.');
      expect(thrown).toBe(code);
      expect(findFeedErrorCode(message)).toBe(code);
    },
  );

  test.each([null, undefined, '', 'Something else went wrong.'])(
    '%p names no known reason',
    (message) => {
      expect(findFeedErrorCode(message)).toBeNull();
    },
  );
});
