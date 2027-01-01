/**
 * The Partner workspace's sections — the one map that draws its menu and
 * feeds its page search.
 *
 * `path` is the section's route under `/:locale/partner` ('' is the
 * Dashboard). `capability` is what the section's page needs in the active
 * company; it mirrors the matrix the API enforces and the
 * `RequirePartnerCapability` of the section's route (`routes/index.jsx`),
 * so the menu never leads to a page that would be refused. Sections
 * without one are open to every member of the company.
 *
 * `hasRecordSearch` marks a list that finds its records by `?keyword=`.
 *
 * What belongs to one listing — its rooms, menu, catalog, opening hours —
 * is reached from the listing, not from here.
 */

import {
  Bell,
  Building2,
  CalendarCheck,
  CalendarRange,
  LayoutDashboard,
  LineChart,
  ListChecks,
  Megaphone,
  MessageCircle,
  Plug,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import {
  PARTNER_CAPABILITIES,
  roleHasCapability,
} from '../modules/availability/index.js';

export const PARTNER_NAV_ITEMS = [
  {
    id: 'dashboard',
    path: '',
    labelKey: 'partner.nav.dashboard',
    Icon: LayoutDashboard,
  },
  {
    id: 'bookings',
    groupId: 'daily',
    path: 'bookings',
    labelKey: 'partner.nav.bookings',
    Icon: CalendarCheck,
    capability: PARTNER_CAPABILITIES.VIEW_BOOKINGS,
    hasRecordSearch: true,
  },
  {
    id: 'calendar',
    groupId: 'daily',
    path: 'calendar',
    labelKey: 'partner.nav.calendar',
    Icon: CalendarRange,
    capability: PARTNER_CAPABILITIES.VIEW_AVAILABILITY,
  },
  {
    id: 'messages',
    groupId: 'daily',
    path: 'messages',
    labelKey: 'partner.nav.messages',
    Icon: MessageCircle,
  },
  {
    id: 'notifications',
    groupId: 'daily',
    path: 'notifications',
    labelKey: 'partner.nav.notifications',
    Icon: Bell,
  },
  {
    id: 'listings',
    groupId: 'offer',
    path: 'listings',
    labelKey: 'partner.nav.listings',
    Icon: ListChecks,
    capability: PARTNER_CAPABILITIES.MANAGE_LISTINGS,
    hasRecordSearch: true,
  },
  {
    id: 'reviews',
    groupId: 'offer',
    path: 'reviews',
    labelKey: 'partner.nav.reviews',
    Icon: Star,
    capability: PARTNER_CAPABILITIES.RESPOND_TO_REVIEWS,
  },
  {
    id: 'analytics',
    groupId: 'growth',
    path: 'analytics',
    labelKey: 'partner.nav.analytics',
    Icon: LineChart,
    capability: PARTNER_CAPABILITIES.VIEW_ANALYTICS,
  },
  {
    id: 'promotions',
    groupId: 'growth',
    path: 'promotions',
    recordsPath: 'analytics/promotions',
    labelKey: 'partner.nav.promotions',
    Icon: Megaphone,
    capability: PARTNER_CAPABILITIES.VIEW_ANALYTICS,
  },
  {
    id: 'profile',
    groupId: 'company',
    path: 'profile',
    labelKey: 'partner.nav.profile',
    Icon: Building2,
  },
  {
    id: 'staff',
    groupId: 'company',
    path: 'staff',
    labelKey: 'partner.nav.staff',
    Icon: Users,
  },
  {
    id: 'connections',
    groupId: 'company',
    path: 'connections',
    labelKey: 'partner.nav.connections',
    Icon: Plug,
    capability: PARTNER_CAPABILITIES.MANAGE_CONNECTIONS,
  },
  {
    id: 'ai-usage',
    groupId: 'company',
    path: 'ai/usage',
    labelKey: 'partner.nav.aiUsage',
    Icon: Sparkles,
    capability: PARTNER_CAPABILITIES.VIEW_FINANCES,
  },
];

/** Daily work first, the company's own affairs last. */
export const PARTNER_NAV_GROUP_ORDER = ['daily', 'offer', 'growth', 'company'];

export function partnerSectionHref(locale, item) {
  return item.path ? `/${locale}/partner/${item.path}` : `/${locale}/partner`;
}

/** May a member with this role in the active company open this section? */
export function canOpenPartnerSection(item, companyRole) {
  return !item.capability || roleHasCapability(companyRole, item.capability);
}
