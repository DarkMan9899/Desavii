/**
 * A company's description in three languages. What is stored and what is
 * shown are two things: a form edits each language exactly as it was
 * written, and a reader whose language has no text sees another one. The
 * second never ends up in the first.
 */

import { SUPPORTED_LOCALES } from '../translations/supportedLocales.js';

/** What the server accepts at most, in each language. */
export const DESCRIPTION_MAX_LENGTH = 5000;

// Whose text stands in for a missing one: the same order as the server's
// (`DISPLAYED_DESCRIPTION`), which starts with its default language.
const FALLBACK_ORDER = ['en', 'hy', 'ru'];

/**
 * @param {Array<{language_code: string, description: string|null}>} [translations]
 * @returns {Record<string, string>} the stored text of every language, empty
 *   where there is none
 */
export function toDescriptions(translations = []) {
  const stored = new Map(
    translations.map((translation) => [
      translation.language_code,
      translation.description,
    ]),
  );
  return Object.fromEntries(
    SUPPORTED_LOCALES.map((code) => [code, stored.get(code) ?? '']),
  );
}

/** The languages whose text was changed, with the new text. */
export function changedDescriptions(descriptions, saved) {
  return Object.fromEntries(
    SUPPORTED_LOCALES.filter((code) => descriptions[code] !== saved[code]).map(
      (code) => [code, descriptions[code]],
    ),
  );
}

/** The language a reader of this one is shown; none without any text. */
export function shownDescriptionLanguage(descriptions, language) {
  return [language, ...FALLBACK_ORDER].find((code) =>
    descriptions[code]?.trim(),
  );
}

/** The text a reader of this language is shown; empty without any. */
export function findShownDescription(translations, language) {
  const descriptions = toDescriptions(translations);
  return descriptions[shownDescriptionLanguage(descriptions, language)] ?? '';
}
