/**
 * PartnerLayout — FRONTEND_ARCHITECTURE.md §5.4: same sidebar mechanics
 * as `CustomerAccountLayout`, Wide container. Phase 9 (Partner Dashboard)
 * fills out the nav with the four routes that now actually exist
 * (Overview/Listings/Bookings/Calendar) and adopts
 * `CustomerAccountLayout`'s longest-matching-prefix `activeItemId` logic
 * (this phase adds nested routes like `partner/bookings/:id`, which the
 * previous exact-match check would never highlight).
 *
 * Composed behind `RequireAuth` + `RequirePartner` (`routes/index.jsx`).
 * Phase 1.5 (multi-company): `PartnerCompanySwitcher` sits under the
 * identity card, and the routed page is keyed by the active company id
 * so changing company remounts it: no page-local state (filters, open
 * forms, a selected listing) carries over into another company.
 *
 * 2026 Partner Workspace redesign: each nav item carries a `lucide-react`
 * icon, and `PartnerWorkspaceIdentity` sits above the nav (the placement
 * of `CustomerAccountLayout`'s `AccountIdentityCard`, with its own
 * restrained navy styling; see that component's header). `Sidebar` keeps
 * its default variant, not `premium` (the Customer Account language):
 * this workspace's calmer, denser, operational register is that default.
 */

import { Outlet, useParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  ListChecks,
  CalendarCheck,
  CalendarRange,
  Plug,
  Building2,
  Users,
  MessageCircle,
  Bell,
  Sparkles,
  LineChart,
} from 'lucide-react';
import { Sidebar } from '@desavii/ui/components/navigation';
import { Container } from '@desavii/ui/components/layout';
import AppLayout from './AppLayout.jsx';
import Header from '../components/Header/Header.jsx';
import UserMenu from '../components/UserMenu/UserMenu.jsx';
import LanguageSwitcher from '../components/LanguageSwitcher/LanguageSwitcher.jsx';
import RouterLink from '../components/RouterLink.jsx';
import { NotificationBell } from '../modules/notifications/index.js';
import { MessagingBell } from '../modules/messaging/index.js';
import { AiAssistantTrigger } from '../modules/ai/index.js';
import {
  PartnerCompanySwitcher,
  PartnerWorkspaceIdentity,
} from '../modules/partner/index.js';
import {
  roleHasCapability,
  PARTNER_CAPABILITIES,
} from '../modules/availability/index.js';
import { usePartnerContext } from '../contexts/PartnerContext.jsx';
import useNoIndex from '../seo/useNoIndex.js';
import findActiveNavItemId from '../utils/navigationMatch.js';
import styles from './PartnerLayout.module.scss';

export default function PartnerLayout() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const location = useLocation();
  const { activePartner } = usePartnerContext();
  useNoIndex();

  // Phase 1.4 (D24): an item with a `capability` is offered only to a
  // company role that holds it — the same matrix the API enforces and
  // `RequirePartnerCapability` applies to a direct visit, so the nav never
  // leads a Manager or Employee to a page that would be refused.
  const navItems = [
    {
      id: 'dashboard',
      label: t('partner.nav.dashboard'),
      href: `/${locale}/partner`,
      icon: <LayoutDashboard aria-hidden="true" focusable="false" />,
    },
    {
      id: 'listings',
      label: t('partner.nav.listings'),
      href: `/${locale}/partner/listings`,
      icon: <ListChecks aria-hidden="true" focusable="false" />,
      capability: PARTNER_CAPABILITIES.MANAGE_LISTINGS,
    },
    {
      id: 'bookings',
      label: t('partner.nav.bookings'),
      href: `/${locale}/partner/bookings`,
      icon: <CalendarCheck aria-hidden="true" focusable="false" />,
      capability: PARTNER_CAPABILITIES.VIEW_BOOKINGS,
    },
    {
      id: 'calendar',
      label: t('partner.nav.calendar'),
      href: `/${locale}/partner/calendar`,
      icon: <CalendarRange aria-hidden="true" focusable="false" />,
      capability: PARTNER_CAPABILITIES.VIEW_AVAILABILITY,
    },
    {
      id: 'analytics',
      label: t('partner.nav.analytics'),
      href: `/${locale}/partner/analytics`,
      icon: <LineChart aria-hidden="true" focusable="false" />,
      capability: PARTNER_CAPABILITIES.VIEW_ANALYTICS,
    },
    {
      id: 'connections',
      label: t('partner.nav.connections'),
      href: `/${locale}/partner/connections`,
      icon: <Plug aria-hidden="true" focusable="false" />,
      capability: PARTNER_CAPABILITIES.MANAGE_CONNECTIONS,
    },
    {
      id: 'profile',
      label: t('partner.nav.profile'),
      href: `/${locale}/partner/profile`,
      icon: <Building2 aria-hidden="true" focusable="false" />,
    },
    {
      id: 'staff',
      label: t('partner.nav.staff'),
      href: `/${locale}/partner/staff`,
      icon: <Users aria-hidden="true" focusable="false" />,
    },
    {
      id: 'messages',
      label: t('partner.nav.messages'),
      href: `/${locale}/partner/messages`,
      icon: <MessageCircle aria-hidden="true" focusable="false" />,
    },
    {
      id: 'notifications',
      label: t('partner.nav.notifications'),
      href: `/${locale}/partner/notifications`,
      icon: <Bell aria-hidden="true" focusable="false" />,
    },
    {
      id: 'ai-usage',
      label: t('partner.nav.aiUsage'),
      href: `/${locale}/partner/ai/usage`,
      icon: <Sparkles aria-hidden="true" focusable="false" />,
      capability: PARTNER_CAPABILITIES.VIEW_FINANCES,
    },
  ]
    .filter(
      (item) =>
        !item.capability ||
        roleHasCapability(activePartner?.role, item.capability),
    )
    .map(({ capability, ...item }) => item);

  // The section owning the current page: the longest matching href, so a
  // nested route still highlights its parent item (`findActiveNavItemId`).
  const activeItemId = findActiveNavItemId(navItems, location.pathname);

  return (
    <AppLayout
      header={
        <Header
          logo={t('app.name')}
          homeHref={`/${locale}`}
          actions={
            <>
              <LanguageSwitcher />
              <MessagingBell />
              <NotificationBell audience="partner" />
              <AiAssistantTrigger />
              <UserMenu />
            </>
          }
        />
      }
    >
      <Container size="wide" className={styles.body}>
        <div className={styles.sidebarColumn}>
          <PartnerWorkspaceIdentity
            activePartner={activePartner}
            locale={locale}
          />
          <PartnerCompanySwitcher />
          <Sidebar
            items={[{ id: 'partner', items: navItems }]}
            activeItemId={activeItemId}
            linkComponent={RouterLink}
            ariaLabel={t('nav.partner')}
            className={styles.sidebar}
          />
        </div>
        <div className={styles.content}>
          <Outlet key={activePartner?.partner_id} />
        </div>
      </Container>
    </AppLayout>
  );
}
