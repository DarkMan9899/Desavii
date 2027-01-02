/**
 * The Moderator workspace's sections — the one map that draws its menu and
 * feeds its page search, and that `ModeratorLayout` checks an address
 * against.
 *
 * `path` is the section's route under `/:locale/moderator` ('' is the
 * Dashboard), `permissions` the platform permissions of which any one opens
 * it. The API decides again on every request.
 *
 * `countKey` names the number of `GET /admin/moderation/queues` that says
 * how much waits there. `recordFilters` widens a list to all its records
 * when the header's search opens it: by itself it shows only the queue.
 */

import {
  Bell,
  Building2,
  Flag,
  History,
  LayoutDashboard,
  ListChecks,
  Star,
  UserCog,
} from 'lucide-react';

const LISTING_PERMISSIONS = ['listing.moderate'];
const COMPANY_PERMISSIONS = ['partner.verify', 'partner.moderate'];
const REVIEW_PERMISSIONS = ['review.moderate'];

export const MODERATOR_NAV_ITEMS = [
  {
    id: 'dashboard',
    path: '',
    labelKey: 'moderator.nav.dashboard',
    Icon: LayoutDashboard,
  },
  {
    id: 'listings',
    groupId: 'queues',
    path: 'listings',
    labelKey: 'moderator.nav.listings',
    Icon: ListChecks,
    permissions: LISTING_PERMISSIONS,
    countKey: 'listings',
    hasRecordSearch: true,
    recordFilters: { status: '' },
  },
  {
    id: 'companies',
    groupId: 'queues',
    path: 'companies',
    labelKey: 'moderator.nav.companies',
    Icon: Building2,
    permissions: COMPANY_PERMISSIONS,
    countKey: 'companies',
    hasRecordSearch: true,
    recordFilters: { verificationStatus: '' },
  },
  {
    id: 'reviews',
    groupId: 'queues',
    path: 'reviews',
    labelKey: 'moderator.nav.reviews',
    Icon: Star,
    permissions: REVIEW_PERMISSIONS,
    countKey: 'reviews',
    hasRecordSearch: true,
    recordFilters: { moderationStatus: '' },
  },
  {
    id: 'reports',
    groupId: 'queues',
    path: 'reports',
    labelKey: 'moderator.nav.reports',
    Icon: Flag,
    permissions: REVIEW_PERMISSIONS,
    countKey: 'reported_reviews',
  },
  {
    id: 'history',
    groupId: 'records',
    path: 'history',
    labelKey: 'moderator.nav.history',
    Icon: History,
    permissions: [
      ...LISTING_PERMISSIONS,
      ...COMPANY_PERMISSIONS,
      ...REVIEW_PERMISSIONS,
    ],
  },
  {
    id: 'notifications',
    groupId: 'personal',
    path: 'notifications',
    labelKey: 'moderator.nav.notifications',
    Icon: Bell,
  },
  {
    id: 'account',
    groupId: 'personal',
    path: 'account',
    labelKey: 'moderator.nav.account',
    Icon: UserCog,
  },
];

export const MODERATOR_NAV_GROUP_ORDER = ['queues', 'records', 'personal'];

export function moderatorSectionHref(locale, item) {
  return item.path
    ? `/${locale}/moderator/${item.path}`
    : `/${locale}/moderator`;
}

export function canOpenModeratorSection(item, permissions) {
  return (
    !item.permissions ||
    item.permissions.some((key) => permissions.includes(key))
  );
}
