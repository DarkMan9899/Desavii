/** The company application as a form (`/partners/applications`). */

import getLocalizedTranslation from '../../listings/utils/getLocalizedTranslation.js';

/** The backend allows one of these per account (`partnerService.js`). */
export const IN_PROGRESS_STATUSES = ['DRAFT', 'PENDING', 'NEEDS_CHANGES'];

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
  description: 5000,
});

export function toFormValues(application, locale) {
  return {
    displayName: application?.display_name ?? '',
    legalName: application?.legal_name ?? '',
    email: application?.email ?? '',
    phone: application?.phone ?? '',
    website: application?.website ?? '',
    description:
      getLocalizedTranslation(application?.translations, locale)?.description ??
      '',
  };
}
