/**
 * Where the records of the Admin and Moderator Workspaces live, and the
 * permission each page needs. A link to a record is offered only to someone
 * who can open it, in the workspace they are in; the route and the API
 * check the same right again.
 *
 * `moderatorPath` is set for the records a moderator decides on: the other
 * ones have no page in the Moderator Workspace, whatever else its reader may
 * be allowed to do elsewhere.
 */

import { STAFF_WORKSPACES } from '../../../hooks/useStaffWorkspace.js';

export const ADMIN_RECORDS = Object.freeze({
  user: { path: 'users', permissions: ['user.view'] },
  partner: {
    path: 'partners',
    moderatorPath: 'companies',
    permissions: ['partner.verify', 'partner.moderate'],
  },
  listing: {
    path: 'listings',
    moderatorPath: 'listings',
    permissions: ['listing.moderate'],
  },
  booking: { path: 'bookings', permissions: ['booking.view_all'] },
  payment: { path: 'payments', permissions: ['payment.view'] },
  review: {
    path: 'reviews',
    moderatorPath: 'reviews',
    permissions: ['review.moderate'],
  },
  manager: { path: 'managers', permissions: ['manager.assign'] },
  cms_page: { path: 'cms', permissions: null },
});

const pathIn = (workspace, { path, moderatorPath }) =>
  workspace === STAFF_WORKSPACES.MODERATOR ? moderatorPath : path;

/**
 * @returns {boolean} whether these permissions open records of this kind in
 *   this workspace
 */
export function canOpenRecord(
  kind,
  permissions,
  workspace = STAFF_WORKSPACES.ADMIN,
) {
  const record = ADMIN_RECORDS[kind];
  if (!record || !pathIn(workspace, record)) return false;
  return (
    record.permissions === null ||
    record.permissions.some((key) => permissions.includes(key))
  );
}

/** @returns {string} the address of one record */
export function recordHref(
  locale,
  kind,
  id,
  workspace = STAFF_WORKSPACES.ADMIN,
) {
  return `/${locale}/${workspace}/${pathIn(workspace, ADMIN_RECORDS[kind])}/${id}`;
}
