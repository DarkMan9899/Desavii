/** What decisions are about, and the kind of status each action changes. */

export const SUBJECTS = Object.freeze({
  LISTING: 'LISTING',
  COMPANY: 'COMPANY',
  REVIEW: 'REVIEW',
});

export const DECISIONS = Object.freeze([
  'APPROVED',
  'REJECTED',
  'NEEDS_CHANGES',
  'FLAGGED',
]);

/** The record a subject opens (`RecordLink`). */
export const RECORD_KINDS = Object.freeze({
  LISTING: 'listing',
  COMPANY: 'partner',
  REVIEW: 'review',
});

/** The statuses behind an audit action (`recordStatus.js`). */
export const STATUS_KINDS = Object.freeze({
  'listing.moderation_status_changed': 'listingModeration',
  'partner.verification_status_changed': 'partnerVerification',
  'partner.moderation_status_changed': 'partnerModeration',
  'review.moderation_status_changed': 'review',
});
