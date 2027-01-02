/**
 * The pages the company workspaces have in common, each at the same path
 * below its own start: a company's Owner and Managers open them in the
 * Partner Workspace (`/partner/bookings`), its Employees in the Employee
 * Workspace (`/employee/bookings`), the platform's managers assigned to it
 * in the Manager Workspace (`/manager/bookings`). One table gives all of
 * them their routes, so a page, what it needs and what it is wrapped in
 * cannot differ between them.
 */

import { lazy } from 'react';
import { Route } from 'react-router-dom';
import AlignListingCompany from '../guards/AlignListingCompany.jsx';
import RequirePartnerCapability from '../guards/RequirePartnerCapability.jsx';
import { PARTNER_CAPABILITIES } from '../modules/availability/utils/partnerCapabilities.js';

const PartnerListingWizardPage = lazy(
  () => import('../pages/partner/PartnerListingWizardPage.jsx'),
);
// The Employee Workspace opens it with a right of its own (`index.jsx`).
export const PartnerListingsPage = lazy(
  () => import('../pages/partner/PartnerListingsPage.jsx'),
);
const PartnerListingPage = lazy(
  () => import('../pages/partner/PartnerListingPage.jsx'),
);
const PartnerListingEditPage = lazy(
  () => import('../pages/partner/PartnerListingEditPage.jsx'),
);
const PartnerListingRoomsPage = lazy(
  () => import('../pages/partner/PartnerListingRoomsPage.jsx'),
);
const PartnerListingMenuPage = lazy(
  () => import('../pages/partner/PartnerListingMenuPage.jsx'),
);
const PartnerListingCatalogPage = lazy(
  () => import('../pages/partner/PartnerListingCatalogPage.jsx'),
);
const PartnerListingOpeningHoursPage = lazy(
  () => import('../pages/partner/PartnerListingOpeningHoursPage.jsx'),
);
const PartnerBookingsPage = lazy(
  () => import('../pages/partner/PartnerBookingsPage.jsx'),
);
const PartnerBookingDetailPage = lazy(
  () => import('../pages/partner/PartnerBookingDetailPage.jsx'),
);
const PartnerCalendarPage = lazy(
  () => import('../pages/partner/PartnerCalendarPage.jsx'),
);
const PartnerReviewsPage = lazy(
  () => import('../pages/partner/PartnerReviewsPage.jsx'),
);
const PartnerPromotionsPage = lazy(
  () => import('../pages/partner/PartnerPromotionsPage.jsx'),
);
const PartnerAnalyticsPage = lazy(
  () => import('../pages/partner/PartnerAnalyticsPage.jsx'),
);
const PartnerAnalyticsListingDetailPage = lazy(
  () => import('../pages/partner/PartnerAnalyticsListingDetailPage.jsx'),
);
const PartnerAnalyticsPromotionDetailPage = lazy(
  () => import('../pages/partner/PartnerAnalyticsPromotionDetailPage.jsx'),
);
const PartnerNotificationsPage = lazy(
  () => import('../pages/partner/PartnerNotificationsPage.jsx'),
);
const PartnerMessagesPage = lazy(
  () => import('../pages/partner/PartnerMessagesPage.jsx'),
);

/**
 * The daily work in the selected company, in all three workspaces.
 * `capability` is what the page needs there.
 */
export const OPERATION_PAGES = [
  {
    path: 'bookings',
    Page: PartnerBookingsPage,
    capability: PARTNER_CAPABILITIES.VIEW_BOOKINGS,
  },
  {
    path: 'bookings/:id',
    Page: PartnerBookingDetailPage,
    capability: PARTNER_CAPABILITIES.VIEW_BOOKINGS,
  },
  {
    path: 'calendar',
    Page: PartnerCalendarPage,
    capability: PARTNER_CAPABILITIES.VIEW_AVAILABILITY,
  },
];

/**
 * Running the selected company: in the Partner and the Manager Workspace.
 *
 * `listingParam` (Phase 1.6, TD-071) names the part of the address that is
 * a listing: the page opens in that listing's own company when the API
 * confirms the person may manage it there (`AlignListingCompany`), and only
 * then is the capability checked.
 */
export const COMPANY_PAGES = [
  {
    path: 'listings',
    Page: PartnerListingsPage,
    capability: PARTNER_CAPABILITIES.MANAGE_LISTINGS,
  },
  {
    path: 'listings/new',
    Page: PartnerListingWizardPage,
    capability: PARTNER_CAPABILITIES.MANAGE_LISTINGS,
  },
  {
    path: 'listings/:id',
    Page: PartnerListingPage,
    capability: PARTNER_CAPABILITIES.MANAGE_LISTINGS,
    listingParam: 'id',
  },
  {
    path: 'listings/:id/edit',
    Page: PartnerListingEditPage,
    capability: PARTNER_CAPABILITIES.MANAGE_LISTINGS,
    listingParam: 'id',
  },
  {
    path: 'listings/:id/rooms',
    Page: PartnerListingRoomsPage,
    capability: PARTNER_CAPABILITIES.MANAGE_LISTINGS,
    listingParam: 'id',
  },
  {
    path: 'listings/:id/menu',
    Page: PartnerListingMenuPage,
    capability: PARTNER_CAPABILITIES.MANAGE_MENUS,
    listingParam: 'id',
  },
  {
    path: 'listings/:id/catalog',
    Page: PartnerListingCatalogPage,
    capability: PARTNER_CAPABILITIES.MANAGE_LISTINGS,
    listingParam: 'id',
  },
  {
    path: 'listings/:id/opening-hours',
    Page: PartnerListingOpeningHoursPage,
    capability: PARTNER_CAPABILITIES.MANAGE_LISTINGS,
    listingParam: 'id',
  },
  {
    path: 'reviews',
    Page: PartnerReviewsPage,
    capability: PARTNER_CAPABILITIES.RESPOND_TO_REVIEWS,
  },
  {
    path: 'promotions',
    Page: PartnerPromotionsPage,
    capability: PARTNER_CAPABILITIES.VIEW_ANALYTICS,
  },
  {
    path: 'analytics',
    Page: PartnerAnalyticsPage,
    capability: PARTNER_CAPABILITIES.VIEW_ANALYTICS,
  },
  {
    path: 'analytics/listings/:listingId',
    Page: PartnerAnalyticsListingDetailPage,
    capability: PARTNER_CAPABILITIES.VIEW_ANALYTICS,
    listingParam: 'listingId',
  },
  {
    path: 'analytics/promotions/:promotionId',
    Page: PartnerAnalyticsPromotionDetailPage,
    capability: PARTNER_CAPABILITIES.VIEW_ANALYTICS,
  },
];

/** The person's own, whatever the company. */
export const PERSONAL_PAGES = [
  { path: 'notifications', Page: PartnerNotificationsPage },
  { path: 'messages', Page: PartnerMessagesPage },
  { path: 'messages/:conversationId', Page: PartnerMessagesPage },
];

function pageElement({ Page, capability, listingParam }) {
  const page = capability ? (
    <RequirePartnerCapability capability={capability}>
      <Page />
    </RequirePartnerCapability>
  ) : (
    <Page />
  );
  return listingParam ? (
    <AlignListingCompany idParam={listingParam}>{page}</AlignListingCompany>
  ) : (
    page
  );
}

/**
 * @param {'partner'|'employee'|'manager'} workspace
 * @param {object[]} pages one of the tables above
 * @returns {JSX.Element[]} their routes, to stand inside the workspace's own
 */
export default function workspaceRoutes(workspace, pages) {
  return pages.map((page) => (
    <Route
      key={page.path}
      path={`${workspace}/${page.path}`}
      element={pageElement(page)}
    />
  ));
}
