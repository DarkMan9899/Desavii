/**
 * Phase 1.1 — login redirects per D07, end to end against the real backend
 * (seeded demo accounts, `npm run db:seed:demo`):
 * - a protected page sends the visitor to log in and straight back to the
 *   same page — path, query and fragment intact — in one navigation;
 * - a return target the account may not open, or one that is not a trusted
 *   internal path, falls back to the public homepage, never a Forbidden page
 *   or another origin;
 * - the return target follows the login page's language;
 * - a failed login keeps the return target for the retry;
 * - refresh, back and forward keep working after the return;
 * - signed out, every protected workspace still sends to the login page.
 *
 * The browser-side choice is UX only: the API's own authorization stays the
 * boundary for every request the returned page makes.
 */

import { test, expect, resetRateLimits } from './fixtures.js';
import { ADMIN, passSecondFactor } from './secondFactor.js';

const CUSTOMER = {
  email: 'customer@travelhub.dev',
  password: 'DevCustomer!2024',
};
const PARTNER = { email: 'vendor@travelhub.dev', password: 'DevVendor!2024' };

/** Locale-agnostic: the same login form in HY, RU and EN. */
async function submitLogin(page, { email, password }) {
  await resetRateLimits();
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.locator('form button[type="submit"]').click();
  await passSecondFactor(page, email);
}

function loginWithReturn(path, locale = 'en') {
  return `/${locale}/auth/login?redirect=${encodeURIComponent(path)}`;
}

test.describe('Login redirects (D07)', () => {
  test('a protected page returns the visitor to the same page, query and fragment intact, in one navigation', async ({
    page,
  }) => {
    await page.goto('/en');
    await page.goto('/en/account/bookings?status=CONFIRMED#upcoming');
    await expect(page).toHaveURL(
      loginWithReturn('/en/account/bookings?status=CONFIRMED#upcoming'),
    );

    const entriesBefore = await page.evaluate(() => window.history.length);
    await submitLogin(page, CUSTOMER);

    await expect(page).toHaveURL(
      /\/en\/account\/bookings\?status=CONFIRMED#upcoming$/,
    );
    // The login page was replaced by the destination — no extra entry.
    expect(await page.evaluate(() => window.history.length)).toBe(
      entriesBefore,
    );
  });

  test('a page the account may not open falls back to the homepage, never a Forbidden page', async ({
    page,
  }) => {
    await page.goto('/en/admin/users?page=2');
    await expect(page).toHaveURL(loginWithReturn('/en/admin/users?page=2'));
    await submitLogin(page, CUSTOMER);

    await expect(page).toHaveURL(/\/en$/);
    await expect(page.getByText('Access restricted')).toHaveCount(0);
  });

  // As the login URL carries them (already encoded): protocol-relative,
  // absolute, backslash, script, unknown-locale and auth-entry targets.
  [
    '%2F%2Fevil.example%2Fsteal',
    'https%3A%2F%2Fevil.example',
    '%2F%5Cevil.example',
    'javascript%3Aalert(1)',
    '%2Fxx%2Faccount',
    '%2Fen%2Fauth%2Fregister',
  ].forEach((target) => {
    test(`an untrusted return target (${target}) lands on this site's homepage`, async ({
      page,
    }) => {
      await page.goto(`/en/auth/login?redirect=${target}`);
      await submitLogin(page, CUSTOMER);

      // A string is merged with `baseURL`: same origin, homepage, nothing else.
      await expect(page).toHaveURL('/en');
    });
  });

  test("the return target follows the login page's language, not the one it was written in", async ({
    page,
  }) => {
    // The return target keeps the language of the page that asked for the
    // login; a visitor who opens that login page in Armenian (a shared link,
    // or the URL `LanguageSwitcher` builds — it keeps the query) returns in
    // Armenian.
    await page.goto(loginWithReturn('/en/account/favorites', 'hy'));
    await submitLogin(page, CUSTOMER);

    await expect(page).toHaveURL(/\/hy\/account\/favorites$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'hy');
  });

  test('a failed login keeps the return target, and the retry returns there', async ({
    page,
  }) => {
    await page.goto('/ru/account/profile');
    await expect(page).toHaveURL(loginWithReturn('/ru/account/profile', 'ru'));
    await submitLogin(page, { ...CUSTOMER, password: 'Not-The-Password!1' });

    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(page).toHaveURL(loginWithReturn('/ru/account/profile', 'ru'));

    await submitLogin(page, CUSTOMER);
    await expect(page).toHaveURL(/\/ru\/account\/profile$/);
  });

  test('refresh, back and forward keep working after the return', async ({
    page,
  }) => {
    await page.goto('/en');
    await page.goto('/en/partner/listings');
    await submitLogin(page, PARTNER);
    await expect(page).toHaveURL(/\/en\/partner\/listings$/);

    await page.reload();
    await expect(page).toHaveURL(/\/en\/partner\/listings$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(
      page.locator('input[autocomplete="current-password"]'),
    ).toHaveCount(0);

    await page.goBack();
    await expect(page).toHaveURL(/\/en$/);
    await page.goForward();
    await expect(page).toHaveURL(/\/en\/partner\/listings$/);
  });

  test('an admin returns to the admin page they asked for, in Russian', async ({
    page,
  }) => {
    await page.goto('/ru/admin/users?page=2');
    await submitLogin(page, ADMIN);

    await expect(page).toHaveURL(/\/ru\/admin\/users\?page=2$/);
  });

  [
    '/en/account/payments',
    '/en/partner/listings',
    '/en/admin/users',
    '/en/manager/bookings',
    '/en/marketing/posts',
  ].forEach((path) => {
    test(`signed out, ${path} sends to the login page with its return target`, async ({
      page,
    }) => {
      await page.goto(path);
      await expect(page).toHaveURL(loginWithReturn(path));
    });
  });
});
