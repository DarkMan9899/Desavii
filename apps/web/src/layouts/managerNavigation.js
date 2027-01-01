/**
 * The Manager workspace's sections — the one map that draws its menu and
 * feeds its page search.
 *
 * `path` is the section's route under `/:locale/manager` ('' is the
 * Dashboard). The menu keeps apart what is about every company assigned to
 * the manager and what is about the one selected in the header. The latter
 * needs a `capability` in that company, exactly as in the Partner
 * Workspace (`partnerNavigation.js`, `routes/companyPages.jsx`): an
 * assigned manager acts as the company's Manager.
 *
 * What only a company's owner does — its profile, staff, connections and
 * AI spending — has no section here.
 */

import {
  Bell,
  Building2,
  CalendarCheck,
  CalendarRange,
  ChartColumn,
  LayoutDashboard,
  LineChart,
  ListChecks,
  Megaphone,
  MessageCircle,
  Star,
} from 'lucide-react';
import {
  PARTNER_CAPABILITIES,
  roleHasCapability,
} from '../modules/availability/index.js';

export const MANAGER_NAV_ITEMS = [
  {
    id: 'dashboard',
    path: '',
    labelKey: 'manager.nav.dashboard',
    Icon: LayoutDashboard,
  },
  {
    id: 'companies',
    groupId: 'portfolio',
    path: 'companies',
    labelKey: 'manager.nav.companies',
    Icon: Building2,
    hasRecordSearch: true,
  },
  {
    id: 'bookings-by-company',
    groupId: 'portfolio',
    path: 'bookings-by-company',
    labelKey: 'manager.nav.bookingsByCompany',
    Icon: ChartColumn,
  },
  {
    id: 'bookings',
    groupId: 'company',
    path: 'bookings',
    labelKey: 'manager.nav.bookings',
    Icon: CalendarCheck,
    capability: PARTNER_CAPABILITIES.VIEW_BOOKINGS,
    hasRecordSearch: true,
  },
  {
    id: 'calendar',
    groupId: 'company',
    path: 'calendar',
    labelKey: 'manager.nav.calendar',
    Icon: CalendarRange,
    capability: PARTNER_CAPABILITIES.VIEW_AVAILABILITY,
  },
  {
    id: 'listings',
    groupId: 'company',
    path: 'listings',
    labelKey: 'manager.nav.listings',
    Icon: ListChecks,
    capability: PARTNER_CAPABILITIES.MANAGE_LISTINGS,
    hasRecordSearch: true,
  },
  {
    id: 'reviews',
    groupId: 'company',
    path: 'reviews',
    labelKey: 'manager.nav.reviews',
    Icon: Star,
    capability: PARTNER_CAPABILITIES.RESPOND_TO_REVIEWS,
  },
  {
    id: 'analytics',
    groupId: 'company',
    path: 'analytics',
    labelKey: 'manager.nav.analytics',
    Icon: LineChart,
    capability: PARTNER_CAPABILITIES.VIEW_ANALYTICS,
  },
  {
    id: 'promotions',
    groupId: 'company',
    path: 'promotions',
    recordsPath: 'analytics/promotions',
    labelKey: 'manager.nav.promotions',
    Icon: Megaphone,
    capability: PARTNER_CAPABILITIES.VIEW_ANALYTICS,
  },
  {
    id: 'messages',
    groupId: 'personal',
    path: 'messages',
    labelKey: 'manager.nav.messages',
    Icon: MessageCircle,
  },
  {
    id: 'notifications',
    groupId: 'personal',
    path: 'notifications',
    labelKey: 'manager.nav.notifications',
    Icon: Bell,
  },
];

export const MANAGER_NAV_GROUP_ORDER = ['portfolio', 'company', 'personal'];

export function managerSectionHref(locale, item) {
  return item.path ? `/${locale}/manager/${item.path}` : `/${locale}/manager`;
}

/**
 * May this section be opened with this role in the selected company?
 * Without a company — none is assigned yet — only the sections about all
 * of them and the person's own.
 */
export function canOpenManagerSection(item, companyRole) {
  return !item.capability || roleHasCapability(companyRole, item.capability);
}
