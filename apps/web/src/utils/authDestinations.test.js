import { describe, test, expect, beforeEach } from 'vitest';
import {
  canOpenAfterLogin,
  getSafeRedirectPath,
  resolveAvailableWorkspaces,
  resolveCurrentWorkspace,
  resolveHomePath,
  resolvePostAuthPath,
  resolvePostLoginPath,
  resolvePartnerStartPath,
} from './authDestinations.js';

// A `javascript:` URL, assembled so the fixture itself is not one.
const SCRIPT_URL = ['javascript', 'alert(1)'].join(':');
const PARTNERSHIP = [{ partner_id: 1, role: 'OWNER' }];
const EMPLOYMENT = [{ partner_id: 3, role: 'BOOKING_MANAGER' }];

describe('getSafeRedirectPath', () => {
  test.each([
    '/en/partner/apply',
    '/hy/listings/42?checkIn=2026-11-01',
    '/ru/account#bookings',
    '/en',
  ])('keeps the in-app path %s', (path) => {
    expect(getSafeRedirectPath(path)).toBe(path);
  });

  test.each([
    ['protocol-relative', '//evil.example/path'],
    ['absolute URL', 'https://evil.example/en/account'],
    ['backslash host', '/\\evil.example'],
    ['script URL', SCRIPT_URL],
    ['relative path', 'en/account'],
    ['unknown locale', '/de/account'],
    ['no locale', '/account'],
    ['control character', '/en/\naccount'],
    ['empty', ''],
    ['missing', null],
  ])('rejects a %s target', (_kind, path) => {
    expect(getSafeRedirectPath(path)).toBeNull();
  });
});

describe('resolveHomePath', () => {
  beforeEach(() => window.localStorage.clear());

  test.each([
    ['CUSTOMER', [], [], '/hy/account'],
    ['ADMIN', ['ADMIN'], [], '/hy/admin'],
    ['SUPER_ADMIN', ['SUPER_ADMIN'], [], '/hy/admin'],
    ['MODERATOR', ['MODERATOR'], [], '/hy/moderator'],
    ['SUPPORT', ['SUPPORT'], [], '/hy/admin'],
    ['MANAGER', ['MANAGER'], [], '/hy/manager'],
    ['MARKETING', ['MARKETING'], [], '/hy/marketing'],
    ['company owner', ['CUSTOMER'], PARTNERSHIP, '/hy/partner'],
    ['company employee', ['CUSTOMER'], EMPLOYMENT, '/hy/employee'],
    [
      'owner of one company and employee of another',
      ['CUSTOMER'],
      [...PARTNERSHIP, ...EMPLOYMENT],
      '/hy/partner',
    ],
    ['applicant (no partnership yet)', ['CUSTOMER'], [], '/hy/account'],
  ])('%s lands on its workspace', (_who, roles, partnerships, expected) => {
    expect(resolveHomePath({ roles, partnerships, locale: 'hy' })).toBe(
      expected,
    );
  });

  test('a partner who last chose the customer workspace lands there', () => {
    window.localStorage.setItem('desavii:lastWorkspace', 'customer');

    expect(
      resolveHomePath({
        roles: ['CUSTOMER'],
        partnerships: PARTNERSHIP,
        locale: 'ru',
      }),
    ).toBe('/ru/account');
  });

  test.each([
    ['employee', '/en/employee'],
    ['partner', '/en/partner'],
    ['customer', '/en/account'],
  ])(
    'somebody with both company workspaces who last chose %s lands on %s',
    (last, expected) => {
      window.localStorage.setItem('desavii:lastWorkspace', last);
      expect(
        resolveHomePath({
          roles: ['CUSTOMER'],
          partnerships: [...PARTNERSHIP, ...EMPLOYMENT],
          locale: 'en',
        }),
      ).toBe(expected);
    },
  );

  test('a workspace chosen before the membership ended is not opened again', () => {
    window.localStorage.setItem('desavii:lastWorkspace', 'partner');
    expect(
      resolveHomePath({
        roles: ['CUSTOMER'],
        partnerships: EMPLOYMENT,
        locale: 'en',
      }),
    ).toBe('/en/employee');
  });

  test('an admin-area role wins over a partnership', () => {
    expect(
      resolveHomePath({
        roles: ['ADMIN'],
        partnerships: PARTNERSHIP,
        locale: 'en',
      }),
    ).toBe('/en/admin');
  });
});

describe('resolvePostAuthPath', () => {
  test('a safe return target wins over the role home', () => {
    expect(
      resolvePostAuthPath({
        redirect: '/ru/partner/apply',
        roles: ['ADMIN'],
        partnerships: [],
        locale: 'ru',
      }),
    ).toBe('/ru/partner/apply');
  });

  test('an unsafe return target falls back to the role home', () => {
    expect(
      resolvePostAuthPath({
        redirect: '//evil.example',
        roles: [],
        partnerships: [],
        locale: 'hy',
      }),
    ).toBe('/hy/account');
  });

  // Phase 1.2: right after registration the return target must also be a
  // page the new account may open — the same rule as after login.
  test.each([
    ['the admin area', '/hy/admin/users'],
    ['a partner workspace', '/hy/partner/dashboard'],
    ['the manager area', '/hy/manager'],
    ['the marketing area', '/hy/marketing/blog'],
    ['an auth entry page', '/hy/auth/login'],
    ['the partner registration page', '/hy/partner/register'],
  ])(
    'a brand-new customer is not sent into %s — the account opens instead',
    (_area, redirect) => {
      expect(
        resolvePostAuthPath({
          redirect,
          roles: ['CUSTOMER'],
          partnerships: [],
          locale: 'hy',
        }),
      ).toBe('/hy/account');
    },
  );

  test('a staff invitation or the partner application is resumed, in the current language with its query and fragment', () => {
    expect(
      resolvePostAuthPath({
        redirect: '/en/partner/invitations/synthetic-token?step=2#accept',
        roles: ['CUSTOMER'],
        partnerships: [],
        locale: 'ru',
      }),
    ).toBe('/ru/partner/invitations/synthetic-token?step=2#accept');
    expect(
      resolvePostAuthPath({
        redirect: '/en/partner/apply',
        roles: ['CUSTOMER'],
        partnerships: [],
        locale: 'hy',
      }),
    ).toBe('/hy/partner/apply');
  });

  test('a workspace this user does open is still honoured', () => {
    expect(
      resolvePostAuthPath({
        redirect: '/en/partner/bookings',
        roles: ['CUSTOMER'],
        partnerships: PARTNERSHIP,
        locale: 'en',
      }),
    ).toBe('/en/partner/bookings');
  });
});

describe('resolvePartnerStartPath', () => {
  test('a visitor creates a partner account first', () => {
    expect(
      resolvePartnerStartPath({ isAuthenticated: false, locale: 'hy' }),
    ).toBe('/hy/partner/register');
  });

  test('a signed-in customer applies with the account they already have', () => {
    expect(
      resolvePartnerStartPath({
        isAuthenticated: true,
        partnerships: [],
        locale: 'ru',
      }),
    ).toBe('/ru/partner/apply');
  });

  test('a company employee goes to the Employee Workspace', () => {
    expect(
      resolvePartnerStartPath({
        isAuthenticated: true,
        partnerships: EMPLOYMENT,
        locale: 'en',
      }),
    ).toBe('/en/employee');
  });

  test.each(['DRAFT', 'PENDING', 'NEEDS_CHANGES', 'REJECTED'])(
    'an owner whose only company is an application (%s) goes on with it',
    (status) => {
      const start = (partnerships) =>
        resolvePartnerStartPath({
          isAuthenticated: true,
          partnerships,
          locale: 'en',
        });
      const applying = {
        partner_id: 9,
        role: 'OWNER',
        verification_status: status,
      };
      expect(start([applying])).toBe('/en/partner/apply');
      expect(start([...PARTNERSHIP, applying])).toBe('/en/partner');
      // The application is not theirs, the workspace is.
      expect(start([{ ...applying, role: 'MANAGER' }])).toBe('/en/partner');
      expect(start([{ ...applying, role: 'EDITOR' }])).toBe('/en/employee');
    },
  );

  test('a signed-in partner member goes to the partner workspace', () => {
    expect(
      resolvePartnerStartPath({
        isAuthenticated: true,
        partnerships: PARTNERSHIP,
        locale: 'en',
      }),
    ).toBe('/en/partner');
  });
});

// Phase 1.1 (D07) — login redirects.
const ROLE_ACCOUNTS = {
  CUSTOMER: { roles: ['CUSTOMER'], partnerships: [] },
  PARTNER: { roles: ['CUSTOMER'], partnerships: PARTNERSHIP },
  EMPLOYEE: {
    roles: ['CUSTOMER'],
    partnerships: EMPLOYMENT,
  },
  ADMIN: { roles: ['ADMIN'], partnerships: [] },
  SUPER_ADMIN: { roles: ['SUPER_ADMIN'], partnerships: [] },
  MODERATOR: { roles: ['MODERATOR'], partnerships: [] },
  SUPPORT: { roles: ['SUPPORT'], partnerships: [] },
  MANAGER: { roles: ['MANAGER'], partnerships: [] },
  MARKETING: { roles: ['MARKETING'], partnerships: [] },
  MULTI_ROLE: {
    roles: ['CUSTOMER', 'MANAGER', 'MODERATOR'],
    partnerships: [
      { partner_id: 1, role: 'OWNER' },
      { partner_id: 2, role: 'EDITOR' },
    ],
  },
};

describe('resolvePostLoginPath — direct login (D07 scenario A)', () => {
  beforeEach(() => window.localStorage.clear());

  test.each(Object.keys(ROLE_ACCOUNTS))(
    '%s lands on the public homepage, never a workspace chosen by role',
    (who) => {
      window.localStorage.setItem('desavii:lastWorkspace', 'partner');
      expect(
        resolvePostLoginPath({ ...ROLE_ACCOUNTS[who], locale: 'hy' }),
      ).toBe('/hy');
    },
  );

  test.each(['hy', 'ru', 'en'])('keeps the %s language', (locale) => {
    expect(
      resolvePostLoginPath({ ...ROLE_ACCOUNTS.ADMIN, redirect: null, locale }),
    ).toBe(`/${locale}`);
  });
});

describe('resolvePostLoginPath — return to the requested page (scenarios B–D)', () => {
  // Until Phase 2.4 moderators worked in `/admin`, until Phase 2.5 employees
  // in `/partner`; links from then still have to reach the same record.
  test.each([
    ['MODERATOR', '/en/admin', '/en/moderator'],
    ['MODERATOR', '/en/admin/reviews/9?a=1#b', '/en/moderator/reviews/9?a=1#b'],
    ['MODERATOR', '/en/admin/partners/3', '/en/moderator/companies/3'],
    ['MULTI_ROLE', '/en/admin/listings', '/en/moderator/listings'],
    ['ADMIN', '/en/admin/reviews/9', '/en/admin/reviews/9'],
    ['EMPLOYEE', '/en/partner', '/en/employee'],
    [
      'EMPLOYEE',
      '/en/partner/bookings/5?a=1#b',
      '/en/employee/bookings/5?a=1#b',
    ],
    ['EMPLOYEE', '/en/partner/staff', '/en/employee/company'],
    // With both workspaces an address means what it says.
    ['MULTI_ROLE', '/en/partner/bookings/5', '/en/partner/bookings/5'],
    ['PARTNER', '/en/partner/bookings/5', '/en/partner/bookings/5'],
  ])('%s asking for %s arrives at %s', (who, redirect, target) => {
    expect(
      resolvePostLoginPath({ ...ROLE_ACCOUNTS[who], redirect, locale: 'en' }),
    ).toBe(target);
  });

  test.each([
    ['CUSTOMER', '/en/account/bookings/12?tab=docs#invoice'],
    ['CUSTOMER', '/en/booking/checkout?listingId=7&from=2026-12-20'],
    ['CUSTOMER', '/en/partner/apply'],
    ['CUSTOMER', '/en/partner/invitations/abc123'],
    ['CUSTOMER', '/en/listings/42?checkIn=2026-11-01#rooms'],
    ['PARTNER', '/en/partner/listings/37/rooms?unit=2'],
    ['EMPLOYEE', '/en/employee/schedule?date=2026-12-30'],
    ['MULTI_ROLE', '/en/employee/bookings/5'],
    ['ADMIN', '/en/admin/users?page=2'],
    ['SUPER_ADMIN', '/en/admin/settings'],
    ['MODERATOR', '/en/moderator/reviews/9?from=mail#reports'],
    ['SUPPORT', '/en/admin/contact-inquiries'],
    ['MANAGER', '/en/manager/listings/4/menu'],
    ['MARKETING', '/en/marketing/posts/3/preview'],
    ['MULTI_ROLE', '/en/manager/companies'],
    ['MULTI_ROLE', '/en/moderator/reviews'],
    ['MULTI_ROLE', '/en/partner/staff'],
    ['MULTI_ROLE', '/en/account/favorites'],
  ])('%s goes back to %s, path, query and fragment intact', (who, target) => {
    expect(
      resolvePostLoginPath({
        ...ROLE_ACCOUNTS[who],
        redirect: target,
        locale: 'en',
      }),
    ).toBe(target);
  });

  test.each([
    ['CUSTOMER', '/ru/admin'],
    ['CUSTOMER', '/ru/admin/users?page=2'],
    ['CUSTOMER', '/ru/moderator'],
    ['PARTNER', '/ru/moderator/listings/4'],
    ['ADMIN', '/ru/moderator/listings'],
    ['SUPPORT', '/ru/moderator'],
    ['MODERATOR', '/ru/admin/users'],
    ['CUSTOMER', '/ru/manager/bookings'],
    ['CUSTOMER', '/ru/marketing/posts'],
    ['CUSTOMER', '/ru/partner'],
    ['CUSTOMER', '/ru/partner/listings/37/rooms'],
    ['PARTNER', '/ru/admin/users'],
    ['PARTNER', '/ru/manager'],
    ['PARTNER', '/ru/employee'],
    ['CUSTOMER', '/ru/employee/bookings/5'],
    ['MANAGER', '/ru/employee'],
    ['EMPLOYEE', '/ru/partner/analytics'],
    ['EMPLOYEE', '/ru/marketing'],
    ['MODERATOR', '/ru/partner/staff'],
    ['MANAGER', '/ru/admin'],
    ['MARKETING', '/ru/admin/blog'],
    ['ADMIN', '/ru/marketing/posts'],
    ['ADMIN', '/ru/manager/companies'],
    ['MULTI_ROLE', '/ru/marketing/posts'],
  ])(
    '%s may not open %s, so they land on the homepage instead',
    (who, target) => {
      expect(
        resolvePostLoginPath({
          ...ROLE_ACCOUNTS[who],
          redirect: target,
          locale: 'ru',
        }),
      ).toBe('/ru');
    },
  );

  test('the page comes back in the language chosen on the login page', () => {
    expect(
      resolvePostLoginPath({
        ...ROLE_ACCOUNTS.CUSTOMER,
        redirect: '/en/account/bookings?status=CONFIRMED#upcoming',
        locale: 'hy',
      }),
    ).toBe('/hy/account/bookings?status=CONFIRMED#upcoming');
  });

  test.each([
    ['protocol-relative', '//evil.example/en/account'],
    ['absolute URL', 'https://evil.example/en/account'],
    ['backslash host', '/\\evil.example'],
    ['script URL', SCRIPT_URL],
    ['unknown locale', '/de/account'],
    ['malformed encoding', '/en/account/%E0%A4%A'],
    ['login page', '/en/auth/login?redirect=%2Fen%2Fadmin'],
    ['registration page', '/en/auth/register'],
    ['partner registration', '/en/partner/register'],
  ])('rejects a %s target and falls back to the homepage', (_kind, target) => {
    expect(
      resolvePostLoginPath({
        ...ROLE_ACCOUNTS.ADMIN,
        redirect: target,
        locale: 'en',
      }),
    ).toBe('/en');
  });
});

describe('canOpenAfterLogin', () => {
  test.each([
    ['an encoded segment', '/en/%61dmin/users'],
    ['repeated slashes', '/en//admin'],
    ['a different case', '/en/ADMIN'],
  ])(
    'checks the workspace a route would really match despite %s',
    (_how, path) => {
      expect(canOpenAfterLogin(path, ROLE_ACCOUNTS.CUSTOMER)).toBe(false);
      expect(canOpenAfterLogin(path, ROLE_ACCOUNTS.SUPPORT)).toBe(true);
    },
  );

  test('a public page needs nothing beyond being signed in', () => {
    expect(canOpenAfterLogin('/hy/search?q=garni', {})).toBe(true);
  });
});

describe('resolveAvailableWorkspaces (Phase 1.6)', () => {
  const ids = (input) =>
    resolveAvailableWorkspaces({ locale: 'ru', ...input }).map(({ id }) => id);

  test('lists each workspace with its landing page, in menu order', () => {
    expect(
      resolveAvailableWorkspaces({
        roles: ['CUSTOMER', 'MARKETING', 'ADMIN', 'MANAGER'],
        partnerships: PARTNERSHIP,
        locale: 'ru',
      }),
    ).toEqual([
      { id: 'customer', path: '/ru/account' },
      { id: 'partner', path: '/ru/partner' },
      { id: 'manager', path: '/ru/manager' },
      { id: 'admin', path: '/ru/admin' },
      { id: 'marketing', path: '/ru/marketing' },
    ]);
  });

  test.each([
    [['CUSTOMER'], [], ['customer']],
    [['CUSTOMER'], PARTNERSHIP, ['customer', 'partner']],
    [[], PARTNERSHIP, ['customer', 'partner']],
    [['CUSTOMER'], EMPLOYMENT, ['customer', 'employee']],
    [
      ['CUSTOMER', 'MANAGER'],
      [...PARTNERSHIP, ...EMPLOYMENT],
      ['customer', 'partner', 'employee', 'manager'],
    ],
    [['ADMIN'], [], ['admin']],
    [['SUPER_ADMIN'], [], ['admin']],
    [['MODERATOR'], [], ['moderator']],
    [['SUPPORT'], [], ['admin']],
    [['MANAGER'], [], ['manager']],
    [['MARKETING'], [], ['marketing']],
    [['CUSTOMER', 'MANAGER'], PARTNERSHIP, ['customer', 'partner', 'manager']],
    [
      ['CUSTOMER', 'MODERATOR'],
      PARTNERSHIP,
      ['customer', 'partner', 'moderator'],
    ],
  ])(
    'roles %j with partnerships %j open %j',
    (roles, partnerships, expected) => {
      expect(ids({ roles, partnerships })).toEqual(expected);
    },
  );

  test('every listed workspace is one a fresh login may return to', () => {
    const access = {
      roles: ['CUSTOMER', 'ADMIN', 'MANAGER', 'MARKETING'],
      partnerships: PARTNERSHIP,
    };
    resolveAvailableWorkspaces({ ...access, locale: 'en' }).forEach(
      ({ path }) => expect(canOpenAfterLogin(path, access)).toBe(true),
    );
  });

  test('never lists a workspace the guards would refuse', () => {
    expect(ids({ roles: ['CUSTOMER'], partnerships: [] })).not.toContain(
      'partner',
    );
    expect(ids({ roles: ['MANAGER'], partnerships: [] })).not.toContain(
      'admin',
    );
    expect(ids({ roles: ['MARKETING'], partnerships: [] })).not.toContain(
      'admin',
    );
  });
});

describe('resolveCurrentWorkspace (Phase 1.6)', () => {
  test.each([
    ['/en', null],
    ['/en/listings/7', null],
    ['/en/auth/login', null],
    ['/en/partner/apply', null],
    ['/en/partner/invitations/abc', null],
    ['/en/account', 'customer'],
    ['/en/account/bookings/3', 'customer'],
    ['/en/partner', 'partner'],
    ['/en/partner/listings/9/rooms', 'partner'],
    ['/en/employee/bookings', 'employee'],
    ['/en/manager/bookings', 'manager'],
    ['/en/admin', 'admin'],
    ['/en/marketing/posts/2', 'marketing'],
  ])('%s belongs to %s', (pathname, expected) => {
    expect(resolveCurrentWorkspace(pathname)).toBe(expected);
  });
});

describe('canOpenAfterLogin keeps its Phase 1.1 rules (Phase 1.6 regression)', () => {
  test('the customer area still needs nothing beyond being signed in', () => {
    expect(
      canOpenAfterLogin('/en/account/bookings', {
        roles: ['ADMIN'],
        partnerships: [],
      }),
    ).toBe(true);
  });
});
