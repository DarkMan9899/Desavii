/** The company application as a form (`/partners/applications`). */

import {
  changedDescriptions,
  toDescriptions,
} from '../../../utils/companyDescription.js';

/** What the server needs before it takes an application for review. */
export const REQUIRED_TO_SUBMIT = [
  'displayName',
  'legalName',
  'email',
  'phone',
];

/** What the server accepts at most (`partnerValidators.js`). */
export const APPLICATION_TEXT_LIMITS = Object.freeze({
  displayName: 255,
  legalName: 255,
  email: 255,
  phone: 30,
  website: 255,
});

export function toFormValues(application) {
  return {
    displayName: application?.display_name ?? '',
    legalName: application?.legal_name ?? '',
    email: application?.email ?? '',
    phone: application?.phone ?? '',
    website: application?.website ?? '',
    descriptions: toDescriptions(application?.translations),
  };
}

/**
 * What to send: every field, and of the descriptions only the languages
 * whose text was changed.
 * @param {object} values - the whole form
 * @param {object} saved - the form as it was loaded
 */
export function toApplicationData(values, saved) {
  return {
    ...values,
    descriptions: changedDescriptions(values.descriptions, saved.descriptions),
  };
}
