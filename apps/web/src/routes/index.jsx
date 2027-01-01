/**
 * Root route tree.
 *
 * Implements FRONTEND_ARCHITECTURE.md §4: locale-prefixed paths
 * (/hy/, /ru/, /en/ — §4.1's SEO-driven decision), lazy-loaded route
 * components (§4.3), with a validated locale segment (an unrecognized
 * prefix falls through to the 404 route, never a silent fallback).
 *
 * Application Foundation phase established the complete route SHAPE per
 * §4.2 — Customer Website (Public), Auth, Customer Account, and Partner
 * route groups, with `RequireAuth` (§4.4/§12) wired on the authenticated
 * groups; most pages were `UnderConstructionPage` at the time, filled in
 * by later phases (5: Partner Listing Wizard, 6: Listing Details).
 *
 * Phase 7 (Booking Flow) adds the fourth `RequireAuth`-gated group:
 * `booking/checkout` (converts an active reservation hold into a real
 * booking — deliberately under `PublicLayout`'s minimal chrome, not
 * `CustomerAccountLayout`'s sidebar, matching a typical checkout flow's
 * focused convention) and `account/bookings/:id` (one booking's detail,
 * nested under the existing Customer Account group).
 *
 * Phase 9 (Partner Dashboard) fills out the Partner route group with
 * `partner/listings`, `partner/bookings`, `partner/bookings/:id`, and
 * `partner/calendar` (previously only `partner` and `partner/listings/new`
 * existed) and mounts `PartnerProvider` inside `RequirePartner`.
 *
 * Phase 11 (Admin Platform) adds the fifth `RequireAuth`-gated group:
 * Admin, gated by `RequireRole` (a global-role check, not
 * `RequirePartner`'s membership check — an Admin/Moderator/Support user
 * has no partner org to belong to). Ships in stages; only `admin`
 * (Dashboard) exists so far.
 */

import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, Outlet, useParams } from 'react-router-dom';
import PropTypes from 'prop-types';
import i18n from 'i18next';
import PublicLayout from '../layouts/PublicLayout.jsx';
import AuthLayout from '../layouts/AuthLayout.jsx';
import CustomerAccountLayout from '../layouts/CustomerAccountLayout.jsx';
import MarketingLayout from '../layouts/MarketingLayout.jsx';
import ErrorLayout from '../layouts/ErrorLayout.jsx';
import RequireAuth from '../guards/RequireAuth.jsx';
import RedirectIfAuthenticated from '../guards/RedirectIfAuthenticated.jsx';
import {
  ADMIN_AREA_ROLES,
  MODERATOR_AREA_ROLES,
  MARKETING_AREA_ROLES,
} from '../utils/authDestinations.js';
import MovedAddress from '../guards/MovedAddress.jsx';
import RequirePartner from '../guards/RequirePartner.jsx';
import RequireRole from '../guards/RequireRole.jsx';
import RequireValidRouteIds from '../guards/RequireValidRouteIds.jsx';
import RequireManager from '../guards/RequireManager.jsx';
import RequirePartnerCapability from '../guards/RequirePartnerCapability.jsx';
import RequireAssignedCompany from '../guards/RequireAssignedCompany.jsx';
import { PARTNER_CAPABILITIES } from '../modules/availability/utils/partnerCapabilities.js';
import { COMPANY_WORKSPACES } from '../hooks/useCompanyWorkspace.js';
import PartnerProvider from '../providers/PartnerProvider.jsx';
import ManagerProvider from '../providers/ManagerProvider.jsx';
import CurrencyProvider from '../providers/CurrencyProvider.jsx';
import PageLoader from '../components/PageLoader/PageLoader.jsx';
import ScrollRestoration from './ScrollRestoration.jsx';
import workspaceRoutes, {
  COMPANY_PAGES,
  OPERATION_PAGES,
  PERSONAL_PAGES,
  PartnerListingsPage,
} from './companyPages.jsx';
import { Ga4RouteTracker } from '../analytics/index.js';
import {
  SUPPORTED_LOCALES,
  DEFAULT_LOCALE,
} from '../translations/supportedLocales.js';

const HomePage = lazy(() => import('../pages/HomePage.jsx'));
const SearchPage = lazy(() => import('../pages/SearchPage.jsx'));
const ListingDetailPage = lazy(() => import('../pages/ListingDetailPage.jsx'));
const CompaniesPage = lazy(() => import('../pages/CompaniesPage.jsx'));
const CategoryPage = lazy(() => import('../pages/CategoryPage.jsx'));
const DestinationPage = lazy(() => import('../pages/DestinationPage.jsx'));
const CompanyProfilePage = lazy(
  () => import('../pages/CompanyProfilePage.jsx'),
);
const AboutPage = lazy(() => import('../pages/AboutPage.jsx'));
const ContactPage = lazy(() => import('../pages/ContactPage.jsx'));
const FaqPage = lazy(() => import('../pages/FaqPage.jsx'));
const HelpCenterPage = lazy(() => import('../pages/HelpCenterPage.jsx'));
const BecomePartnerPage = lazy(() => import('../pages/BecomePartnerPage.jsx'));
const BlogPage = lazy(() => import('../pages/BlogPage.jsx'));
const BlogPostPage = lazy(() => import('../pages/BlogPostPage.jsx'));
const LoginPage = lazy(() => import('../pages/auth/LoginPage.jsx'));
const RegisterPage = lazy(() => import('../pages/auth/RegisterPage.jsx'));
const PartnerRegisterPage = lazy(
  () => import('../pages/auth/PartnerRegisterPage.jsx'),
);
const ForgotPasswordPage = lazy(
  () => import('../pages/auth/ForgotPasswordPage.jsx'),
);
const VerifyEmailPage = lazy(() => import('../pages/auth/VerifyEmailPage.jsx'));
const VerifyAccountEmailPage = lazy(
  () => import('../pages/account/VerifyAccountEmailPage.jsx'),
);
const ResetPasswordPage = lazy(
  () => import('../pages/auth/ResetPasswordPage.jsx'),
);
const DashboardPage = lazy(() => import('../pages/account/DashboardPage.jsx'));
const BookingsPage = lazy(() => import('../pages/account/BookingsPage.jsx'));
const BookingDetailPage = lazy(
  () => import('../pages/account/BookingDetailPage.jsx'),
);
const BookingCheckoutPage = lazy(
  () => import('../pages/BookingCheckoutPage.jsx'),
);
const PaymentsPage = lazy(() => import('../pages/account/PaymentsPage.jsx'));
const ProfilePage = lazy(() => import('../pages/account/ProfilePage.jsx'));
const SettingsPage = lazy(() => import('../pages/account/SettingsPage.jsx'));
const SecurityPage = lazy(() => import('../pages/account/SecurityPage.jsx'));
const MyReviewsPage = lazy(() => import('../pages/account/MyReviewsPage.jsx'));
const SupportPage = lazy(() => import('../pages/account/SupportPage.jsx'));
const FavoritesPage = lazy(() => import('../pages/account/FavoritesPage.jsx'));
const TripPlannerPage = lazy(
  () => import('../pages/account/TripPlannerPage.jsx'),
);
const NotificationsPage = lazy(
  () => import('../pages/account/NotificationsPage.jsx'),
);
const MessagesPage = lazy(() => import('../pages/account/MessagesPage.jsx'));
const PartnerApplicationPage = lazy(
  () => import('../pages/partner/PartnerApplicationPage.jsx'),
);
const PartnerDashboardPage = lazy(
  () => import('../pages/partner/PartnerDashboardPage.jsx'),
);
const PartnerConnectionsPage = lazy(
  () => import('../pages/partner/PartnerConnectionsPage.jsx'),
);
const PartnerProfilePage = lazy(
  () => import('../pages/partner/PartnerProfilePage.jsx'),
);
const PartnerStaffPage = lazy(
  () => import('../pages/partner/PartnerStaffPage.jsx'),
);
const AcceptInvitationPage = lazy(
  () => import('../pages/partner/AcceptInvitationPage.jsx'),
);
const PartnerAiUsagePage = lazy(
  () => import('../pages/partner/PartnerAiUsagePage.jsx'),
);
const ManagerDashboardPage = lazy(
  () => import('../pages/manager/ManagerDashboardPage.jsx'),
);
const ManagerCompaniesPage = lazy(
  () => import('../pages/manager/ManagerCompaniesPage.jsx'),
);
const ManagerBookingsByCompanyPage = lazy(
  () => import('../pages/manager/ManagerBookingsByCompanyPage.jsx'),
);
// These layouts are loaded on demand: most visitors never open them.
const ManagerLayout = lazy(() => import('../layouts/ManagerLayout.jsx'));
const EmployeeLayout = lazy(() => import('../layouts/EmployeeLayout.jsx'));
const EmployeeDashboardPage = lazy(
  () => import('../pages/employee/EmployeeDashboardPage.jsx'),
);
const EmployeeSchedulePage = lazy(
  () => import('../pages/employee/EmployeeSchedulePage.jsx'),
);
const EmployeeListingPage = lazy(
  () => import('../pages/employee/EmployeeListingPage.jsx'),
);
const EmployeeCompanyPage = lazy(
  () => import('../pages/employee/EmployeeCompanyPage.jsx'),
);
const EmployeeAccountPage = lazy(
  () => import('../pages/employee/EmployeeAccountPage.jsx'),
);
const PartnerLayout = lazy(() => import('../layouts/PartnerLayout.jsx'));
const ModeratorLayout = lazy(() => import('../layouts/ModeratorLayout.jsx'));
const ModeratorDashboardPage = lazy(
  () => import('../pages/moderator/ModeratorDashboardPage.jsx'),
);
const ModeratorListingsPage = lazy(
  () => import('../pages/moderator/ModeratorListingsPage.jsx'),
);
const ModeratorListingPage = lazy(
  () => import('../pages/moderator/ModeratorListingPage.jsx'),
);
const ModeratorCompaniesPage = lazy(
  () => import('../pages/moderator/ModeratorCompaniesPage.jsx'),
);
const ModeratorCompanyPage = lazy(
  () => import('../pages/moderator/ModeratorCompanyPage.jsx'),
);
const ModeratorReviewsPage = lazy(
  () => import('../pages/moderator/ModeratorReviewsPage.jsx'),
);
const ModeratorReviewPage = lazy(
  () => import('../pages/moderator/ModeratorReviewPage.jsx'),
);
const ModeratorReportsPage = lazy(
  () => import('../pages/moderator/ModeratorReportsPage.jsx'),
);
const ModeratorReportPage = lazy(
  () => import('../pages/moderator/ModeratorReportPage.jsx'),
);
const ModeratorHistoryPage = lazy(
  () => import('../pages/moderator/ModeratorHistoryPage.jsx'),
);
const ModeratorNotificationsPage = lazy(
  () => import('../pages/moderator/ModeratorNotificationsPage.jsx'),
);
const ModeratorAccountPage = lazy(
  () => import('../pages/moderator/ModeratorAccountPage.jsx'),
);
const AdminLayout = lazy(() => import('../layouts/AdminLayout.jsx'));
const AdminDashboardPage = lazy(
  () => import('../pages/admin/AdminDashboardPage.jsx'),
);
const AdminUsersPage = lazy(() => import('../pages/admin/AdminUsersPage.jsx'));
const AdminUserDetailPage = lazy(
  () => import('../pages/admin/AdminUserDetailPage.jsx'),
);
const AdminPartnersPage = lazy(
  () => import('../pages/admin/AdminPartnersPage.jsx'),
);
const AdminPartnerDetailPage = lazy(
  () => import('../pages/admin/AdminPartnerDetailPage.jsx'),
);
const AdminListingModerationPage = lazy(
  () => import('../pages/admin/AdminListingModerationPage.jsx'),
);
const AdminListingDetailPage = lazy(
  () => import('../pages/admin/AdminListingDetailPage.jsx'),
);
const AdminListingEditPage = lazy(
  () => import('../pages/admin/AdminListingEditPage.jsx'),
);
const AdminReviewModerationPage = lazy(
  () => import('../pages/admin/AdminReviewModerationPage.jsx'),
);
const AdminReviewDetailPage = lazy(
  () => import('../pages/admin/AdminReviewDetailPage.jsx'),
);
const AdminInventoryPage = lazy(
  () => import('../pages/admin/AdminInventoryPage.jsx'),
);
const AdminPromotionsPage = lazy(
  () => import('../pages/admin/AdminPromotionsPage.jsx'),
);
const AdminManagersPage = lazy(
  () => import('../pages/admin/AdminManagersPage.jsx'),
);
const AdminManagerDetailPage = lazy(
  () => import('../pages/admin/AdminManagerDetailPage.jsx'),
);
const AdminContactInquiriesPage = lazy(
  () => import('../pages/admin/AdminContactInquiriesPage.jsx'),
);
const AdminBookingsPage = lazy(
  () => import('../pages/admin/AdminBookingsPage.jsx'),
);
const AdminBookingDetailPage = lazy(
  () => import('../pages/admin/AdminBookingDetailPage.jsx'),
);
const AdminMarketplaceConfigPage = lazy(
  () => import('../pages/admin/AdminMarketplaceConfigPage.jsx'),
);
const AdminCmsPage = lazy(() => import('../pages/admin/AdminCmsPage.jsx'));
const AdminCmsDetailPage = lazy(
  () => import('../pages/admin/AdminCmsDetailPage.jsx'),
);
const AdminBlogPage = lazy(() => import('../pages/admin/AdminBlogPage.jsx'));
const AdminBlogPostEditPage = lazy(
  () => import('../pages/admin/AdminBlogPostEditPage.jsx'),
);
const AdminBlogPostPreviewPage = lazy(
  () => import('../pages/admin/AdminBlogPostPreviewPage.jsx'),
);
const AdminAuditLogsPage = lazy(
  () => import('../pages/admin/AdminAuditLogsPage.jsx'),
);
const AdminSystemHealthPage = lazy(
  () => import('../pages/admin/AdminSystemHealthPage.jsx'),
);
const AdminSettingsPage = lazy(
  () => import('../pages/admin/AdminSettingsPage.jsx'),
);
const AdminAiModerationPage = lazy(
  () => import('../pages/admin/AdminAiModerationPage.jsx'),
);
const AdminAiUsagePage = lazy(
  () => import('../pages/admin/AdminAiUsagePage.jsx'),
);
const AdminNotificationsPage = lazy(
  () => import('../pages/admin/AdminNotificationsPage.jsx'),
);
const AdminMessagesPage = lazy(
  () => import('../pages/admin/AdminMessagesPage.jsx'),
);
const AdminPaymentsPage = lazy(
  () => import('../pages/admin/AdminPaymentsPage.jsx'),
);
const AdminPaymentDetailPage = lazy(
  () => import('../pages/admin/AdminPaymentDetailPage.jsx'),
);
const MarketingDashboardPage = lazy(
  () => import('../pages/marketing/MarketingDashboardPage.jsx'),
);
const MarketingPostsPage = lazy(
  () => import('../pages/marketing/MarketingPostsPage.jsx'),
);
const MarketingPostEditPage = lazy(
  () => import('../pages/marketing/MarketingPostEditPage.jsx'),
);
const MarketingPostPreviewPage = lazy(
  () => import('../pages/marketing/MarketingPostPreviewPage.jsx'),
);
const NotFoundPage = lazy(() => import('../pages/NotFoundPage.jsx'));

function LocaleValidator({ children }) {
  const { locale } = useParams();

  // Pass 9 (P1 locale/i18n remediation) — THE root-cause fix. Before this,
  // nothing ever called `i18n.changeLanguage()` on a route change: i18next's
  // own `LanguageDetector` only resolves the active language ONCE, at
  // initial page load (from the URL path, correctly). On any subsequent
  // CLIENT-SIDE navigation to a different locale prefix — any in-app
  // `<Link>`/`RouterLink` to a foreign-locale URL, not just the dedicated
  // `LanguageSwitcher` (which already called `changeLanguage` itself) —
  // the URL changed but `i18n.language` silently did not, so the page kept
  // rendering in whatever language it booted with. This is the exact
  // "opening /hy can render in English" bug: reproduced by loading /en
  // (a real full page load, i18next correctly resolves 'en'), then
  // performing a client-side-only route change to /hy — the URL and
  // `<html lang>` both correctly become "hy", but every translated string
  // stayed English because `i18n.language` was still "en".
  //
  // The fix: this is the ONE place every locale-prefixed route already
  // passes through (same reasoning the `<html lang>` sync below already
  // used) — so it is also the one correct place to make the URL's locale
  // segment unconditionally authoritative over whatever i18next's passive
  // detector guessed at boot, on EVERY navigation, not just the first.
  // Never gated on "only if no stored preference" — brief's explicit rule
  // is that an explicit route locale always wins, full stop.
  useEffect(() => {
    if (SUPPORTED_LOCALES.includes(locale) && i18n.language !== locale) {
      i18n.changeLanguage(locale);
    }
  }, [locale]);

  // Phase 20 (SEO) §25: `index.html`'s static `lang="hy"` never reflects a
  // client-side locale switch/direct-navigation on its own — this is the
  // one place every locale-prefixed route already passes through, so it's
  // the correct single spot to keep `<html lang>` honest for a11y/SEO.
  useEffect(() => {
    if (SUPPORTED_LOCALES.includes(locale)) {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  if (!SUPPORTED_LOCALES.includes(locale)) {
    return (
      <ErrorLayout>
        <NotFoundPage />
      </ErrorLayout>
    );
  }
  return <CurrencyProvider locale={locale}>{children}</CurrencyProvider>;
}

LocaleValidator.propTypes = {
  children: PropTypes.node.isRequired,
};

export default function AppRoutes() {
  return (
    <>
      <ScrollRestoration />
      <Ga4RouteTracker />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Root — redirect to the default locale.
            A future sprint upgrades this to an Accept-Language-aware
            redirect (FRONTEND_ARCHITECTURE.md §4.1); a fixed default is
            the correct, honest interim behavior. */}
          <Route
            path="/"
            element={<Navigate to={`/${DEFAULT_LOCALE}`} replace />}
          />

          <Route
            path="/:locale"
            element={
              <LocaleValidator>
                <Outlet />
              </LocaleValidator>
            }
          >
            {/* Customer Website (§4.2) */}
            <Route element={<PublicLayout />}>
              <Route index element={<HomePage />} />
              <Route path="search" element={<SearchPage />} />
              <Route path="listings/:id" element={<ListingDetailPage />} />
              {/* Companies/Partners directory (Phase 10 redesign) —
                registered before `listings/:id`'s sibling routes matter
                less here since the segments don't overlap; kept adjacent
                to it since both are public content-browsing routes. */}
              <Route path="companies" element={<CompaniesPage />} />
              <Route path="companies/:slug" element={<CompanyProfilePage />} />
              {/* Category/Destination landing pages (Phase 20, SEO) — real
                indexable entry points into each category's/city's
                inventory, since Search itself is deliberately `noindex`
                (arbitrary filter combinations are a crawl trap). */}
              <Route
                path="categories/:categorySlug"
                element={<CategoryPage />}
              />
              <Route
                path="destinations/:citySlug"
                element={<DestinationPage />}
              />
              {/* Static/info pages (Phase 10 redesign) — previously dead
                footer/nav links, now real routed content. */}
              <Route path="about" element={<AboutPage />} />
              <Route path="contact" element={<ContactPage />} />
              <Route path="faq" element={<FaqPage />} />
              <Route path="help" element={<HelpCenterPage />} />
              <Route path="become-a-partner" element={<BecomePartnerPage />} />
              <Route path="blog" element={<BlogPage />} />
              <Route path="blog/:slug" element={<BlogPostPage />} />
            </Route>

            {/* Booking Flow (Phase 7) — checkout is RequireAuth-gated (a
              hold's `booking-holds` API is authenticated) but deliberately
              stays under the focused `PublicLayout` chrome rather than
              `CustomerAccountLayout`'s sidebar, matching a typical
              checkout flow's minimal-distraction convention. */}
            <Route
              element={
                <RequireAuth>
                  <PublicLayout />
                </RequireAuth>
              }
            >
              <Route
                path="booking/checkout"
                element={<BookingCheckoutPage />}
              />
            </Route>

            {/* Auth (§4.2/§5.2). Login and both registrations are
              anonymous-only (`RedirectIfAuthenticated`): a signed-in user
              on the login page goes back to the page that sent them there
              when they may open it, else the public homepage (D07 — this
              is also the single post-login navigation); on customer
              registration to their workspace; and from partner
              registration to the partner application with the account
              they already have — never a second account. The navbar's
              "Register" is `auth/register` (customers only); the Partner
              "Start" CTA leads to `partner/register`, never the reverse. */}
            <Route element={<AuthLayout />}>
              <Route
                path="auth/login"
                element={
                  <RedirectIfAuthenticated destination="login">
                    <LoginPage />
                  </RedirectIfAuthenticated>
                }
              />
              <Route
                path="auth/register"
                element={
                  <RedirectIfAuthenticated>
                    <RegisterPage />
                  </RedirectIfAuthenticated>
                }
              />
              <Route
                path="partner/register"
                element={
                  <RedirectIfAuthenticated destination="partnerStart">
                    <PartnerRegisterPage />
                  </RedirectIfAuthenticated>
                }
              />
              {/* The link in the registration email (Phase 1.8 closure). */}
              <Route
                path="auth/verify-email/:token"
                element={
                  <RedirectIfAuthenticated destination="confirmed">
                    <VerifyEmailPage />
                  </RedirectIfAuthenticated>
                }
              />
              {/* Password reset (P0/P1 launch-audit remediation) — the
                token lives in the path, matching the existing
                `partner/invitations/:token` single-use-link convention;
                the user never sees or types it. */}
              <Route
                path="auth/forgot-password"
                element={<ForgotPasswordPage />}
              />
              <Route
                path="auth/reset-password/:token"
                element={<ResetPasswordPage />}
              />
            </Route>

            {/* Customer Account (§4.2/§5.3) — RequireAuth */}
            <Route
              element={
                <RequireAuth>
                  <RequireValidRouteIds>
                    <CustomerAccountLayout />
                  </RequireValidRouteIds>
                </RequireAuth>
              }
            >
              <Route path="account" element={<DashboardPage />} />
              <Route path="account/bookings" element={<BookingsPage />} />
              <Route
                path="account/bookings/:id"
                element={<BookingDetailPage />}
              />
              <Route path="account/payments" element={<PaymentsPage />} />
              <Route path="account/profile" element={<ProfilePage />} />
              <Route
                path="account/verify-email/:token"
                element={<VerifyAccountEmailPage />}
              />
              <Route path="account/favorites" element={<FavoritesPage />} />
              <Route
                path="account/trip-planner"
                element={<TripPlannerPage />}
              />
              <Route
                path="account/notifications"
                element={<NotificationsPage />}
              />
              <Route path="account/messages" element={<MessagesPage />} />
              <Route
                path="account/messages/:conversationId"
                element={<MessagesPage />}
              />
              <Route path="account/settings" element={<SettingsPage />} />
              <Route path="account/security" element={<SecurityPage />} />
              <Route path="account/reviews" element={<MyReviewsPage />} />
              <Route path="account/support" element={<SupportPage />} />
            </Route>

            {/* Partner Onboarding (P1.2, Master Roadmap) — RequireAuth only,
              deliberately NOT RequirePartner: an applicant has no
              partnership yet, so gating this behind `RequirePartner`
              would make the application flow unreachable. Kept under the
              focused `PublicLayout` chrome, same precedent as the
              Booking Flow group above — a form-centric flow, not a
              partner-dashboard page. */}
            <Route
              element={
                <RequireAuth>
                  <PublicLayout />
                </RequireAuth>
              }
            >
              <Route
                path="partner/apply"
                element={<PartnerApplicationPage />}
              />
              {/* P1.4 (Master Roadmap) — accepted by the INVITEE, who has
                no partnership yet (that's the whole point), so this is
                RequireAuth only, same grouping reason as `partner/apply`
                above. */}
              <Route
                path="partner/invitations/:token"
                element={<AcceptInvitationPage />}
              />
            </Route>

            {/* Partner (§4.2/§5.4) — RequireAuth + RequirePartner (Phase 5:
              the `partners` backend module now exists, so this is a real
              partner-membership check, not the RequireAuth-only
              placeholder PartnerLayout.jsx previously flagged).
              `PartnerProvider` (Phase 9) is mounted here, inside
              `RequirePartner` — its "which partner org am I acting as"
              state has nothing meaningful to hold before
              `partnerships.length > 0` is already guaranteed. Since Phase
              2.5 this is the workspace of a company's Owner and Managers;
              `MovedAddress` sends its Employees' old addresses to
              theirs, below. */}
            <Route
              element={
                <RequireAuth>
                  <MovedAddress>
                    <RequirePartner>
                      <RequireValidRouteIds>
                        <PartnerProvider>
                          <PartnerLayout />
                        </PartnerProvider>
                      </RequireValidRouteIds>
                    </RequirePartner>
                  </MovedAddress>
                </RequireAuth>
              }
            >
              <Route path="partner" element={<PartnerDashboardPage />} />
              {workspaceRoutes(COMPANY_WORKSPACES.PARTNER, OPERATION_PAGES)}
              {workspaceRoutes(COMPANY_WORKSPACES.PARTNER, COMPANY_PAGES)}
              {workspaceRoutes(COMPANY_WORKSPACES.PARTNER, PERSONAL_PAGES)}
              <Route
                path="partner/connections"
                element={
                  <RequirePartnerCapability
                    capability={PARTNER_CAPABILITIES.MANAGE_CONNECTIONS}
                  >
                    <PartnerConnectionsPage />
                  </RequirePartnerCapability>
                }
              />
              <Route path="partner/profile" element={<PartnerProfilePage />} />
              <Route path="partner/staff" element={<PartnerStaffPage />} />
              <Route
                path="partner/ai/usage"
                element={
                  <RequirePartnerCapability
                    capability={PARTNER_CAPABILITIES.VIEW_FINANCES}
                  >
                    <PartnerAiUsagePage />
                  </RequirePartnerCapability>
                }
              />
            </Route>

            {/* Employee Workspace (Phase 2.5) — the same two guards as the
              Partner Workspace, for the companies the person is an
              Employee of. Its listings are the Partner Workspace's list,
              open to read, and a page of its own for one of them. */}
            <Route
              element={
                <RequireAuth>
                  <RequirePartner workspace={COMPANY_WORKSPACES.EMPLOYEE}>
                    <RequireValidRouteIds>
                      <PartnerProvider workspace={COMPANY_WORKSPACES.EMPLOYEE}>
                        <EmployeeLayout />
                      </PartnerProvider>
                    </RequireValidRouteIds>
                  </RequirePartner>
                </RequireAuth>
              }
            >
              <Route path="employee" element={<EmployeeDashboardPage />} />
              <Route
                path="employee/schedule"
                element={
                  <RequirePartnerCapability
                    capability={PARTNER_CAPABILITIES.VIEW_BOOKINGS}
                  >
                    <EmployeeSchedulePage />
                  </RequirePartnerCapability>
                }
              />
              {workspaceRoutes(COMPANY_WORKSPACES.EMPLOYEE, OPERATION_PAGES)}
              <Route
                path="employee/listings"
                element={
                  <RequirePartnerCapability
                    capability={PARTNER_CAPABILITIES.VIEW_LISTINGS}
                  >
                    <PartnerListingsPage />
                  </RequirePartnerCapability>
                }
              />
              <Route
                path="employee/listings/:id"
                element={
                  <RequirePartnerCapability
                    capability={PARTNER_CAPABILITIES.VIEW_LISTINGS}
                  >
                    <EmployeeListingPage />
                  </RequirePartnerCapability>
                }
              />
              {workspaceRoutes(COMPANY_WORKSPACES.EMPLOYEE, PERSONAL_PAGES)}
              <Route
                path="employee/company"
                element={<EmployeeCompanyPage />}
              />
              <Route
                path="employee/account"
                element={<EmployeeAccountPage />}
              />
            </Route>

            {/* Manager Workspace (Sprint F) — RequireAuth + RequireManager
              (a global-role check, not RequirePartner: Manager-company
              assignment is `manager_companies`, not `partner_employees`).
              `ManagerProvider` is mounted here, inside `RequireManager`,
              same placement rule `PartnerProvider` documents above. The
              company pages are the Partner Workspace's
              (`companyPages.jsx`). */}
            <Route
              element={
                <RequireAuth>
                  <RequireManager>
                    <RequireValidRouteIds>
                      <ManagerProvider>
                        <ManagerLayout />
                      </ManagerProvider>
                    </RequireValidRouteIds>
                  </RequireManager>
                </RequireAuth>
              }
            >
              <Route element={<RequireAssignedCompany />}>
                <Route path="manager" element={<ManagerDashboardPage />} />
                <Route
                  path="manager/companies"
                  element={<ManagerCompaniesPage />}
                />
                <Route
                  path="manager/bookings-by-company"
                  element={<ManagerBookingsByCompanyPage />}
                />
                {workspaceRoutes(COMPANY_WORKSPACES.MANAGER, OPERATION_PAGES)}
                {workspaceRoutes(COMPANY_WORKSPACES.MANAGER, COMPANY_PAGES)}
              </Route>
              {workspaceRoutes(COMPANY_WORKSPACES.MANAGER, PERSONAL_PAGES)}
            </Route>

            {/* Marketing/SMM Workspace (Sprint H) — RequireAuth +
              RequireRole roles={MARKETING_AREA_ROLES} (a global-role check, same
              shape as Admin's below, not RequireManager's assignment-table
              check: Marketing's access is unscoped, via `blog.manage`/
              `blog.publish` permissions, not scoped to specific entities).
              Deliberately NOT shared with Admin's `/admin/blog` group —
              spec §16 requires Marketing never gain unrestricted Admin
              access, and Admin already has its own `/admin/blog` entry
              point into the same shared components. No Provider here,
              unlike Manager: see `MarketingLayout.jsx`'s file header for
              why no scoping context is needed. */}
            <Route
              element={
                <RequireAuth>
                  <RequireRole roles={MARKETING_AREA_ROLES}>
                    <RequireValidRouteIds>
                      <MarketingLayout />
                    </RequireValidRouteIds>
                  </RequireRole>
                </RequireAuth>
              }
            >
              <Route path="marketing" element={<MarketingDashboardPage />} />
              <Route path="marketing/posts" element={<MarketingPostsPage />} />
              <Route
                path="marketing/posts/:id"
                element={<MarketingPostEditPage />}
              />
              <Route
                path="marketing/posts/:id/preview"
                element={<MarketingPostPreviewPage />}
              />
            </Route>

            {/* Moderator Workspace (Phase 2.4) — a global role, as Admin's.
              Until then moderators worked in `/admin`: `MovedAddress`
              below sends their old addresses here. */}
            <Route
              element={
                <RequireAuth>
                  <RequireRole roles={MODERATOR_AREA_ROLES}>
                    <RequireValidRouteIds>
                      <ModeratorLayout />
                    </RequireValidRouteIds>
                  </RequireRole>
                </RequireAuth>
              }
            >
              <Route path="moderator" element={<ModeratorDashboardPage />} />
              <Route
                path="moderator/listings"
                element={<ModeratorListingsPage />}
              />
              <Route
                path="moderator/listings/:id"
                element={<ModeratorListingPage />}
              />
              <Route
                path="moderator/companies"
                element={<ModeratorCompaniesPage />}
              />
              <Route
                path="moderator/companies/:id"
                element={<ModeratorCompanyPage />}
              />
              <Route
                path="moderator/reviews"
                element={<ModeratorReviewsPage />}
              />
              <Route
                path="moderator/reviews/:id"
                element={<ModeratorReviewPage />}
              />
              <Route
                path="moderator/reports"
                element={<ModeratorReportsPage />}
              />
              <Route
                path="moderator/reports/:id"
                element={<ModeratorReportPage />}
              />
              <Route
                path="moderator/history"
                element={<ModeratorHistoryPage />}
              />
              <Route
                path="moderator/notifications"
                element={<ModeratorNotificationsPage />}
              />
              <Route
                path="moderator/account"
                element={<ModeratorAccountPage />}
              />
            </Route>

            {/* Admin (Phase 11) — RequireAuth + RequireRole (not
              RequirePartner: admin access is a global role, not a
              partner-membership relationship). Ships in stages — only
              the Dashboard exists as of 11.0; later stages add
              users/partners/listings/bookings/etc. routes here. */}
            <Route
              element={
                <RequireAuth>
                  <MovedAddress>
                    <RequireRole roles={ADMIN_AREA_ROLES}>
                      <RequireValidRouteIds>
                        <AdminLayout />
                      </RequireValidRouteIds>
                    </RequireRole>
                  </MovedAddress>
                </RequireAuth>
              }
            >
              <Route path="admin" element={<AdminDashboardPage />} />
              <Route path="admin/users" element={<AdminUsersPage />} />
              <Route path="admin/users/:id" element={<AdminUserDetailPage />} />
              <Route path="admin/partners" element={<AdminPartnersPage />} />
              <Route
                path="admin/partners/:id"
                element={<AdminPartnerDetailPage />}
              />
              <Route
                path="admin/listings"
                element={<AdminListingModerationPage />}
              />
              <Route
                path="admin/listings/:id"
                element={<AdminListingDetailPage />}
              />
              <Route
                path="admin/listings/:id/edit"
                element={<AdminListingEditPage />}
              />
              <Route
                path="admin/reviews"
                element={<AdminReviewModerationPage />}
              />
              <Route
                path="admin/reviews/:id"
                element={<AdminReviewDetailPage />}
              />
              <Route path="admin/inventory" element={<AdminInventoryPage />} />
              <Route
                path="admin/promotions"
                element={<AdminPromotionsPage />}
              />
              <Route path="admin/managers" element={<AdminManagersPage />} />
              <Route
                path="admin/managers/:id"
                element={<AdminManagerDetailPage />}
              />
              <Route
                path="admin/contact-inquiries"
                element={<AdminContactInquiriesPage />}
              />
              <Route path="admin/bookings" element={<AdminBookingsPage />} />
              <Route
                path="admin/bookings/:id"
                element={<AdminBookingDetailPage />}
              />
              <Route path="admin/payments" element={<AdminPaymentsPage />} />
              <Route
                path="admin/payments/:id"
                element={<AdminPaymentDetailPage />}
              />
              <Route
                path="admin/marketplace-config"
                element={<AdminMarketplaceConfigPage />}
              />
              <Route path="admin/cms" element={<AdminCmsPage />} />
              <Route path="admin/cms/:id" element={<AdminCmsDetailPage />} />
              <Route path="admin/blog" element={<AdminBlogPage />} />
              <Route
                path="admin/blog/:id"
                element={<AdminBlogPostEditPage />}
              />
              <Route
                path="admin/blog/:id/preview"
                element={<AdminBlogPostPreviewPage />}
              />
              <Route path="admin/audit-logs" element={<AdminAuditLogsPage />} />
              <Route
                path="admin/system-health"
                element={<AdminSystemHealthPage />}
              />
              <Route path="admin/settings" element={<AdminSettingsPage />} />
              <Route
                path="admin/ai/moderation"
                element={<AdminAiModerationPage />}
              />
              <Route path="admin/ai/usage" element={<AdminAiUsagePage />} />
              <Route
                path="admin/notifications"
                element={<AdminNotificationsPage />}
              />
              <Route path="admin/messages" element={<AdminMessagesPage />} />
              <Route
                path="admin/messages/:conversationId"
                element={<AdminMessagesPage />}
              />
            </Route>

            {/* Inside the language, so an unknown address keeps the page's
              language and its way home. */}
            <Route
              path="*"
              element={
                <ErrorLayout>
                  <NotFoundPage />
                </ErrorLayout>
              }
            />
          </Route>

          <Route
            path="*"
            element={
              <ErrorLayout>
                <NotFoundPage />
              </ErrorLayout>
            }
          />
        </Routes>
      </Suspense>
    </>
  );
}
