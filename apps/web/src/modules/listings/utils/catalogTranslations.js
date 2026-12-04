/**
 * Phase B5 — the catalog editor's per-language text (HY/EN/RU) to and from
 * the API's `translations` object. A language left blank is not sent when
 * creating; when editing, a language that existed and is now blank is sent
 * as `null` (removed) — the API keeps at least one language.
 */

import { SUPPORTED_LOCALES } from '../../../translations/i18n.js';

/** Form state: one `{ title, description }` per supported language. */
export function toTranslationFormState(translations, withDescription) {
  return Object.fromEntries(
    SUPPORTED_LOCALES.map((code) => [
      code,
      {
        title: translations?.[code]?.title ?? '',
        ...(withDescription
          ? { description: translations?.[code]?.description ?? '' }
          : {}),
      },
    ]),
  );
}

/** The `translations` request body for the filled languages. */
export function toTranslationsPayload(
  formState,
  { existing = {}, withDescription },
) {
  const payload = {};
  SUPPORTED_LOCALES.forEach((code) => {
    const title = formState[code].title.trim();
    if (title) {
      const description = withDescription
        ? formState[code].description.trim()
        : undefined;
      payload[code] = withDescription
        ? { title, description: description === '' ? null : description }
        : { title };
    } else if (existing[code]) {
      payload[code] = null;
    }
  });
  return payload;
}

export function hasAnyTitle(formState) {
  return SUPPORTED_LOCALES.some((code) => formState[code].title.trim() !== '');
}

/** The text to show the partner now: the UI language, else any written one. */
export function pickEditorText(translations, locale) {
  return (
    translations?.[locale] ??
    SUPPORTED_LOCALES.map((code) => translations?.[code]).find(Boolean) ??
    null
  );
}
