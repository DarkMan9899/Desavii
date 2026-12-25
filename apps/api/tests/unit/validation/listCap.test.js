/**
 * The cap on list items in one request body (GHSA-mrhx-c7xc-m3w5): a list of
 * wrong elements is refused before the schema library reports each of them.
 */
import { describe, test, expect, jest } from '@jest/globals';
import { z } from 'zod';
import { validate } from '../../../src/validation/validate.js';

const CAP = 5_000;

function run(schema, body) {
  const req = { body, query: {}, params: {} };
  const next = jest.fn();
  validate(schema)(req, {}, next);
  return { req, error: next.mock.calls[0][0] };
}

describe('validate — list cap', () => {
  const schema = z.object({
    body: z.object({ rows: z.array(z.object({ ids: z.array(z.number()) })) }),
  });
  const parse = jest.spyOn(schema, 'safeParse');

  test('a body at the cap reaches the schema', () => {
    const rows = [{ ids: Array(CAP - 1).fill(1) }];
    const { req, error } = run(schema, { rows });
    expect(error).toBeUndefined();
    expect(req.validated.body.rows[0].ids).toHaveLength(CAP - 1);
  });

  test('nested lists count together, and the schema never sees the body', () => {
    parse.mockClear();
    const rows = [{ ids: Array(CAP / 2).fill('') }, { ids: Array(CAP / 2) }];
    const { error } = run(schema, { rows });
    expect(error.httpStatus).toBe(422);
    expect(error.details).toEqual([
      { field: 'body', issue: 'TOO_MANY_LIST_ITEMS', maximum: CAP },
    ]);
    expect(parse).not.toHaveBeenCalled();
  });

  test.each([[undefined], [null], ['text'], [Buffer.alloc(CAP * 2)]])(
    'a body that is not JSON (%#) is left to the schema',
    (body) => {
      const { error } = run(z.object({}), body);
      expect(error).toBeUndefined();
    },
  );
});
