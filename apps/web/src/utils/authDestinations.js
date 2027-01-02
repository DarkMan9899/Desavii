/**
 * Where an auth entry point sends someone — one source of truth shared by
 * `RegisterForm`, the `RedirectIfAuthenticated` guard, `UserMenu` and the
 * Partner "Start" CTA, so a form and the guard can never disagree.
 *
 * After login (D07, Phase 1.1 — `resolvePostLoginPath`): a user who was
 * sent to the login page by a protected page goes back to exactly that
 * page — path, query and fragment, in the language they are using now —
 * but only when their roles and partner memberships open it; a direct
 * login, or a return target they may not open, lands on the public
 * homepage. A role never picks the destination by itself.
 *
 * After registration (Phase 1.2 — `resolvePostAuthPath`): the same return
 * rule, falling back to the role home instead of the homepage.
 *
 * Role-aware workspace home (`resolveHomePath`, the account menu's
 * "workspace" link and the registration screens): the admin-area roles
 * land on `/admin`; a MODERATOR on `/moderator` (Phase 2.4: until then
 * moderators worked in `/admin`, see `moderatorAddresses.js` for links from
 * that time); a MANAGER on `/manager`; a MARKETING user on
 * `/marketing`; the Owner or a Manager of a company on `/partner`; its
 * Employee on `/employee` (Phase 2.5: until then in `/partner`, see
 * `employeeAddresses.js`), each unless they last chose another of their
 * workspaces; everyone else on `/account`.
 *
 * Workspace switching (Phase 1.6 — `resolveAvailableWorkspaces`,
 * `resolveCurrentWorkspace`): the account menu lists every workspace the
 * guards below would open for this person and marks the one the current
 * page belongs to; no workspace is ever entered automatically.
 *
 * Roles and partnerships are only read here, never granted — every
 * workspace keeps its own guard, and the API remains the authority for
 * every request.
 */

import { matchPath } from 'react-router-dom';
import { SUPPORTED_LOCALES } from '../translations/supportedLocales.js';
import { COMPANY_WORKSPACES } from '../hooks/useCompanyWorkspace.js';
import { membershipsIn } from './companyMemberships.js';
import { hasOpenApplication } from './companyApplication.js';
import { toEmployeeAddress } from './employeeAddresses.js';
import { toModeratorAddress } from './moderatorAddresses.js';
import { getLastWorkspace } from './workspacePreference.js';

// The roles whose workspace is `/admin`, `/moderator`, `/manager` and
// `/marketing` — also what those route groups require (`routes/index.jsx`, `RequireManager`), so
// a return-target check and the guards can never drift apart.
export const ADMIN_AREA_ROLES = ['ADMIN', 'SUPER_ADMIN', 'SUPPORT'];
export const MODERATOR_AREA_ROLES = ['MODERATOR'];
export const MANAGER_AREA_ROLES = ['MANAGER'];
export const MARKETING_AREA_ROLES = ['MARKETING'];
export const CUSTOMER_AREA_ROLES = ['CUSTOMER'];

// Screens that open or create a session: never a place to return to after
// signing in (a login page carrying another login page as its target would
// only bounce the user around).
const AUTH_ENTRY_PATTERNS = ['/:locale/auth/*', '/:locale/partner/register'];

// Partner screens every signed-in user may open (RequireAuth only in the
// route tree): the application and an invitation link.
const OPEN_PARTNER_PATTERNS = [
  '/:locale/partner/apply',
  '/:locale/partner/invitations/:token',
];

function hasAnyRole(roles, required) {
  return roles.some((role) => required.includes(role));
}

function isMemberIn(workspace, partnerships) {
  return membershipsIn(workspace, partnerships).length > 0;
}

// Mirrors the guarded route groups in `routes/index.jsx`; every other
// in-app page needs nothing beyond being signed in. Listed in the order the
// account menu offers them (Phase 1.6); the patterns never overlap.
const WORKSPACE_RULES = [
  {
    id: 'partner',
    pattern: '/:locale/partner/*',
    allows: ({ partnerships }) =>
      isMemberIn(COMPANY_WORKSPACES.PARTNER, partnerships),
  },
  {
    id: 'employee',
    pattern: '/:locale/employee/*',
    allows: ({ partnerships }) =>
      isMemberIn(COMPANY_WORKSPACES.EMPLOYEE, partnerships),
  },
  {
    id: 'manager',
    pattern: '/:locale/manager/*',
    allows: ({ roles }) => hasAnyRole(roles, MANAGER_AREA_ROLES),
  },
  {
    id: 'moderator',
    pattern: '/:locale/moderator/*',
    allows: ({ roles }) => hasAnyRole(roles, MODERATOR_AREA_ROLES),
  },
  {
    id: 'admin',
    pattern: '/:locale/admin/*',
    allows: ({ roles }) => hasAnyRole(roles, ADMIN_AREA_ROLES),
  },
  {
    id: 'marketing',
    pattern: '/:locale/marketing/*',
    allows: ({ roles }) => hasAnyRole(roles, MARKETING_AREA_ROLES),
  },
];

// The customer workspace (`/account`) is RequireAuth-only, so it is not a
// return-target rule above. The account menu offers it to customers and to
// partner members (who are customers too, and could always switch back to
// it); a staff-only account (e.g. ADMIN without CUSTOMER) keeps its single
// workspace, exactly as before Phase 1.6.
const CUSTOMER_WORKSPACE = {
  id: 'customer',
  pattern: '/:locale/account/*',
  allows: ({ roles, partnerships }) =>
    hasAnyRole(roles, CUSTOMER_AREA_ROLES) || partnerships.length > 0,
};

const MENU_WORKSPACES = [CUSTOMER_WORKSPACE, ...WORKSPACE_RULES];

/**
 * A `?redirect=` value is used only when it is a path inside this app: a
 * single leading slash, a supported locale as its first segment, and no
 * backslash or control character. Anything else — `//other.site`,
 * `https://…`, `/\other.site`, `javascript:` — is ignored, so a crafted
 * link cannot bounce a freshly signed-in user to another origin.
 */
export function getSafeRedirectPath(raw) {
  if (typeof raw !== 'string') return null;
  if (!/^\/[^/\\]/.test(raw)) return null;
  // eslint-disable-next-line no-control-regex -- rejecting control characters is the point
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return null;
  const [, firstSegment] = raw.split(/[/?#]/);
  return SUPPORTED_LOCALES.includes(firstSegment) ? raw : null;
}

/**
 * The start of the workspace a member of a company works in; with both, the
 * one last chosen, or else the Partner Workspace. `null` without a company.
 */
function resolveCompanyHomePath({ partnerships, locale }) {
  const own = [COMPANY_WORKSPACES.PARTNER, COMPANY_WORKSPACES.EMPLOYEE].filter(
    (workspace) => isMemberIn(workspace, partnerships),
  );
  if (own.length === 0) return null;
  const last = getLastWorkspace();
  return `/${locale}/${own.includes(last) ? last : own[0]}`;
}

export function resolveHomePath({ roles = [], partnerships = [], locale }) {
  if (hasAnyRole(roles, ADMIN_AREA_ROLES)) return `/${locale}/admin`;
  if (hasAnyRole(roles, MODERATOR_AREA_ROLES)) return `/${locale}/moderator`;
  if (hasAnyRole(roles, MANAGER_AREA_ROLES)) return `/${locale}/manager`;
  if (hasAnyRole(roles, MARKETING_AREA_ROLES)) return `/${locale}/marketing`;
  return (
    (getLastWorkspace() !== 'customer' &&
      resolveCompanyHomePath({ partnerships, locale })) ||
    `/${locale}/account`
  );
}

// The pathname the router would match: no query or fragment, decoded
// (React Router matches decoded paths) and with repeated slashes folded.
// `null` when it cannot be decoded — such a target is never followed.
function routablePathname(path) {
  const [pathname] = path.split(/[?#]/);
  try {
    return decodeURIComponent(pathname).replace(/\/{2,}/g, '/');
  } catch {
    return null;
  }
}

function matchesAny(patterns, pathname) {
  return patterns.some((pattern) => matchPath(pattern, pathname));
}

/**
 * Phase 1.6 — every workspace this signed-in user may open, in menu order,
 * each with its landing page: `{ id, path }` where `id` is one of
 * `customer`, `partner`, `employee`, `manager`, `moderator`, `admin`,
 * `marketing`. The same rules as the route guards (read only, never
 * granted), so the account menu can never offer a workspace its guard would
 * refuse.
 */
export function resolveAvailableWorkspaces({
  roles = [],
  partnerships = [],
  locale,
}) {
  return MENU_WORKSPACES.filter((workspace) =>
    workspace.allows({ roles, partnerships }),
  ).map(({ id, pattern }) => ({
    id,
    path: pattern.replace(':locale', locale).replace('/*', ''),
  }));
}

/**
 * Phase 1.6 — the workspace a router pathname belongs to, or `null` on the
 * public site (and on the partner application/invitation screens, which
 * every signed-in user may open and which belong to no workspace).
 */
export function resolveCurrentWorkspace(pathname) {
  if (matchesAny(OPEN_PARTNER_PATTERNS, pathname)) return null;
  const workspace = MENU_WORKSPACES.find(({ pattern }) =>
    matchPath(pattern, pathname),
  );
  return workspace ? workspace.id : null;
}

/**
 * Whether a freshly signed-in user with these roles and partner memberships
 * may be sent to an in-app `path` (already validated by
 * `getSafeRedirectPath`). A UX decision only — the page's own guard and the
 * API still check every request.
 */
export function canOpenAfterLogin(path, { roles = [], partnerships = [] }) {
  const pathname = routablePathname(path);
  if (pathname === null || matchesAny(AUTH_ENTRY_PATTERNS, pathname)) {
    return false;
  }
  if (matchesAny(OPEN_PARTNER_PATTERNS, pathname)) return true;
  const rule = WORKSPACE_RULES.find(({ pattern }) =>
    matchPath(pattern, pathname),
  );
  return rule ? rule.allows({ roles, partnerships }) : true;
}

// The same page in the language the user is using now — the language
// switcher keeps `?redirect=` as it was when the login page opened.
function withLocale(path, locale) {
  return path.replace(/^\/[^/?#]+/, `/${locale}`);
}

/**
 * Moderators worked in `/admin` until Phase 2.4, a company's employees in
 * `/partner` until Phase 2.5: an address there is now the same page of
 * their own workspace. Whoever may also open the old workspace keeps both,
 * and every address means what it says.
 */
export function resolveMovedAddress(path, { roles = [], partnerships = [] }) {
  const isModeratorOnly =
    hasAnyRole(roles, MODERATOR_AREA_ROLES) &&
    !hasAnyRole(roles, ADMIN_AREA_ROLES);
  const isEmployeeOnly =
    isMemberIn(COMPANY_WORKSPACES.EMPLOYEE, partnerships) &&
    !isMemberIn(COMPANY_WORKSPACES.PARTNER, partnerships);
  return (
    (isModeratorOnly && toModeratorAddress(path)) ||
    (isEmployeeOnly && toEmployeeAddress(path)) ||
    path
  );
}

// The page that asked for a session, when it is a safe in-app path this
// user may open; otherwise `null`.
function resolveReturnPath({ redirect, roles, partnerships, locale }) {
  const safeRedirect = getSafeRedirectPath(redirect);
  if (!safeRedirect) return null;
  const target = resolveMovedAddress(withLocale(safeRedirect, locale), {
    roles,
    partnerships,
  });
  return canOpenAfterLogin(target, { roles, partnerships }) ? target : null;
}

/**
 * After a successful login (D07): back to the page that asked for it when
 * it is a safe in-app path this user may open, otherwise the public
 * homepage — never a workspace chosen by role.
 */
export function resolvePostLoginPath({
  redirect,
  roles = [],
  partnerships = [],
  locale,
}) {
  return (
    resolveReturnPath({ redirect, roles, partnerships, locale }) ?? `/${locale}`
  );
}

/**
 * Customer registration (Phase 1.2) — right after creating an account, and
 * for a signed-in user who opens the registration screen: back to the page
 * that asked for an account when it is a safe in-app path this user may
 * open (the same rule and locale handling as `resolvePostLoginPath`, e.g. a
 * staff-invitation link), otherwise the role home — `/account` for a brand
 * new customer.
 */
export function resolvePostAuthPath({
  redirect,
  roles = [],
  partnerships = [],
  locale,
}) {
  return (
    resolveReturnPath({ redirect, roles, partnerships, locale }) ??
    resolveHomePath({ roles, partnerships, locale })
  );
}

/** What `partnerApplicationPath` takes for a company that is not there yet. */
export const NEW_COMPANY = 'new';

/**
 * The page of company applications.
 * @param {string} locale
 * @param {number|typeof NEW_COMPANY} [company] - whose application to open;
 *   without it the page opens the one that needs its owner most.
 */
export function partnerApplicationPath(locale, company = undefined) {
  const path = `/${locale}/partner/apply`;
  return company ? `${path}?company=${company}` : path;
}

/**
 * The Partner "Start" CTA: a visitor creates their partner account first;
 * a signed-in member of a company goes to the workspace they have there; any
 * other signed-in user applies with the account they already have. An owner
 * of nothing but companies without an approval goes on with those: the
 * application page opens them and leads to their workspace.
 */
export function resolvePartnerStartPath({
  isAuthenticated,
  partnerships = [],
  locale,
}) {
  if (!isAuthenticated) return `/${locale}/partner/register`;
  const isOnlyApplying = partnerships.every(
    (company) => company.role === 'OWNER' && hasOpenApplication(company),
  );
  if (isOnlyApplying) return partnerApplicationPath(locale);
  return (
    resolveCompanyHomePath({ partnerships, locale }) ??
    partnerApplicationPath(locale)
  );
}
