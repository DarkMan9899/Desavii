/**
 * The `LIKE` pattern for "contains this text", where `%`, `_` and `\` typed
 * by a person are plain characters and not wildcards.
 */
export function containsPattern(text) {
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`;
}
