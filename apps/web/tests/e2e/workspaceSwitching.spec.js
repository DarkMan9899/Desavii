/**
 * Workspace switching (Phase 1.6), end to end — one account, several
 * authorized workspaces, chosen from the existing account menu:
 * - the menu lists exactly the workspaces the account may open, marks the
 *   one the current page belongs to (none on the public site), and each
 *   item opens that workspace's landing page without a new sign-in;
 * - the workspace survives a reload, back/forward and a language change;
 * - after leaving a workspace the same identity is still signed in, and a
 *   workspace the account may not open stays forbidden;
 * - logging out from a workspace and back in lands on the public homepage
 *   (D07: a role never picks the destination).
 * Accounts: the seeded partner owner and customer, plus disposable sign-ups
 * the admin promotes to MANAGER / MARKETING (removed by the next
 * `db:seed:demo`). Company-context alignment of listing links (TD-071) is
 * covered by unit tests (`AlignListingCompany`) and the isolated browser
 * matrix, which have multi-company accounts this seed does not.
 *
 * TD-072 (language change while a workspace switch is still loading): the
 * next workspace's page code is held at the network until the language has
 * been chosen, so the "previous workspace still on screen" window is open
 * for exactly as long as the test needs — no timers.
 */

import { readFileSync } from 'node:fs';
import { test, expect, resetRateLimits } from './fixtures.js';
import { createPromotedAccount, PROMOTE_PATHS } from './promotedAccounts.js';

const CUSTOMER = {
  email: 'customer@travelhub.dev',
  password: 'DevCustomer!2024',
};
const PARTNER = { email: 'vendor@travelhub.dev', password: 'DevVendor!2024' };

async function login(page, { email, password }) {
  await resetRateLimits();
  await page.context().clearCookies();
  await page.goto('/en/auth/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  // D07: a direct login lands on the public homepage, never a workspace.
  await expect(page).toHaveURL(/\/en$/);
}

async function openMenu(page, label = 'Account menu') {
  await page.getByRole('button', { name: label }).first().click();
  return page.getByRole('menu');
}

async function workspaceItems(page, label) {
  const menu = await openMenu(page, label);
  const items = await menu.getByRole('menuitem').evaluateAll((elements) =>
    elements
      .filter((element) => element.closest('[role="menu"]'))
      .map((element) => ({
        name: element.textContent.trim(),
        href: element.getAttribute('href'),
        current: element.hasAttribute('aria-current'),
      })),
  );
  await page.keyboard.press('Escape');
  return items;
}

// Each workspace layout's own navigation landmark (`Sidebar` aria-label).
const WORKSPACE_NAVIGATION = {
  'Customer Account': 'My Account',
  'Partner Dashboard': 'Partner',
  'Manager Dashboard': 'Manager',
  'Marketing Dashboard': 'Marketing',
};

async function chooseWorkspace(page, name, label) {
  const menu = await openMenu(page, label);
  await menu.getByRole('menuitem', { name, exact: true }).click();
  // The URL changes at once; the chosen workspace's layout replaces the
  // previous one only once its page has loaded — act on the page the user
  // actually sees, not on the layout that is leaving.
  await expect(
    page.getByRole('navigation', {
      name: WORKSPACE_NAVIGATION[name],
      exact: true,
    }),
  ).toBeVisible();
}

const named = (items, name) => items.find((item) => item.name === name);

const MESSAGES = Object.fromEntries(
  ['hy', 'ru', 'en'].map((locale) => [
    locale,
    JSON.parse(
      readFileSync(
        new URL(`../../public/locales/${locale}/common.json`, import.meta.url),
        'utf8',
      ),
    ),
  ]),
);
const LANGUAGE_BUTTONS = { hy: 'ՀՅ', ru: 'РУ', en: 'EN' };
// A language click re-translates the page still on screen at once, so the
// switcher group is matched by its name in any of the three languages.
const SWITCH_LANGUAGE_NAME = new RegExp(
  `^(${Object.values(MESSAGES)
    .map((messages) => messages.a11y.switchLanguage)
    .join('|')})$`,
);
const MARKETING_PAGE_MODULE =
  '**/src/pages/marketing/MarketingDashboardPage.jsx*';

/**
 * Holds the Marketing page's code at the network until `release()` — while
 * it is held, a switch to the Marketing Workspace stays pending and the
 * Manager Workspace stays on screen.
 */
async function holdMarketingPage(page) {
  let release;
  const released = new Promise((resolve) => {
    release = resolve;
  });
  let markRequested;
  const requested = new Promise((resolve) => {
    markRequested = resolve;
  });
  await page.route(MARKETING_PAGE_MODULE, async (route) => {
    markRequested();
    await released;
    await route.continue();
  });
  return { requested, release };
}

const visible = (locator) => locator.filter({ visible: true }).first();

/** Opens the account menu, which is in the Manager header at every width. */
async function openAccountMenu(page, messages) {
  await visible(
    page.getByRole('button', { name: messages.a11y.userMenu }),
  ).click();
  return visible(page.getByRole('menu'));
}

/**
 * Manager Workspace → Marketing Workspace from the account menu, then the
 * given language buttons while the Marketing page is still loading.
 */
async function switchWorkspaceThenLanguage(page, { from, clicks, isPhone }) {
  const account = await createPromotedAccount([
    PROMOTE_PATHS.MANAGER,
    PROMOTE_PATHS.MARKETING,
  ]);
  await login(page, account);
  await page.goto(`/${from}/manager`);
  const fromMessages = MESSAGES[from];
  // The workspace's own page tells it is on screen: on a phone its menu is
  // in a drawer (Phase 2.3). Nobody assigned this account a company yet.
  const managerPage = page.getByRole('heading', {
    level: 1,
    name: fromMessages.manager.companies.none.title,
    includeHidden: true,
  });
  await expect(managerPage).toBeVisible();

  const marketingPage = await holdMarketingPage(page);
  const menu = await openAccountMenu(page, fromMessages);
  await menu.locator(`a[href="/${from}/marketing"]`).click();
  await marketingPage.requested;
  // The switch is pending: new URL, previous workspace still on screen.
  await expect(page).toHaveURL(new RegExp(`/${from}/marketing$`));
  await expect(managerPage).toBeVisible();

  // On a phone the languages are in the menu drawer.
  if (isPhone) {
    await page
      .getByRole('button', { name: fromMessages.a11y.openMenu })
      .click();
  }
  const languages = visible(
    page.getByRole('group', { name: SWITCH_LANGUAGE_NAME }),
  );
  await clicks.reduce(async (previous, locale) => {
    await previous;
    await languages
      .getByRole('button', { name: LANGUAGE_BUTTONS[locale], exact: true })
      .click();
  }, Promise.resolve());
  marketingPage.release();
}

async function expectMarketingWorkspaceIn(page, locale) {
  await expect(page).toHaveURL(new RegExp(`/${locale}/marketing$`));
  await expect(
    page.getByRole('navigation', { name: MESSAGES[locale].nav.marketing }),
  ).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: MESSAGES[locale].nav.manager }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: MESSAGES[locale].manager.companies.none.title,
    }),
  ).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('lang', locale);
}

test.describe('Workspace switching (Phase 1.6)', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('a partner owner switches public → Partner → Customer → Partner without signing in again', async ({
    page,
  }) => {
    await login(page, PARTNER);

    const onPublic = await workspaceItems(page);
    expect(named(onPublic, 'Customer Account')).toMatchObject({
      href: '/en/account',
      current: false,
    });
    expect(named(onPublic, 'Partner Dashboard')).toMatchObject({
      href: '/en/partner',
      current: false,
    });
    expect(named(onPublic, 'Manager Dashboard')).toBeUndefined();
    expect(named(onPublic, 'Admin Dashboard')).toBeUndefined();

    await chooseWorkspace(page, 'Partner Dashboard');
    await expect(page).toHaveURL(/\/en\/partner$/);
    expect(named(await workspaceItems(page), 'Partner Dashboard').current).toBe(
      true,
    );

    await chooseWorkspace(page, 'Customer Account');
    await expect(page).toHaveURL(/\/en\/account$/);
    expect(named(await workspaceItems(page), 'Customer Account').current).toBe(
      true,
    );

    // Back returns to the Partner Workspace, forward to the customer one.
    await page.goBack();
    await expect(page).toHaveURL(/\/en\/partner$/);
    await page.goForward();
    await expect(page).toHaveURL(/\/en\/account$/);

    // Still the same signed-in identity: a protected page opens directly.
    await page.goto('/en/partner/bookings');
    await expect(page).toHaveURL(/\/en\/partner\/bookings$/);
    expect(named(await workspaceItems(page), 'Partner Dashboard').current).toBe(
      true,
    );
  });

  test('a customer promoted to MANAGER and MARKETING chooses each workspace; reload and language keep it', async ({
    page,
  }) => {
    const account = await createPromotedAccount([
      PROMOTE_PATHS.MANAGER,
      PROMOTE_PATHS.MARKETING,
    ]);
    await login(page, account);

    expect(
      (await workspaceItems(page)).filter(({ href }) => href !== null),
    ).toEqual(
      expect.arrayContaining([
        { name: 'Customer Account', href: '/en/account', current: false },
        { name: 'Manager Dashboard', href: '/en/manager', current: false },
        {
          name: 'Marketing Dashboard',
          href: '/en/marketing',
          current: false,
        },
      ]),
    );
    const onPublic = await workspaceItems(page);
    expect(named(onPublic, 'Partner Dashboard')).toBeUndefined();
    expect(named(onPublic, 'Admin Dashboard')).toBeUndefined();

    await chooseWorkspace(page, 'Manager Dashboard');
    await expect(page).toHaveURL(/\/en\/manager$/);
    await page.reload();
    await expect(page).toHaveURL(/\/en\/manager$/);
    expect(named(await workspaceItems(page), 'Manager Dashboard').current).toBe(
      true,
    );

    await chooseWorkspace(page, 'Marketing Dashboard');
    await expect(page).toHaveURL(/\/en\/marketing$/);

    // Changing the language keeps the workspace (and marks it in Russian).
    await page
      .getByRole('group', { name: 'Switch language' })
      .getByRole('button', { name: 'РУ' })
      .click();
    await expect(page).toHaveURL(/\/ru\/marketing$/);
    expect(
      named(await workspaceItems(page, 'Меню аккаунта'), 'Панель маркетинга'),
    ).toMatchObject({ href: '/ru/marketing', current: true });

    // A workspace this account may not open stays forbidden.
    await page.goto('/en/admin');
    await expect(page.getByText('Access restricted')).toBeVisible();
  });

  test('every entry of the Manager and Marketing menus opens its page', async ({
    page,
  }) => {
    // Every page of two workspaces, one after another.
    test.slow();
    const account = await createPromotedAccount([
      PROMOTE_PATHS.MANAGER,
      PROMOTE_PATHS.MARKETING,
    ]);
    await login(page, account);

    const openEveryEntryOf = async (workspace) => {
      await page.goto(`/en/${workspace}`);
      const links = page
        .getByRole('navigation', { name: MESSAGES.en.nav[workspace] })
        .getByRole('link');
      await expect(links.first()).toBeVisible();
      const hrefs = await links.evaluateAll((elements) =>
        elements.map((element) => element.getAttribute('href')),
      );
      await hrefs.reduce(async (previous, href) => {
        await previous;
        await page.goto(href);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(links.first()).toBeVisible();
      }, Promise.resolve());
      return hrefs;
    };

    // Nobody assigned a company yet: the pages about one company are not
    // offered (`managerWorkspace.spec.js` opens them with companies).
    expect(await openEveryEntryOf('manager')).toEqual(
      [
        '',
        '/companies',
        '/bookings-by-company',
        '/messages',
        '/notifications',
      ].map((path) => `/en/manager${path}`),
    );
    expect(await openEveryEntryOf('marketing')).toContain('/en/marketing');
  });

  test('logging out from a workspace and in again lands on the homepage, not the last workspace', async ({
    page,
  }) => {
    await login(page, PARTNER);
    await chooseWorkspace(page, 'Partner Dashboard');
    await expect(page).toHaveURL(/\/en\/partner$/);

    const menu = await openMenu(page);
    await menu.getByRole('menuitem', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/en$/);
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'Log in' }),
    ).toBeVisible();

    await login(page, PARTNER);
  });

  test('a plain customer sees no workspace choice and cannot open the Manager Workspace', async ({
    page,
  }) => {
    await login(page, CUSTOMER);
    const items = await workspaceItems(page);
    expect(named(items, 'Customer Account')).toBeUndefined();
    expect(named(items, 'Partner Dashboard')).toBeUndefined();
    expect(named(items, 'My Account')).toMatchObject({ href: '/en/account' });

    await page.goto('/en/manager');
    await expect(page.getByText('Access restricted')).toBeVisible();
  });
});

test.describe('Workspace switching on a phone (Phase 1.6)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the account menu inside the mobile navigation switches workspace', async ({
    page,
  }) => {
    await login(page, PARTNER);
    await page.getByRole('button', { name: 'Open menu' }).click();
    const drawer = page.getByRole('dialog');
    await drawer.getByRole('button', { name: 'Account menu' }).click();
    await page
      .getByRole('menu')
      .getByRole('menuitem', { name: 'Partner Dashboard', exact: true })
      .click();
    await expect(page).toHaveURL(/\/en\/partner$/);
  });
});

const LANGUAGE_CASES = [
  { from: 'en', to: 'ru' },
  { from: 'ru', to: 'hy' },
  { from: 'hy', to: 'en' },
];

[
  ['desktop', { width: 1280, height: 900 }, false],
  ['phone', { width: 390, height: 844 }, true],
].forEach(([device, viewport, isPhone]) => {
  test.describe(`Language change during a workspace switch — ${device} (TD-072)`, () => {
    test.use({ viewport, hasTouch: isPhone });

    LANGUAGE_CASES.forEach(({ from, to }) => {
      test(`${from.toUpperCase()} → ${to.toUpperCase()} while the Marketing Workspace loads opens the Marketing Workspace, not the Manager one`, async ({
        page,
      }) => {
        await switchWorkspaceThenLanguage(page, {
          from,
          clicks: [to],
          isPhone,
        });
        await expectMarketingWorkspaceIn(page, to);
      });
    });
  });
});

test.describe('Rapid language changes during a workspace switch (TD-072)', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('EN → RU → HY → EN while the Marketing Workspace loads: the last language wins', async ({
    page,
  }) => {
    await switchWorkspaceThenLanguage(page, {
      from: 'en',
      clicks: ['ru', 'hy', 'en'],
      isPhone: false,
    });
    await expectMarketingWorkspaceIn(page, 'en');
  });
});
