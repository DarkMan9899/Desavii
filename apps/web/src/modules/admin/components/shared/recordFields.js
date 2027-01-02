/**
 * The fields of a small editable record: what the form starts with, what is
 * wrong with what was typed, and what is sent. A field is
 *
 *   { name, rowKey, label, helperText, type, options, isRequired, isLocked,
 *     pattern, min, max, format, parse, invalidMessage }
 *
 * `name` is the request's name for it and `rowKey` the response's.
 */

/** What a `switch` field holds while it is on; anything else is off. */
export const SWITCHED_ON = 'true';

export function toFormValues(fields, row) {
  return Object.fromEntries(
    fields.map(({ name, rowKey = name, format = String }) => {
      const value = row?.[rowKey];
      return [name, value === null || value === undefined ? '' : format(value)];
    }),
  );
}

const isNumber = ({ type }) => type === 'number';

function parseText(field, text) {
  if (field.type === 'switch') return text === SWITCHED_ON;
  if (text === '') return null;
  if (field.parse) return field.parse(text);
  return isNumber(field) ? Number(text) : text;
}

function findProblem(t, field, text) {
  if (text === '') {
    return field.isRequired ? t('apiErrors.issues.required') : null;
  }
  const invalid = field.invalidMessage ?? t('apiErrors.issues.invalidFormat');
  if (field.pattern && !field.pattern.test(text)) return invalid;
  let value;
  try {
    value = parseText(field, text);
  } catch {
    return invalid;
  }
  if (!isNumber(field)) return null;
  if (Number.isNaN(value)) return t('apiErrors.issues.invalidNumber');
  if (value < field.min) {
    return t('apiErrors.issues.tooSmall', { minimum: field.min });
  }
  if (value > field.max) {
    return t('apiErrors.issues.tooLarge', { maximum: field.max });
  }
  return null;
}

/** @returns {Record<string, string>} what is wrong, by field name */
export function findProblems(t, fields, values) {
  return Object.fromEntries(
    fields
      .map((field) => [
        field.name,
        findProblem(t, field, values[field.name].trim()),
      ])
      .filter(([, problem]) => problem),
  );
}

export const toPayload = (fields, values) =>
  Object.fromEntries(
    fields.map((field) => [
      field.name,
      parseText(field, values[field.name].trim()),
    ]),
  );
