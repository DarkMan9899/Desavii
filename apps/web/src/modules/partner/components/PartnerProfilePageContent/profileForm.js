/**
 * The company profile as a form, and back. A description is kept per
 * language, exactly as it was written: a language without one is empty,
 * never filled with another language's text.
 */

import { SUPPORTED_LOCALES } from '../../../../translations/i18n.js';

export const SOCIAL_PLATFORMS = [
  'facebook',
  'instagram',
  'x',
  'youtube',
  'tiktok',
  'linkedin',
];

/** What the server accepts at most (`partnerValidators.js`). */
export const PROFILE_TEXT_LIMITS = Object.freeze({
  displayName: 255,
  email: 255,
  phone: 30,
  address: 255,
  description: 5000,
});

const fromKeys = (keys, read) =>
  Object.fromEntries(keys.map((key) => [key, read(key) ?? '']));

export function toFormValues(profile) {
  const descriptions = new Map(
    (profile.translations ?? []).map((translation) => [
      translation.language_code,
      translation.description,
    ]),
  );
  return {
    displayName: profile.display_name ?? '',
    email: profile.email ?? '',
    phone: profile.phone ?? '',
    website: profile.website ?? '',
    descriptions: fromKeys(SUPPORTED_LOCALES, (code) => descriptions.get(code)),
    socialLinks: fromKeys(
      SOCIAL_PLATFORMS,
      (platform) => profile.social_links?.[platform],
    ),
  };
}

/**
 * @param {object} values - the whole form
 * @param {object} saved - the form as it was loaded
 * @returns {{details: object, descriptions: Array<{locale: string, description: string}>}}
 *   only the languages whose text was changed
 */
export function toProfileChanges(values, saved) {
  const { descriptions, ...details } = values;
  return {
    details,
    descriptions: SUPPORTED_LOCALES.filter(
      (code) => descriptions[code] !== saved.descriptions[code],
    ).map((code) => ({ locale: code, description: descriptions[code] })),
  };
}
