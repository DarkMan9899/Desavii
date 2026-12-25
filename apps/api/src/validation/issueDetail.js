/**
 * One schema-library issue → one entry of `error.details`
 * (API_SPECIFICATION.md §13).
 *
 * The issue names are part of the public API: the web app chooses its
 * messages by them. They stay as they are when the library renames its own,
 * so this file is the only place that knows the library's names.
 */

// Only the bounded, non-sensitive context a client needs to explain the
// problem ("at most 255 characters", "required") — never the rejected
// value itself or the library's free-text message.
const CONTEXT_KEYS = ['minimum', 'maximum', 'type', 'validation'];

/** The type of a rejected value; the value itself never leaves this file. */
function typeName(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (value instanceof Date) return 'date';
  if (Number.isNaN(value)) return 'nan';
  return typeof value;
}

function fromInvalidType({ expected, input }) {
  if (expected === 'date') return { issue: 'invalid_date' };
  const isFraction = expected === 'int' && typeof input === 'number';
  return {
    issue: 'invalid_type',
    received: isFraction ? 'float' : typeName(input),
  };
}

function fromInvalidValue({ values, input }) {
  if (values.length === 1) return { issue: 'invalid_literal' };
  return typeof input === 'string'
    ? { issue: 'invalid_enum_value' }
    : { issue: 'invalid_type', received: typeName(input) };
}

function fromBound({ code, origin, minimum, maximum }) {
  return {
    issue: code,
    type: origin === 'int' ? 'number' : origin,
    minimum,
    maximum,
  };
}

// A refine can name its own domain issue (e.g. `DATE_SPAN_TOO_LONG`) and
// context through `params` — `custom` alone tells a client nothing about
// what to fix.
function fromCustom({ params = {} }) {
  return {
    ...params,
    issue: typeof params.issue === 'string' ? params.issue : 'custom',
  };
}

const DESCRIBE = {
  custom: fromCustom,
  invalid_format: ({ format }) => ({
    issue: 'invalid_string',
    validation: format,
  }),
  invalid_type: fromInvalidType,
  invalid_union: ({ discriminator }) => ({
    issue: discriminator ? 'invalid_union_discriminator' : 'invalid_union',
  }),
  invalid_value: fromInvalidValue,
  too_big: fromBound,
  too_small: fromBound,
};

/**
 * @param {object} issue - an issue of a parse with `reportInput: true`
 * @returns {{ field: string, issue: string, minimum?: number,
 *   maximum?: number, type?: string, validation?: string, received?: string }}
 */
export function toIssueDetail(issue) {
  const described = DESCRIBE[issue.code]?.(issue) ?? { issue: issue.code };
  const detail = { field: issue.path.join('.'), issue: described.issue };
  CONTEXT_KEYS.forEach((key) => {
    const value = described[key];
    if (typeof value === 'number' || typeof value === 'string') {
      detail[key] = value;
    }
  });
  if (issue.code !== 'custom' && described.received) {
    detail.received = described.received;
  }
  return detail;
}

export default toIssueDetail;
