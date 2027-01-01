/**
 * What an audit entry says about a record: its fields before and after.
 * With both sides known only the fields that differ are shown.
 */

// Callers never put a secret into a snapshot; settings hold whatever an
// administrator typed, so anything named like one is hidden here as well.
const SENSITIVE_KEY_PATTERN =
  /token|secret|password|credential|authorization|cookie|api[_-]?key/i;

function redact(value, hiddenText) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value))
    return value.map((item) => redact(item, hiddenText));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SENSITIVE_KEY_PATTERN.test(key) ? hiddenText : redact(item, hiddenText),
    ]),
  );
}

const toText = (value) =>
  value === undefined || value === null || typeof value === 'string'
    ? value
    : JSON.stringify(value);

/**
 * @param {object|null} before
 * @param {object|null} after
 * @param {string} hiddenText - shown in place of a sensitive value
 * @returns {{field: string, before?: string, after?: string}[]}
 */
export default function snapshotChanges(before, after, hiddenText) {
  const oldValues = redact(before ?? {}, hiddenText);
  const newValues = redact(after ?? {}, hiddenText);
  const fields = [
    ...new Set([...Object.keys(oldValues), ...Object.keys(newValues)]),
  ];
  return fields
    .map((field) => ({
      field,
      before: toText(oldValues[field]),
      after: toText(newValues[field]),
    }))
    .filter((change) => !before || !after || change.before !== change.after);
}
