/**
 * Phase 1.3 — logout and session lifecycle, end to end against the real
 * API: logging out of each workspace, Back and reload after logout, the
 * revoked refresh token, other tabs following a sign-out or a sign-in as a
 * different account, no cached data carried from one account to the next,
 * an unconfirmed logout (server unreachable) in all three languages, and a
 * keyboard-only logout at phone, tablet and desktop widths.
 *
 * Accounts: the seeded dev admin and vendor (as the other specs use them)
 * and fresh customers registered through the API for each test, so tests
 * never share a session.
 */

import { test, expect } from './fixtures.js';
import { registerByApi } from './accounts.js';
import { LOCALES, MESSAGES } from './localeTexts.js';
import { passSecondFactor } from './secondFactor.js';
import { startSlowApi } from './slowApi.js';

const KEYBOARD_WIDTHS = [390, 768, 1440];
const VIEWPORT_HEIGHT = 900;
const MAX_TABS_TO_MENU_ITEM = 10;
const HTTP_UNAUTHORIZED = 401;
const SLOW_ANSWER_MS = 1_000;
const REFRESH_PATH = '/api/v1/auth/refresh';
const PASSWORD = 'Synthetic!Pass2026';
const SEEDED_WORKSPACES = [
  {
    name: 'admin',
    email: 'admin@travelhub.dev',
    password: 'DevAdmin!2024',
    path: '/en/admin',
  },
  {
    name: 'partner',
    email: 'vendor@travelhub.dev',
    password: 'DevVendor!2024',
    path: '/en/partner',
  },
];

async function registerCustomer(request, prefix) {
  const { email, password } = await registerByApi(request, prefix, {
    firstName: 'Session',
  });
  return { email, password, name: `Session ${prefix}` };
}

function labels(locale) {
  const messages = MESSAGES[locale];
  return {
    accountMenu: messages.a11y.userMenu,
    logout: messages.nav.logout,
    login: messages.auth.login.submit,
    notConfirmed: messages.auth.logout.notConfirmed,
  };
}

async function logIn(
  page,
  { email, password },
  { locale = 'en', returnTo } = {},
) {
  const query = returnTo ? `?redirect=${encodeURIComponent(returnTo)}` : '';
  await page.goto(`/${locale}/auth/login${query}`);
  await page.locator('input[autocomplete="email"]').fill(email);
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.getByRole('button', { name: labels(locale).login }).click();
  await passSecondFactor(page, email);
  await expect(page).toHaveURL(new RegExp(`${returnTo ?? `/${locale}`}$`));
}

async function logOutFromMenu(page, locale = 'en') {
  const { accountMenu: menuName, logout } = labels(locale);
  await page.getByRole('button', { name: menuName }).click();
  await page.getByRole('menuitem', { name: logout }).click();
}

function accountMenu(page, locale = 'en') {
  return page.getByRole('button', { name: labels(locale).accountMenu });
}

/** Runs `step` for each item, one after another. */
function inSequence(items, step) {
  return items.reduce(
    (previous, item) => previous.then(() => step(item)),
    Promise.resolve(),
  );
}

/** Presses Tab until `target` has focus, at most `remaining` times. */
async function tabUntilFocused(page, target, remaining) {
  const focused = await target.evaluate((el) => el === document.activeElement);
  if (focused || remaining === 0) return;
  await page.keyboard.press('Tab');
  await tabUntilFocused(page, target, remaining - 1);
}

async function refreshCookie(context) {
  return (await context.cookies()).find((c) => c.name === 'refresh_token');
}

async function sessionCookieNames(context) {
  return (await context.cookies())
    .map((c) => c.name)
    .filter((name) => name === 'refresh_token' || name === 'session_hint');
}

test.describe('Logout from every workspace', () => {
  SEEDED_WORKSPACES.forEach((workspace) => {
    test(`${workspace.name}: home after logout, Back and reload do not restore the workspace, the old session is revoked`, async ({
      page,
      context,
    }) => {
      await logIn(page, workspace, { returnTo: workspace.path });
      const oldCookie = await refreshCookie(context);
      expect(oldCookie).toBeDefined();

      await logOutFromMenu(page);
      await expect(page).toHaveURL(/\/en$/);
      await expect(accountMenu(page)).toHaveCount(0);
      expect(await sessionCookieNames(context)).toEqual([]);

      await page.goBack();
      await expect(page).toHaveURL(/\/en\/auth\/login/);

      await page.goto(workspace.path);
      await expect(page).toHaveURL(/\/en\/auth\/login/);

      const replay = await page.request.post('/api/v1/auth/refresh', {
        data: { refresh_token: oldCookie.value },
      });
      expect(replay.status()).toBe(HTTP_UNAUTHORIZED);
    });
  });

  test('customer: logout from the account area, repeated protected visits stay signed out', async ({
    page,
    request,
  }) => {
    const customer = await registerCustomer(request, 'logout-customer');
    await logIn(page, customer, { returnTo: '/en/account' });

    await logOutFromMenu(page);
    await expect(page).toHaveURL(/\/en$/);

    await inSequence(
      ['/en/account', '/en/account/bookings', '/en/account/favorites'],
      async (path) => {
        await page.goto(path);
        await expect(page).toHaveURL(/\/en\/auth\/login/);
      },
    );
    await page.reload();
    await expect(accountMenu(page)).toHaveCount(0);
  });
});

test.describe('Leaving a page while its session is being renewed', () => {
  test('a reload before the renewal is answered keeps the person signed in', async ({
    page,
    request,
  }) => {
    const customer = await registerCustomer(request, 'reload-renewal');
    await logIn(page, customer, { returnTo: '/en/account' });
    const slowApi = await startSlowApi(SLOW_ANSWER_MS);
    try {
      await page.route(`**${REFRESH_PATH}`, (route) =>
        route.continue({ url: `${slowApi.origin}${REFRESH_PATH}` }),
      );
      await page.reload({ waitUntil: 'commit' });
      await slowApi.firstAnswer;
      await page.reload();

      await expect(accountMenu(page)).toBeVisible();
      await expect(page).toHaveURL(/\/en\/account$/);
      await page.reload();
      await expect(accountMenu(page)).toBeVisible();
    } finally {
      await slowApi.close();
    }
  });
});

test.describe('Other tabs follow the session', () => {
  test('logging out in one tab signs the other tab out of its protected page', async ({
    context,
    request,
  }) => {
    const customer = await registerCustomer(request, 'two-tabs-logout');
    const first = await context.newPage();
    await logIn(first, customer, { returnTo: '/en/account' });
    const second = await context.newPage();
    await second.goto('/en/account/profile');
    await expect(accountMenu(second)).toBeVisible();

    await logOutFromMenu(first);

    await expect(second).toHaveURL(/\/en\/auth\/login/);
    await expect(accountMenu(second)).toHaveCount(0);
  });

  test('signing in as another account in one tab switches the other tab to it', async ({
    context,
    request,
  }) => {
    const firstAccount = await registerCustomer(request, 'switch-first');
    const secondAccount = await registerCustomer(request, 'switch-second');
    const first = await context.newPage();
    await logIn(first, firstAccount, { returnTo: '/en/account' });
    const second = await context.newPage();
    await second.goto('/en/account');
    await expect(second.getByText(firstAccount.name)).toBeVisible();

    await logOutFromMenu(first);
    await logIn(first, secondAccount);

    // No reload in the second tab: it follows the sign-in on its own.
    await expect(second.getByText(secondAccount.name)).toBeVisible();
    await expect(second.getByText(firstAccount.name)).toHaveCount(0);
  });

  test('several tabs restoring one session at once keep it alive', async ({
    context,
    request,
  }) => {
    const customer = await registerCustomer(request, 'parallel-restore');
    const first = await context.newPage();
    await logIn(first, customer, { returnTo: '/en/account' });
    const tabs = [first, await context.newPage(), await context.newPage()];

    await Promise.all(tabs.map((tab) => tab.goto('/en/account')));

    await Promise.all(
      tabs.map((tab) => expect(accountMenu(tab)).toBeVisible()),
    );
    const later = await context.newPage();
    await later.goto('/en/account');
    await expect(later).toHaveURL(/\/en\/account$/);
    await expect(accountMenu(later)).toBeVisible();
  });
});

test.describe('No data carried between accounts', () => {
  test('the next account in the same tab never sees the previous account’s favourites', async ({
    page,
    request,
  }) => {
    const firstAccount = await registerCustomer(request, 'cache-first');
    const secondAccount = await registerCustomer(request, 'cache-second');
    const search = await (await request.get('/api/v1/search?limit=1')).json();
    const [listing] = search.data;
    const token = (
      await (
        await request.post('/api/v1/auth/login', { data: firstAccount })
      ).json()
    ).data.access_token;
    const added = await request.post('/api/v1/favorites', {
      data: { listingId: listing.id },
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(added.ok()).toBe(true);

    await logIn(page, firstAccount, { returnTo: '/en/account/favorites' });
    await expect(page.getByText(listing.title).first()).toBeVisible();
    await logOutFromMenu(page);
    await expect(page).toHaveURL(/\/en$/);

    // In-app only from here on: the first account's data could survive
    // only in the page's memory, never across a page load.
    await page
      .getByRole('link', { name: labels('en').login })
      .first()
      .click();
    await page.locator('input[autocomplete="email"]').fill(secondAccount.email);
    await page.locator('input[autocomplete="current-password"]').fill(PASSWORD);
    await page.getByRole('button', { name: labels('en').login }).click();
    await expect(page).toHaveURL(/\/en$/);
    await accountMenu(page).click();
    await page.getByRole('menuitem', { name: 'Profile' }).click();
    await page.locator('a[href="/en/account/favorites"]').first().click();

    await expect(page).toHaveURL(/\/en\/account\/favorites$/);
    await expect(page.getByText(listing.title)).toHaveCount(0);
  });
});

test.describe('Logout the server cannot confirm', () => {
  LOCALES.forEach((locale) => {
    test(`${locale}: signed out here, told so, and a reload does not sign back in`, async ({
      page,
      context,
      request,
    }) => {
      const customer = await registerCustomer(request, `offline-${locale}`);
      await logIn(page, customer, { locale, returnTo: `/${locale}/account` });
      await page.route('**/api/v1/auth/logout', (route) =>
        route.abort('failed'),
      );

      await logOutFromMenu(page, locale);

      await expect(page).toHaveURL(new RegExp(`/${locale}$`));
      await expect(
        page
          .getByRole('status')
          .filter({ hasText: labels(locale).notConfirmed }),
      ).toBeVisible();
      expect(await sessionCookieNames(context)).not.toContain('session_hint');

      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await page.reload();
      await expect(accountMenu(page, locale)).toHaveCount(0);
      await page.goto(`/${locale}/account`);
      await expect(page).toHaveURL(new RegExp(`/${locale}/auth/login`));
    });
  });
});

test.describe('Keyboard logout across widths', () => {
  KEYBOARD_WIDTHS.forEach((width) => {
    test(`${width}px: the account menu and its logout item work from the keyboard`, async ({
      page,
      request,
    }) => {
      await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
      const customer = await registerCustomer(request, `keyboard-${width}`);
      await logIn(page, customer, { returnTo: '/en/account' });

      // Below the laptop breakpoint the header actions, the account menu
      // among them, live in the mobile menu.
      const menuButton = page.getByRole('button', {
        name: MESSAGES.en.a11y.openMenu,
      });
      await expect(menuButton.or(accountMenu(page)).first()).toBeVisible();
      if (await menuButton.isVisible()) {
        await menuButton.focus();
        await page.keyboard.press('Enter');
        await tabUntilFocused(page, accountMenu(page), MAX_TABS_TO_MENU_ITEM);
      } else {
        await accountMenu(page).focus();
      }
      await expect(accountMenu(page)).toBeFocused();
      await page.keyboard.press('Enter');
      const logoutItem = page.getByRole('menuitem', {
        name: labels('en').logout,
      });
      await expect(logoutItem).toBeVisible();
      await tabUntilFocused(page, logoutItem, MAX_TABS_TO_MENU_ITEM);
      await expect(logoutItem).toBeFocused();
      await page.keyboard.press('Enter');

      await expect(page).toHaveURL(/\/en$/);
      await expect(accountMenu(page)).toHaveCount(0);
    });
  });
});
