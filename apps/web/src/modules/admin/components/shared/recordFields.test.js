import { describe, test, expect } from 'vitest';
import { findProblems, toFormValues, toPayload } from './recordFields.js';

// The key and its values are enough to tell which message was chosen.
const t = (key, values) => (values ? `${key} ${JSON.stringify(values)}` : key);

const FIELDS = [
  { name: 'name', isRequired: true },
  { name: 'slug', pattern: /^[a-z]+$/, invalidMessage: 'only letters' },
  { name: 'order', rowKey: 'sort_order', type: 'number', min: 0, max: 10 },
  { name: 'is_on', type: 'switch' },
  {
    name: 'value',
    format: JSON.stringify,
    parse: JSON.parse,
  },
];
const ROW = {
  name: 'Hotels',
  slug: null,
  sort_order: 0,
  is_on: false,
  value: [1],
};

const change = (values) => ({ ...toFormValues(FIELDS, ROW), ...values });
const problems = (values) => findProblems(t, FIELDS, change(values));

describe('recordFields', () => {
  test('a form starts with what the record holds, zero and false included', () => {
    expect(toFormValues(FIELDS, ROW)).toEqual({
      name: 'Hotels',
      slug: '',
      order: '0',
      is_on: 'false',
      value: '[1]',
    });
  });

  test('a new record starts empty', () => {
    expect(Object.values(toFormValues(FIELDS, null))).toEqual(
      FIELDS.map(() => ''),
    );
  });

  test('sends trimmed values of the right kind, and null for what was left empty', () => {
    expect(
      toPayload(FIELDS, change({ name: ' Inns ', order: '7', is_on: 'true' })),
    ).toEqual({ name: 'Inns', slug: null, order: 7, is_on: true, value: [1] });
  });

  test('an untouched switch of a new record is off', () => {
    expect(toPayload(FIELDS, toFormValues(FIELDS, null)).is_on).toBe(false);
  });

  test('a correct form has no problems', () => {
    expect(problems({})).toEqual({});
  });

  test.each([
    [
      'spaces only in a required field',
      { name: '  ' },
      'apiErrors.issues.required',
    ],
    ['a value that breaks the pattern', { slug: 'A b' }, 'only letters'],
    [
      'text that cannot be read',
      { value: '{' },
      'apiErrors.issues.invalidFormat',
    ],
    ['not a number', { order: '1e' }, 'apiErrors.issues.invalidNumber'],
    ['too small', { order: '-1' }, 'apiErrors.issues.tooSmall {"minimum":0}'],
    ['too large', { order: '11' }, 'apiErrors.issues.tooLarge {"maximum":10}'],
  ])('names the problem: %s', (_what, values, message) => {
    expect(problems(values)).toEqual({ [Object.keys(values)[0]]: message });
  });
});
