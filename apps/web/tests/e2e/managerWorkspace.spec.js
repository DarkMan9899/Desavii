/**
 * The Manager Workspace (Phase 2.3), end to end: a disposable sign-up the
 * admin makes the manager of two demo companies.
 * - every entry of the menu opens its page, in the company selected in the
 *   header, and what only an owner does is neither offered nor routed;
 * - choosing a company shows its records and none of the other one's, also
 *   after a reload; a direct link to a record opens its own company;
 * - every page of a listing keeps its breadcrumbs, tabs and links in this
 *   workspace (TD-153);
 * - a company that is not assigned stays closed for a typed address;
 * - on a phone the menu is a drawer and no page scrolls sideways.
 */

import { test, expect, request as playwrightRequest } from './fixtures.js';
import { createAssignedManager } from './promotedAccounts.js';
import { loginPageReturningTo } from './loginReturn.js';
import { ADMIN, apiAccessToken } from './secondFactor.js';

const API_BASE = 'http://localhost:4000/api/v1/';
const MENU = [
  ['Overview', ''],
  ['Assigned companies', '/companies'],
  ['Bookings by company', '/bookings-by-company'],
  ['Bookings', '/bookings'],
  ['Calendar and prices', '/calendar'],
  ['Listings', '/listings'],
  ['Reviews', '/reviews'],
  ['Analytics', '/analytics'],
  ['Promotions', '/promotions'],
  ['Messages', '/messages'],
  ['Notifications', '/notifications'],
];
const OWNER_PAGES = ['profile', 'staff', 'connections', 'ai/usage'];

let adminApi;
// Two companies with published listings, and a third nobody assigns.
let first;
let second;
let foreign;
let manager;

/** A few published listings of a company, with their English titles. */
async function publishedListingsOf(companyId) {
  const response = await adminApi.get(
    `listings?partnerId=${companyId}&locale=en&limit=3`,
  );
  const { data } = await response.json();
  return Promise.all(
    data.map(async ({ id }) => {
      const detail = await (await adminApi.get(`listings/${id}`)).json();
      const { title } = detail.data.translations.find(
        ({ language_code: language }) => language === 'en',
      );
      return { id, title };
    }),
  );
}

async function signIn(page, target) {
  await page.goto(loginPageReturningTo(target));
  await page.getByLabel('Email').fill(manager.email);
  await page.getByLabel(/^Password/).fill(manager.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(new RegExp(`${target}$`));
}

const companyField = (page) =>
  page.locator('header').getByRole('combobox', { name: 'Active company' });

async function selectCompany(page, company) {
  await companyField(page).click();
  await page
    .getByRole('option', { name: company.display_name, exact: true })
    .click();
  await expect(companyField(page)).toContainText(company.display_name);
}

const menuOf = (scope) =>
  scope.getByRole('navigation', { name: 'Manager', exact: true });

test.describe('Manager Workspace', () => {
  test.beforeAll(async () => {
    adminApi = await playwrightRequest.newContext({
      baseURL: API_BASE,
      extraHTTPHeaders: {
        Authorization: `Bearer ${await apiAccessToken(ADMIN)}`,
      },
    });
    // The seeded companies come first; the newest are those of other specs.
    const companies = (
      await (await adminApi.get('partners/admin?sort=oldest')).json()
    ).data;
    const withListings = await Promise.all(
      companies.map(async (company) => ({
        ...company,
        listings: await publishedListingsOf(company.id),
      })),
    );
    [first, second, foreign] = withListings.filter(
      ({ listings }) => listings.length > 0,
    );
    expect(foreign).toBeDefined();
    manager = await createAssignedManager(adminApi, [first.id, second.id]);
  });

  test.afterAll(async () => {
    await adminApi.dispose();
  });

  test('every entry of the menu opens its page, and nothing of an owner is there', async ({
    page,
  }) => {
    await signIn(page, '/en/manager');
    await selectCompany(page, second);
    const links = menuOf(page).getByRole('link');
    await expect(links).toHaveCount(MENU.length);

    await MENU.reduce(async (previous, [name, path]) => {
      await previous;
      const link = menuOf(page).getByRole('link', { name, exact: true });
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/en/manager${path}(\\?.*)?$`));
      await expect(link).toHaveAttribute('aria-current', 'page');
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(companyField(page)).toContainText(second.display_name);
    }, Promise.resolve());

    await OWNER_PAGES.reduce(async (previous, path) => {
      await previous;
      await page.goto(`/en/manager/${path}`);
      await expect(
        page.getByRole('heading', { name: 'Page not found' }),
      ).toBeVisible();
    }, Promise.resolve());
  });

  test('choosing a company shows its listings only, and a direct link opens the company of its record', async ({
    page,
  }) => {
    await signIn(page, '/en/manager/listings');
    const main = page.getByRole('main');

    await selectCompany(page, first);
    await expect(main.getByText(first.listings[0].title).first()).toBeVisible();
    await selectCompany(page, second);
    await expect(
      main.getByText(second.listings[0].title).first(),
    ).toBeVisible();
    await expect(main.getByText(first.listings[0].title)).toHaveCount(0);

    await page.reload();
    await expect(companyField(page)).toContainText(second.display_name);

    await page.goto(`/en/manager/listings/${first.listings[0].id}`);
    await expect(
      page.getByRole('heading', { level: 1, name: first.listings[0].title }),
    ).toBeVisible();
    await expect(companyField(page)).toContainText(first.display_name);
  });

  test('every page of a listing keeps its links in this workspace', async ({
    page,
  }) => {
    await signIn(page, '/en/manager/listings');
    await page.goto(`/en/manager/listings/${first.listings[0].id}`);
    const main = page.getByRole('main');
    const pages = main
      .getByRole('navigation')
      .locator(`a[href*="/manager/listings/${first.listings[0].id}"]`);
    await expect(pages.first()).toBeVisible();
    const hrefs = await pages.evaluateAll((links) => [
      ...new Set(links.map((link) => link.getAttribute('href'))),
    ]);
    expect(hrefs.length).toBeGreaterThan(2);

    await hrefs.reduce(async (previous, href) => {
      await previous;
      await page.goto(href);
      const back = main
        .getByRole('navigation', { name: 'Breadcrumb' })
        .getByRole('link', { name: 'Listings' });
      await expect(back).toHaveAttribute('href', '/en/manager/listings');
      await expect(page.locator('a[href*="/partner/"]')).toHaveCount(0);
    }, Promise.resolve());
  });

  test('a company that is not assigned stays closed', async ({ page }) => {
    await signIn(page, '/en/manager/companies');
    const main = page.getByRole('main');
    await expect(main.getByText(first.display_name).first()).toBeVisible();
    await expect(main.getByText(foreign.display_name)).toHaveCount(0);

    const [listing] = foreign.listings;
    await [
      `listings/${listing.id}/edit`,
      `listings/${listing.id}/rooms`,
      `analytics/listings/${listing.id}`,
    ].reduce(async (previous, path) => {
      await previous;
      await page.goto(`/en/manager/${path}`);
      await expect(
        main.getByText(/This record was not found|Access restricted/).first(),
      ).toBeVisible();
      await expect(main.getByText(listing.title)).toHaveCount(0);
    }, Promise.resolve());
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('the menu is a drawer and no page scrolls sideways', async ({
      page,
    }) => {
      // A page load for every entry of the menu: 20 to 24 s alone.
      test.slow();
      await signIn(page, '/en/manager');
      await page
        .locator('header')
        .getByRole('button', { name: 'Open menu' })
        .click();
      const drawer = page.getByRole('dialog');
      await expect(menuOf(drawer).getByRole('link')).toHaveCount(MENU.length);
      await menuOf(drawer)
        .getByRole('link', { name: 'Bookings', exact: true })
        .click();
      await expect(page).toHaveURL(/\/en\/manager\/bookings$/);
      await expect(drawer).toHaveCount(0);

      await MENU.reduce(async (previous, [, path]) => {
        await previous;
        await page.goto(`/en/manager${path}`);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow, `/manager${path}`).toBeLessThanOrEqual(0);
      }, Promise.resolve());
    });
  });
});
