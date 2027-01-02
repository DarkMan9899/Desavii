/** How the state of an application is coloured (`partnerOnboarding.status`). */
export const STATUS_VARIANTS = Object.freeze({
  DRAFT: 'neutral',
  PENDING: 'warning',
  NEEDS_CHANGES: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
});

/** With the platform, or approved: there is nothing for the owner to change. */
export const READ_ONLY_STATUSES = ['PENDING', 'APPROVED'];

/** Which application opens first when none is asked for: where the owner is needed. */
export const ATTENTION_ORDER = [
  'NEEDS_CHANGES',
  'REJECTED',
  'DRAFT',
  'PENDING',
  'APPROVED',
];
