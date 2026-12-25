/**
 * The names in `error.details` are what clients read; they must not follow
 * the schema library's own names. Every case goes through a real schema.
 */
import { describe, test, expect } from '@jest/globals';
import { z } from 'zod';
import { toIssueDetail } from '../../../src/validation/issueDetail.js';

const REJECTED = 'rejected-value';

function detailOf(schema, value) {
  const { error } = z
    .object({ rows: z.array(z.object({ a: schema })) })
    .safeParse({ rows: [{ a: value }] }, { reportInput: true });
  expect(error.issues).toHaveLength(1);
  const { field, ...rest } = toIssueDetail(error.issues[0]);
  expect(field).toBe('rows.0.a');
  return rest;
}

const options = z.enum(['FIRST', 'SECOND']);
const shapes = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('A') }),
  z.object({ kind: z.literal('B') }),
]);

describe('toIssueDetail', () => {
  test.each([
    ['a missing value', z.string(), undefined, 'undefined'],
    ['null', z.string(), null, 'null'],
    ['a list', z.string(), [], 'array'],
    ['an object', z.string(), {}, 'object'],
    ['a date', z.string(), new Date(0), 'date'],
    ['a number that is none', z.coerce.number(), REJECTED, 'nan'],
    ['a fraction', z.number().int(), 1.5, 'float'],
    ['a missing option', options, undefined, 'undefined'],
    ['an option of a wrong type', options, 5, 'number'],
  ])('%s is an invalid_type naming the type', (_, schema, value, received) => {
    expect(detailOf(schema, value)).toEqual({
      issue: 'invalid_type',
      received,
    });
  });

  test.each([
    ['email', z.string().email()],
    ['url', z.string().url()],
    ['uuid', z.string().uuid()],
    ['datetime', z.string().datetime()],
    ['regex', z.string().regex(/^\d+$/)],
  ])('a wrong %s is an invalid_string', (validation, schema) => {
    expect(detailOf(schema, REJECTED)).toEqual({
      issue: 'invalid_string',
      validation,
    });
  });

  test.each([
    ['long text', z.string().max(3), REJECTED, 'too_big', 'string', 3],
    ['a long list', z.array(z.any()).max(1), [1, 2], 'too_big', 'array', 1],
    ['a large number', z.number().max(5), 9, 'too_big', 'number', 5],
    [
      'a number too large to be exact',
      z.number().int(),
      1e20,
      'too_big',
      'number',
      Number.MAX_SAFE_INTEGER,
    ],
    ['empty text', z.string().min(1), '', 'too_small', 'string', 1],
    ['an empty list', z.array(z.any()).min(1), [], 'too_small', 'array', 1],
  ])('%s names its bound and type', (_, schema, value, issue, type, bound) => {
    expect(detailOf(schema, value)).toEqual({
      issue,
      type,
      [issue === 'too_big' ? 'maximum' : 'minimum']: bound,
    });
  });

  test.each([
    ['invalid_enum_value', options, REJECTED],
    ['invalid_literal', z.literal('ONLY'), REJECTED],
    ['invalid_date', z.coerce.date(), REJECTED],
    ['invalid_union', z.union([z.number(), z.boolean()]), REJECTED],
    ['not_multiple_of', z.number().multipleOf(2), 3],
    ['unrecognized_keys', z.object({}).strict(), { [REJECTED]: 1 }],
  ])('%s keeps its name and echoes nothing', (issue, schema, value) => {
    expect(detailOf(schema, value)).toEqual({ issue });
  });

  test('a yes/no that was left out is required, not read as "no"', () => {
    const { error } = z
      .object({ isEnabled: z.coerce.boolean() })
      .safeParse({}, { reportInput: true });
    expect(error.issues.map(toIssueDetail)).toEqual([
      { field: 'isEnabled', issue: 'invalid_type', received: 'undefined' },
    ]);
  });

  test('an unknown kind of a union points at the kind', () => {
    const { error } = shapes.safeParse({ kind: REJECTED });
    expect(error.issues.map(toIssueDetail)).toEqual([
      { field: 'kind', issue: 'invalid_union_discriminator' },
    ]);
  });

  test('a refine names its own issue and bounded context only', () => {
    const schema = z.string().superRefine((value, ctx) => {
      const params = { issue: 'TOO_LATE', maximum: 3, received: value };
      ctx.addIssue({ code: 'custom', params });
    });
    expect(detailOf(schema, REJECTED)).toEqual({
      issue: 'TOO_LATE',
      maximum: 3,
    });
    expect(
      detailOf(
        z.string().refine(() => false),
        REJECTED,
      ),
    ).toEqual({
      issue: 'custom',
    });
  });
});
