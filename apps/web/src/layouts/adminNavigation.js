/**
 * The Admin workspace's sections — one map that both draws the sidebar
 * and decides who may open each section, so a link and the page it opens
 * can never disagree (`AdminLayout`).
 *
 * `path` is the section's route under `/:locale/admin` ('' is the
 * Dashboard); every admin route belongs to the section whose path is its
 * longest prefix (`admin/users/:id` → Users).
 *
 * `requiredPermission` mirrors the permission the section's own read
 * endpoint requires server-side, so a role never gets a link — or, via a
 * typed URL, a page — that can only fail with 403 (Phase 14.10's "a dead
 * end is not a read-only view"). A list means any one of them is enough.
 * Sections without one (Dashboard, Marketplace Config, System Health, CMS,
 * Settings, Messages, Notifications) are role-only reads: every admin-area
 * role sees them, and per-action gating happens inside each page.
 *   - Users `user.list`; Bookings `booking.view_all`; Payments
 *     `payment.view`; Audit Logs `audit.view`; Inventory
 *     `inventory.view_all`; Listings `listing.moderate`; Reviews
 *     `review.moderate`; AI Moderation `ai.admin_tools`; AI Usage
 *     `ai.usage_view` — each the gate on that page's own list endpoint.
 *   - Partners: `GET /partners/admin` accepts `partner.verify` OR
 *     `partner.moderate` (SUPPORT has neither — it used to get a 403).
 *   - Managers `manager.assign`, Blog `blog.manage`, Contact Inquiries
 *     `contact.manage`: their whole route tree requires it server-side.
 *   - Promotions: the page is ADMIN/SUPER_ADMIN-only (`requireRole`);
 *     `promotion.mark_paid` is held by exactly those two roles
 *     (MODERATOR only has `promotion.approve`).
 *
 * `hasRecordSearch` marks a list that finds its records by `?keyword=`, so
 * the page search can hand a name or number over to it.
 *
 * `groupId` places the item under a labeled sidebar section
 * (`ADMIN_NAV_GROUP_ORDER`); the Dashboard has none and leads, unlabeled.
 */

import {
  LayoutDashboard,
  Users as UsersIcon,
  Building2,
  ListChecks,
  CalendarCheck,
  CreditCard,
  Star,
  Package,
  ScrollText,
  Activity,
  SlidersHorizontal,
  FileText,
  Settings as SettingsIcon,
  ShieldAlert,
  Sparkles,
  MessageCircle,
  Bell,
  Megaphone,
  UserCog,
  Mail,
  Newspaper,
} from 'lucide-react';

export const ADMIN_NAV_ITEMS = [
  {
    id: 'dashboard',
    path: '',
    labelKey: 'admin.nav.dashboard',
    Icon: LayoutDashboard,
  },
  {
    id: 'users',
    groupId: 'people',
    path: 'users',
    labelKey: 'admin.nav.users',
    Icon: UsersIcon,
    requiredPermission: 'user.list',
    hasRecordSearch: true,
  },
  {
    id: 'partners',
    groupId: 'people',
    path: 'partners',
    labelKey: 'admin.nav.partners',
    Icon: Building2,
    requiredPermission: ['partner.verify', 'partner.moderate'],
    hasRecordSearch: true,
  },
  {
    id: 'managers',
    groupId: 'people',
    path: 'managers',
    labelKey: 'admin.nav.managers',
    Icon: UserCog,
    requiredPermission: 'manager.assign',
  },
  {
    id: 'listings',
    groupId: 'catalog',
    path: 'listings',
    labelKey: 'admin.nav.listings',
    Icon: ListChecks,
    requiredPermission: 'listing.moderate',
    hasRecordSearch: true,
  },
  {
    id: 'inventory',
    groupId: 'catalog',
    path: 'inventory',
    labelKey: 'admin.nav.inventory',
    Icon: Package,
    requiredPermission: 'inventory.view_all',
  },
  {
    id: 'marketplace-config',
    groupId: 'catalog',
    path: 'marketplace-config',
    labelKey: 'admin.nav.marketplaceConfig',
    Icon: SlidersHorizontal,
  },
  {
    id: 'bookings',
    groupId: 'bookings',
    path: 'bookings',
    labelKey: 'admin.nav.bookings',
    Icon: CalendarCheck,
    requiredPermission: 'booking.view_all',
    hasRecordSearch: true,
  },
  {
    id: 'payments',
    groupId: 'bookings',
    path: 'payments',
    labelKey: 'admin.nav.payments',
    Icon: CreditCard,
    requiredPermission: 'payment.view',
  },
  {
    id: 'reviews',
    groupId: 'moderation',
    path: 'reviews',
    labelKey: 'admin.nav.reviews',
    Icon: Star,
    requiredPermission: 'review.moderate',
  },
  {
    id: 'ai-moderation',
    groupId: 'moderation',
    path: 'ai/moderation',
    labelKey: 'admin.nav.aiModeration',
    Icon: ShieldAlert,
    requiredPermission: 'ai.admin_tools',
  },
  {
    id: 'promotions',
    groupId: 'marketing',
    path: 'promotions',
    labelKey: 'admin.nav.promotions',
    Icon: Megaphone,
    requiredPermission: 'promotion.mark_paid',
  },
  {
    id: 'cms',
    groupId: 'marketing',
    path: 'cms',
    labelKey: 'admin.nav.cms',
    Icon: FileText,
  },
  {
    id: 'blog',
    groupId: 'marketing',
    path: 'blog',
    labelKey: 'admin.nav.blog',
    Icon: Newspaper,
    requiredPermission: 'blog.manage',
  },
  {
    id: 'contact-inquiries',
    groupId: 'support',
    path: 'contact-inquiries',
    labelKey: 'admin.nav.contactInquiries',
    Icon: Mail,
    requiredPermission: 'contact.manage',
  },
  {
    id: 'messages',
    groupId: 'support',
    path: 'messages',
    labelKey: 'admin.nav.messages',
    Icon: MessageCircle,
  },
  {
    id: 'notifications',
    groupId: 'support',
    path: 'notifications',
    labelKey: 'admin.nav.notifications',
    Icon: Bell,
  },
  {
    id: 'audit-logs',
    groupId: 'system',
    path: 'audit-logs',
    labelKey: 'admin.nav.auditLogs',
    Icon: ScrollText,
    requiredPermission: 'audit.view',
  },
  {
    id: 'system-health',
    groupId: 'system',
    path: 'system-health',
    labelKey: 'admin.nav.systemHealth',
    Icon: Activity,
  },
  {
    id: 'ai-usage',
    groupId: 'system',
    path: 'ai/usage',
    labelKey: 'admin.nav.aiUsage',
    Icon: Sparkles,
    requiredPermission: 'ai.usage_view',
  },
  {
    id: 'settings',
    groupId: 'system',
    path: 'settings',
    labelKey: 'admin.nav.settings',
    Icon: SettingsIcon,
  },
];

export const ADMIN_NAV_GROUP_ORDER = [
  'people',
  'catalog',
  'bookings',
  'moderation',
  'marketing',
  'support',
  'system',
];

export function adminSectionHref(locale, item) {
  return item.path ? `/${locale}/admin/${item.path}` : `/${locale}/admin`;
}

/** May a user holding `permissions` open this section? */
export function canOpenAdminSection(item, permissions) {
  if (!item.requiredPermission) return true;
  return []
    .concat(item.requiredPermission)
    .some((permission) => permissions.includes(permission));
}
