/**
 * What each status of a marketplace record means at a glance: its badge
 * color and its label. The label always says the status in words; the color
 * only repeats it.
 */

const MODERATION_VARIANTS = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  FLAGGED: 'danger',
};

export const RECORD_STATUS_KINDS = Object.freeze({
  user: {
    labelKey: 'admin.users.status',
    variants: {
      ACTIVE: 'success',
      SUSPENDED: 'warning',
      BANNED: 'danger',
      PENDING_DELETION: 'neutral',
    },
  },
  partnerVerification: {
    labelKey: 'admin.partners.verificationStatus',
    variants: {
      DRAFT: 'neutral',
      PENDING: 'warning',
      NEEDS_CHANGES: 'info',
      APPROVED: 'success',
      REJECTED: 'danger',
    },
  },
  partnerModeration: {
    labelKey: 'admin.partners.moderationStatus',
    variants: MODERATION_VARIANTS,
  },
  listing: {
    labelKey: 'admin.listingModeration.status',
    variants: {
      DRAFT: 'neutral',
      PENDING_REVIEW: 'warning',
      PUBLISHED: 'success',
      UNPUBLISHED: 'neutral',
      ARCHIVED: 'neutral',
    },
  },
  listingModeration: {
    labelKey: 'admin.listingModeration.moderationStatus',
    variants: MODERATION_VARIANTS,
  },
  review: {
    labelKey: 'admin.reviewModeration.moderationStatus',
    variants: MODERATION_VARIANTS,
  },
  booking: {
    labelKey: 'bookings.status',
    // The customer's own wording is "Cancelled by you".
    labelKeys: {
      CANCELLED_BY_CUSTOMER: 'bookings.status.partner.CANCELLED_BY_CUSTOMER',
    },
    variants: {
      DRAFT: 'neutral',
      PENDING_VENDOR: 'warning',
      CONFIRMED: 'success',
      REJECTED: 'danger',
      CANCELLED_BY_CUSTOMER: 'neutral',
      CANCELLED_BY_VENDOR: 'neutral',
      COMPLETED: 'info',
      NO_SHOW: 'danger',
      EXPIRED: 'neutral',
    },
  },
  payment: {
    labelKey: 'payments.status',
    variants: {
      CREATED: 'neutral',
      REQUIRES_ACTION: 'warning',
      PROCESSING: 'warning',
      AUTHORIZED: 'info',
      SUCCEEDED: 'success',
      FAILED: 'danger',
      CANCELLED: 'neutral',
      PARTIALLY_REFUNDED: 'warning',
      REFUNDED: 'neutral',
    },
  },
  connection: {
    labelKey: 'admin.inventory.connections.statuses',
    variants: {
      ACTIVE: 'success',
      ERROR: 'danger',
      PAUSED: 'warning',
      DISCONNECTED: 'neutral',
    },
  },
  connectionSync: {
    labelKey: 'partner.connections.syncStatuses',
    variants: { SUCCESS: 'success', PARTIAL: 'warning', FAILED: 'danger' },
  },
  promotion: {
    labelKey: 'advertising.statuses',
    variants: {
      REQUEST_SUBMITTED: 'warning',
      AWAITING_OFFLINE_PAYMENT: 'warning',
      PAID_MANUAL: 'info',
      APPROVED: 'info',
      SCHEDULED: 'info',
      ACTIVE: 'success',
      PAUSED: 'neutral',
      EXPIRED: 'neutral',
      REJECTED: 'danger',
      CANCELLED: 'neutral',
    },
  },
  inquiry: {
    labelKey: 'contact.statuses',
    variants: { NEW: 'warning', RESOLVED: 'success' },
  },
  cmsPage: {
    labelKey: 'admin.cms',
    variants: { published: 'success', unpublished: 'neutral' },
  },
  blogPost: {
    labelKey: 'blog.statuses',
    variants: {
      DRAFT: 'neutral',
      SCHEDULED: 'warning',
      PUBLISHED: 'success',
      ARCHIVED: 'neutral',
    },
  },
  service: {
    labelKey: 'admin.systemHealth.status',
    variants: { up: 'success', down: 'danger' },
  },
  refund: {
    labelKey: 'admin.bookingDetail.refundStatusValue',
    variants: {
      REQUIRES_MANUAL_REVIEW: 'warning',
      AUTO_REFUNDED: 'success',
      MANUALLY_REFUNDED: 'success',
      RESOLVED_NO_REFUND: 'neutral',
      REFUND_FAILED: 'danger',
    },
  },
});

/** @returns {string} the translation key that names a status in words */
export function statusLabelKey(kind, status) {
  const { labelKey, labelKeys } = RECORD_STATUS_KINDS[kind];
  return labelKeys?.[status] ?? `${labelKey}.${status}`;
}

/** The statuses of a kind as filter options, in the order they are listed. */
export function statusOptions(t, kind, statuses) {
  return statuses.map((status) => ({
    value: status,
    label: t(statusLabelKey(kind, status)),
  }));
}
