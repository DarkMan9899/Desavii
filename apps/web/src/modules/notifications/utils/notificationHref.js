/**
 * The page a notification is about, inside the workspace it is read in
 * (`audience`). `null` when there is none, or when the address could not
 * tell which company it is for: a calendar connection has no page of its
 * own, only the list of the selected company.
 *
 * What happens in a company is told to its owner and, about bookings, to the
 * platform's managers assigned to it, whose notifications say so
 * (`isForManager`). These open in the Manager Workspace wherever they are
 * read, and the booking brings its company with it. Any other one that
 * somebody reads as a platform manager came to them as an owner, who may not
 * be assigned to that company, so it opens in their Partner Workspace.
 *
 * An employee is sent no notifications of their company, only their own: what
 * they read here as the owner of another company opens in their Partner
 * Workspace, what they are told as a guest in their account.
 *
 * The Moderator Workspace has pages of listings, companies and reviews, not
 * of bookings: what a moderator is told as a guest opens in their account.
 * What was decided about a company opens that company, or its application,
 * for its owner; a company given to a platform manager opens in the Manager
 * Workspace. The address names the company, because its reader can have
 * several, and the workspace selects it only if they may open it.
 *
 * A reported review opens where it is decided about: in the workspace of the
 * moderator or of the administrator.
 */

import isForManager from './isForManager.js';

const WORKSPACES = {
  customer: 'account',
  partner: 'partner',
  employee: 'employee',
  manager: 'manager',
  moderator: 'moderator',
  admin: 'admin',
};

const GUEST = 'customer';
const REVIEW_WORKSPACES = new Set([WORKSPACES.moderator, WORKSPACES.admin]);

// Where the pages of the company a notification is about are.
const COMPANY_WORKSPACES = {
  partner: 'partner',
  employee: 'partner',
  manager: 'partner',
};

// Sent only to whoever made the booking. A partner, an employee or a manager
// can also be a guest somewhere, and reads both in one list.
const GUEST_EVENTS = new Set([
  'booking.requested',
  'booking.confirmed',
  'booking.rejected',
  'booking.expired',
  'booking.completed',
  'payment.failed',
  'refund.succeeded',
]);

// Sent only to a company. Whoever works in one can read it in their own
// account too, where the record itself is not.
const COMPANY_EVENT = 'booking.created';

// Where the company a decision is about is opened.
const COMPANY_PAGES = {
  'partner.approved': 'partner',
  'partner.suspended': 'partner',
  'partner.restored': 'partner',
  'partner.rejected': 'partner/apply',
  'partner.needs_changes': 'partner/apply',
  'manager.company_assigned': 'manager',
};

function isForGuest({ event_type: type, payload }) {
  // A cancellation goes to either side and says to which.
  return GUEST_EVENTS.has(type) || payload?.audience === WORKSPACES.customer;
}

function findReviewId({ event_type: type, payload }) {
  return type === 'review.reported' ? payload?.reviewId : undefined;
}

function findBookingId({ resource_type: type, resource_id: id, payload }) {
  return type === 'booking' ? id : payload?.bookingId;
}

function findAccountPath({ event_type: type, payload }, bookingId) {
  if (bookingId) {
    const isForCompany =
      type === COMPANY_EVENT || payload?.audience === WORKSPACES.partner;
    const workspace = isForCompany ? WORKSPACES.partner : WORKSPACES.customer;
    return `${workspace}/bookings/${bookingId}`;
  }
  if (payload?.conversationId) {
    return `${WORKSPACES.customer}/messages/${payload.conversationId}`;
  }
  if (type === 'review.rejected') return `${WORKSPACES.customer}/reviews`;
  return type === 'listing.expiring_soon' ? 'partner/listings' : null;
}

function findPath(notification, audience) {
  const companyPage = COMPANY_PAGES[notification.event_type];
  if (companyPage) {
    return notification.resource_id
      ? `${companyPage}?company=${notification.resource_id}`
      : null;
  }
  const companyWorkspace = COMPANY_WORKSPACES[audience];
  const bookingId = findBookingId(notification);
  if (bookingId && isForManager(notification)) {
    return `${WORKSPACES.manager}/bookings/${bookingId}`;
  }
  const reviewId = findReviewId(notification);
  if (reviewId && REVIEW_WORKSPACES.has(audience)) {
    return `${audience}/reviews/${reviewId}`;
  }
  if (audience === WORKSPACES.moderator) {
    return bookingId && isForGuest(notification)
      ? `${WORKSPACES.customer}/bookings/${bookingId}`
      : null;
  }
  if (audience === GUEST) return findAccountPath(notification, bookingId);
  if (bookingId) {
    const workspace =
      companyWorkspace && isForGuest(notification)
        ? WORKSPACES.customer
        : (companyWorkspace ?? WORKSPACES[audience]);
    return `${workspace}/bookings/${bookingId}`;
  }
  const { conversationId, listingId } = notification.payload ?? {};
  if (conversationId && companyWorkspace) {
    return `${WORKSPACES[audience]}/messages/${conversationId}`;
  }
  if (listingId && companyWorkspace) {
    return `${companyWorkspace}/listings/${listingId}`;
  }
  return notification.event_type === 'listing.expiring_soon'
    ? 'partner/listings'
    : null;
}

export default function notificationHref(notification, audience, locale) {
  const path = findPath(notification, audience);
  return path && `/${locale}/${path}`;
}
