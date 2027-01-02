/**
 * What waits for a decision, in the words of each list's own filters. The
 * lists open like this, the Dashboard links and previews use the same, and
 * the server counts by the same conditions, so a number and its list agree.
 *
 * The longest waiting come first.
 */

export const QUEUE_SORT = 'oldest';

export const LISTING_QUEUE = Object.freeze({
  status: 'PENDING_REVIEW',
  sort: QUEUE_SORT,
});
export const COMPANY_QUEUE = Object.freeze({
  verificationStatus: 'PENDING',
  sort: QUEUE_SORT,
});
export const REVIEW_QUEUE = Object.freeze({
  moderationStatus: 'PENDING',
  sort: QUEUE_SORT,
});
export const REPORT_QUEUE = Object.freeze({
  hasOpenReports: true,
  sort: QUEUE_SORT,
});

/** How many waiting records a preview shows, and "next" looks through. */
export const QUEUE_PREVIEW_SIZE = 3;
