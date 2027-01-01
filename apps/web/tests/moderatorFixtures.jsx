/** What the API answers a moderator, and a page opened by one. */

import renderWorkspacePage, { address } from './renderWorkspacePage.jsx';

export { address };

export const MODERATOR = {
  isAuthenticated: true,
  user: { id: 40, first_name: 'Mane', last_name: 'Petrosyan' },
  roles: ['MODERATOR'],
  permissions: [
    'listing.moderate',
    'partner.verify',
    'partner.moderate',
    'review.moderate',
  ],
};

const SEEN = '2026-12-20T10:00:00.000Z';

export const LISTING = {
  id: 7,
  partner_id: 3,
  partner_display_name: 'Ararat Travel',
  listing_type: 'RESTAURANT',
  title: 'Sevan Terrace',
  status: 'PENDING_REVIEW',
  moderation_status: 'PENDING',
  created_at: SEEN,
  updated_at: SEEN,
};
export const LISTING_DETAIL = {
  ...LISTING,
  slug: 'sevan-terrace',
  category_ids: [5],
  translations: [
    {
      language_code: 'hy',
      title: 'Sevan Terrace',
      short_description: 'Lake fish',
      description: 'Fish from the lake.',
    },
  ],
  media: [],
  attributes: [],
  amenities: [],
  policies: null,
  location: null,
  pricing: null,
};
export const COMPANY = {
  id: 3,
  display_name: 'Ararat Travel',
  legal_name: 'Ararat Travel LLC',
  slug: 'ararat-travel',
  email: 'hello@ararat.example',
  verification_status: 'PENDING',
  moderation_status: 'PENDING',
  listing_count: 0,
  published_listing_count: 0,
  created_at: SEEN,
  updated_at: SEEN,
};
export const REVIEW = {
  id: 9,
  customer_user_id: 55,
  customer_display_name: 'Ana Smith',
  listing_id: 7,
  listing_title: 'Sevan Terrace',
  partner_id: 3,
  partner_name: 'Ararat Travel',
  rating: 2,
  title: null,
  content: 'The fish was cold.',
  status: 'APPROVED',
  report_count: 2,
  open_report_count: 2,
  moderated_at: null,
  moderated_by_name: null,
  moderation_notes: null,
  created_at: SEEN,
  updated_at: SEEN,
  reports: [
    {
      id: 1,
      reason: 'FAKE',
      details: 'Never stayed',
      reporter_user_id: 38,
      created_at: SEEN,
      resolved_at: null,
    },
    {
      id: 2,
      reason: 'SPAM',
      details: null,
      reporter_user_id: 39,
      created_at: SEEN,
      resolved_at: '2026-12-21T10:00:00.000Z',
    },
  ],
};
export const DECISION = {
  id: 90,
  subject: 'COMPANY',
  action: 'partner.verification_status_changed',
  target_id: 3,
  decision: 'REJECTED',
  previous: 'PENDING',
  notes: 'The website belongs to another company.',
  closed_reports: 0,
  listing_title: null,
  company_name: 'Ararat Travel',
  actor_name: 'QA Admin',
  created_at: SEEN,
};

/** One page of a list, the last one. */
export const pageOf = (...rows) => ({
  success: true,
  data: rows,
  meta: { next_cursor: null },
});

/** The refusal after somebody else decided first. */
export const recordChanged = () =>
  Object.assign(new Error('Changed.'), {
    status: 409,
    code: 'RECORD_CHANGED',
  });

/** @param {{path: string, url?: string, auth?: object}} options */
export default function renderModeratorPage(page, { auth, ...options }) {
  return renderWorkspacePage(page, {
    workspace: 'moderator',
    auth: { ...MODERATOR, ...auth },
    ...options,
  });
}
