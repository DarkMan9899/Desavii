/**
 * The Employee workspace's sections — the one map that draws its menu and
 * feeds its page search.
 *
 * `path` is the section's route under `/:locale/employee` ('' is the
 * Dashboard); `capability` is what its page needs in the selected company,
 * exactly as in the Partner Workspace (`partnerNavigation.js`).
 *
 * What an employee may only read — the listings and the company — stands
 * apart from the daily work. What belongs to the company's Owner and
 * Managers (prices, promotions, analytics, staff, connections, finances)
 * has no section here.
 */

import {
  Bell,
  Building2,
  CalendarCheck,
  CalendarClock,
  CalendarRange,
  LayoutDashboard,
  ListChecks,
  MessageCircle,
  UserCog,
} from 'lucide-react';
import {
  PARTNER_CAPABILITIES,
  roleHasCapability,
} from '../modules/availability/index.js';

export const EMPLOYEE_NAV_ITEMS = [
  {
    id: 'dashboard',
    path: '',
    labelKey: 'employee.nav.dashboard',
    Icon: LayoutDashboard,
  },
  {
    id: 'schedule',
    groupId: 'work',
    path: 'schedule',
    labelKey: 'employee.nav.schedule',
    Icon: CalendarClock,
    capability: PARTNER_CAPABILITIES.VIEW_BOOKINGS,
  },
  {
    id: 'bookings',
    groupId: 'work',
    path: 'bookings',
    labelKey: 'employee.nav.bookings',
    Icon: CalendarCheck,
    capability: PARTNER_CAPABILITIES.VIEW_BOOKINGS,
    hasRecordSearch: true,
  },
  {
    id: 'calendar',
    groupId: 'work',
    path: 'calendar',
    labelKey: 'employee.nav.calendar',
    Icon: CalendarRange,
    capability: PARTNER_CAPABILITIES.VIEW_AVAILABILITY,
  },
  {
    id: 'messages',
    groupId: 'communication',
    path: 'messages',
    labelKey: 'employee.nav.messages',
    Icon: MessageCircle,
  },
  {
    id: 'notifications',
    groupId: 'communication',
    path: 'notifications',
    labelKey: 'employee.nav.notifications',
    Icon: Bell,
  },
  {
    id: 'listings',
    groupId: 'reference',
    path: 'listings',
    labelKey: 'employee.nav.listings',
    Icon: ListChecks,
    capability: PARTNER_CAPABILITIES.VIEW_LISTINGS,
    hasRecordSearch: true,
  },
  {
    id: 'company',
    groupId: 'reference',
    path: 'company',
    labelKey: 'employee.nav.company',
    Icon: Building2,
  },
  {
    id: 'account',
    groupId: 'personal',
    path: 'account',
    labelKey: 'employee.nav.account',
    Icon: UserCog,
  },
];

export const EMPLOYEE_NAV_GROUP_ORDER = [
  'work',
  'communication',
  'reference',
  'personal',
];

export function employeeSectionHref(locale, item) {
  return item.path ? `/${locale}/employee/${item.path}` : `/${locale}/employee`;
}

/** May somebody with this role in the selected company open this section? */
export function canOpenEmployeeSection(item, companyRole) {
  return !item.capability || roleHasCapability(companyRole, item.capability);
}
