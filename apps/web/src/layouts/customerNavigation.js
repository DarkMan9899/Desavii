/**
 * The customer account's sections — the one map that draws its menu on
 * every screen size.
 *
 * `path` is the section's route under `/:locale/account` ('' is the
 * Overview). `tabLabelKey` marks the few that stay in the bar at the bottom
 * of a phone, under a name short enough for it; all of them are in the menu
 * the bar opens.
 *
 * Payments has no entry while the platform takes none: its page would
 * always be empty, and a booking shows its own payment.
 */

import {
  Bell,
  CalendarCheck,
  Heart,
  House,
  LifeBuoy,
  MessageCircle,
  Route,
  Settings,
  ShieldCheck,
  Star,
  UserRound,
} from 'lucide-react';

export const CUSTOMER_NAV_ITEMS = [
  {
    id: 'overview',
    path: '',
    labelKey: 'account.nav.dashboard',
    tabLabelKey: 'account.tabs.overview',
    Icon: House,
  },
  {
    id: 'bookings',
    groupId: 'trips',
    path: 'bookings',
    labelKey: 'account.nav.bookings',
    tabLabelKey: 'account.tabs.bookings',
    Icon: CalendarCheck,
  },
  {
    id: 'favorites',
    groupId: 'trips',
    path: 'favorites',
    labelKey: 'account.nav.favorites',
    tabLabelKey: 'account.tabs.favorites',
    Icon: Heart,
  },
  {
    id: 'trip-planner',
    groupId: 'trips',
    path: 'trip-planner',
    labelKey: 'account.nav.tripPlanner',
    Icon: Route,
  },
  {
    id: 'reviews',
    groupId: 'trips',
    path: 'reviews',
    labelKey: 'account.nav.reviews',
    Icon: Star,
  },
  {
    id: 'messages',
    groupId: 'inbox',
    path: 'messages',
    labelKey: 'account.nav.messages',
    tabLabelKey: 'account.tabs.messages',
    Icon: MessageCircle,
  },
  {
    id: 'notifications',
    groupId: 'inbox',
    path: 'notifications',
    labelKey: 'account.nav.notifications',
    Icon: Bell,
  },
  {
    id: 'profile',
    groupId: 'account',
    path: 'profile',
    labelKey: 'account.nav.profile',
    Icon: UserRound,
  },
  {
    id: 'security',
    groupId: 'account',
    path: 'security',
    labelKey: 'account.nav.security',
    Icon: ShieldCheck,
  },
  {
    id: 'settings',
    groupId: 'account',
    path: 'settings',
    labelKey: 'account.nav.settings',
    Icon: Settings,
  },
  {
    id: 'support',
    groupId: 'account',
    path: 'support',
    labelKey: 'account.nav.support',
    Icon: LifeBuoy,
  },
];

export const CUSTOMER_NAV_GROUP_ORDER = ['trips', 'inbox', 'account'];

export function customerSectionHref(locale, item) {
  return item.path ? `/${locale}/account/${item.path}` : `/${locale}/account`;
}
