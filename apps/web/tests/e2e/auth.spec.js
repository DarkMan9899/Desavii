/**
 * Phase 11 pre-flight verification: end-to-end auth flow against the real
 * backend (register -> login -> logout, plus refresh-token persistence
 * across a reload). Run with the backend pointed at the demo-seeded test
 * database (`npm run db:seed:demo`) so `login()` below can use the real
 * seeded dev customer account.
 *
 * No forgot-password test exists here: the flow itself doesn't exist yet
 * (no frontend route, no backend endpoint) — a known, documented gap, not
 * something to fake a test around.
 */

import { test, expect } from './fixtures.js';
import { registerNewUser } from './accounts.js';

test.describe('Registration', () => {
  test('a new visitor can register and lands on the customer dashboard', async ({
    page,
  }) => {
    await registerNewUser(page, 'e2e-register');

    await expect(page).toHaveURL(/\/en\/account$/);
  });
});

test.describe('Login / logout', () => {
  test('the seeded dev customer can log in and out', async ({ page }) => {
    await page.goto('/en/auth/login');
    await page.getByLabel('Email').fill('customer@travelhub.dev');
    await page.getByLabel(/^Password/).fill('DevCustomer!2024');
    await page.getByRole('button', { name: 'Log in' }).click();

    // D07: a direct login lands on the public homepage, for every role.
    await expect(page).toHaveURL(/\/en$/);

    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();

    await expect(page).toHaveURL(/\/en$/);
  });

  test('wrong password shows an error and does not navigate away from the login page', async ({
    page,
  }) => {
    // Uses a throwaway registered user rather than the shared seeded dev
    // customer — 5 consecutive wrong-password attempts against one
    // account trigger a real lockout (see loginLockout.test.js on the
    // backend), and re-running this spec repeatedly against the shared
    // dev account would eventually start hitting that lockout instead of
    // the plain-invalid-credentials path this test means to check.
    const email = await registerNewUser(page, 'e2e-wrong-password');

    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/en$/);

    await page.goto('/en/auth/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(/^Password/).fill('WrongPassword!1');
    await page.getByRole('button', { name: 'Log in' }).click();

    await expect(page).toHaveURL(/\/en\/auth\/login$/);
    await expect(page.getByText('Invalid email or password.')).toBeVisible();
    // Keyboard users go on from the password, not from the top of the page.
    await expect(page.getByLabel(/^Password/)).toBeFocused();
  });

  test('a session survives a page reload (refresh-token flow)', async ({
    page,
  }) => {
    // A protected page sends the visitor to log in and back (D07), and a
    // reload there keeps both the session and the page.
    await page.goto('/en/account');
    await expect(page).toHaveURL(
      /\/en\/auth\/login\?redirect=%2Fen%2Faccount$/,
    );
    await page.getByLabel('Email').fill('customer@travelhub.dev');
    await page.getByLabel(/^Password/).fill('DevCustomer!2024');
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page).toHaveURL(/\/en\/account$/);

    await page.reload();

    await expect(page).toHaveURL(/\/en\/account$/);
  });
});
