/**
 * Two-factor authentication and active sessions in the browser (Phase 1.8,
 * D07/D27, TD-061/062/064): what a person meets on the login page and in
 * the account settings. Every test uses its own freshly registered account,
 * except the admin's, which cannot be created from outside.
 */

import { setTimeout as delay } from 'node:timers/promises';
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures.js';
import { NEW_ACCOUNT_PASSWORD, registerByApi } from './accounts.js';
import { LOCALES, MESSAGES } from './localeTexts.js';
import { ADMIN, authenticatorCode, passSecondFactor } from './secondFactor.js';

const API = '/api/v1';
const WRONG_CODE = '000000';
const HTTP_UNAUTHORIZED = 401;
const STEP_MS = 30_000;
const STEP_MARGIN_MS = 10_000;
const WIDTHS = [390, 430, 768, 1024, 1280, 1440, 1920];
const VIEWPORT_HEIGHT = 900;
const EN = MESSAGES.en;
const TEXT = EN.auth.twoFactor;

/**
 * A code works once, and the API also accepts the previous step's. Turning
 * the factor on with the previous code leaves the current one unused.
 */
async function previousCode(secret) {
  const untilNextStep = STEP_MS - (Date.now() % STEP_MS);
  if (untilNextStep < STEP_MARGIN_MS) await delay(untilNextStep);
  return authenticatorCode(secret, Date.now() - STEP_MS);
}

function registerCustomer(request) {
  return registerByApi(request, 'security');
}

/** Turns two-factor authentication on for `account` over the real API. */
async function enableTwoFactor(request, account) {
  const headers = { Authorization: `Bearer ${account.token}` };
  const setup = await request.post(`${API}/auth/two-factor/setup`, {
    headers,
    data: { password: account.password },
  });
  const { challenge_token: challenge, secret } = (await setup.json()).data;
  const confirmed = await request.post(`${API}/auth/two-factor/setup/confirm`, {
    headers,
    data: { challenge_token: challenge, code: await previousCode(secret) },
  });
  expect(confirmed.status()).toBe(200);
  return {
    secret,
    recoveryCodes: (await confirmed.json()).data.recovery_codes,
  };
}

async function submitPassword(page, account, { locale = 'en', path } = {}) {
  const query = path ? `?redirect=${encodeURIComponent(path)}` : '';
  await page.goto(`/${locale}/auth/login${query}`);
  await page.locator('input[type="email"]').fill(account.email);
  await page
    .locator('input[autocomplete="current-password"]')
    .fill(account.password);
  await page
    .getByRole('button', { name: MESSAGES[locale].auth.login.submit })
    .click();
}

async function submitCode(page, code, texts = TEXT) {
  await page.locator('input[autocomplete="one-time-code"]').fill(code);
  await page.getByRole('button', { name: texts.verify, exact: true }).click();
}

/** Nothing of `region` sticks out of it, at any supported width. */
function expectFitsEveryWidth(page, region) {
  return WIDTHS.reduce(
    (previous, width) =>
      previous.then(async () => {
        await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
        const outside = await region.evaluate((element) => {
          const { left, right } = element.getBoundingClientRect();
          return [...element.querySelectorAll('*')]
            .filter((child) => {
              const box = child.getBoundingClientRect();
              return (
                box.width > 0 && (box.right > right + 1 || box.left < left - 1)
              );
            })
            .map((child) => `${child.tagName} ${child.textContent}`);
        });
        expect(outside, `${width}px`).toEqual([]);
      }),
    Promise.resolve(),
  );
}

async function expectAccessible(page, selector) {
  const { violations } = await new AxeBuilder({ page })
    .include(selector)
    .analyze();
  expect(
    violations
      .filter(({ impact }) => ['serious', 'critical'].includes(impact))
      .map(({ id }) => id),
  ).toEqual([]);
}

test.describe('Login with a second factor', () => {
  LOCALES.forEach((locale) => {
    test(`${locale}: password, wrong code, right code, then the page asked for`, async ({
      page,
      request,
    }) => {
      const texts = MESSAGES[locale];
      const account = await registerCustomer(request);
      const { secret } = await enableTwoFactor(request, account);
      await submitPassword(page, account, {
        locale,
        path: `/${locale}/account/bookings`,
      });

      await expect(
        page.getByRole('heading', {
          level: 1,
          name: texts.auth.twoFactor.verifyTitle,
        }),
      ).toBeVisible();
      const field = page.locator('input[autocomplete="one-time-code"]');
      await expect(field).toBeFocused();
      await submitCode(page, WRONG_CODE, texts.auth.twoFactor);
      await expect(
        page.getByText(texts.apiErrors.codes.TWO_FACTOR_CODE_INVALID),
      ).toBeVisible();
      await expect(field).toBeFocused();

      await submitCode(page, authenticatorCode(secret), texts.auth.twoFactor);
      await expect(page).toHaveURL(new RegExp(`/${locale}/account/bookings$`));
    });
  });

  test('between the password and the code there is no session: protected pages still ask for a login', async ({
    page,
    request,
    context,
  }) => {
    const account = await registerCustomer(request);
    await enableTwoFactor(request, account);
    await submitPassword(page, account);
    await expect(
      page.getByRole('heading', { name: TEXT.verifyTitle }),
    ).toBeVisible();

    expect((await context.cookies()).map((c) => c.name)).not.toContain(
      'refresh_token',
    );
    await page.goto('/en/account/bookings');
    await expect(page).toHaveURL(/\/en\/auth\/login\?redirect=/);
  });

  test('a recovery code signs in once and never again', async ({
    page,
    request,
    context,
  }) => {
    const account = await registerCustomer(request);
    const { recoveryCodes } = await enableTwoFactor(request, account);

    async function useRecoveryCode() {
      await submitPassword(page, account);
      await page.getByRole('button', { name: TEXT.useRecoveryCode }).click();
      await page.getByLabel(TEXT.recoveryCode).fill(recoveryCodes[0]);
      await page
        .getByRole('button', { name: TEXT.verify, exact: true })
        .click();
    }

    await useRecoveryCode();
    await expect(page).toHaveURL(/\/en$/);
    await expect(
      page.getByText(
        TEXT.recoveryCodesLeft_other.replace(
          '{{count}}',
          String(recoveryCodes.length - 1),
        ),
      ),
    ).toBeVisible();

    await context.clearCookies();
    await useRecoveryCode();
    await expect(
      page.getByText(EN.apiErrors.codes.TWO_FACTOR_CODE_INVALID),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/auth\/login/);
  });

  test('an admin gets in only with the second factor, and cannot turn it off', async ({
    page,
  }) => {
    await submitPassword(page, ADMIN, { path: '/en/admin' });
    await expect(
      page.getByRole('heading', { name: TEXT.verifyTitle }),
    ).toBeVisible();
    await page.goto('/en/admin');
    await expect(page).toHaveURL(/\/en\/auth\/login\?redirect=/);

    await submitPassword(page, ADMIN, { path: '/en/admin' });
    await passSecondFactor(page);
    await expect(page).toHaveURL(/\/en\/admin$/);

    await page.goto('/en/account/settings');
    await expect(
      page.getByText(TEXT.settings.mandatory, { exact: false }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: TEXT.settings.disable, exact: true }),
    ).toHaveCount(0);
  });
});

test.describe('Two-factor settings', () => {
  test('a customer turns it on with the keyboard, then off again', async ({
    page,
    request,
  }) => {
    const account = await registerCustomer(request);
    await submitPassword(page, account, { path: '/en/account/settings' });
    const panel = page.getByRole('region', { name: TEXT.settings.heading });

    await panel
      .getByRole('button', { name: TEXT.settings.enable })
      .press('Enter');
    await panel.getByLabel(TEXT.settings.password).fill(NEW_ACCOUNT_PASSWORD);
    await page.keyboard.press('Enter');
    await expect(panel.getByRole('img', { name: TEXT.qrLabel })).toBeVisible();
    const secret = (await panel.locator('code').textContent()).replace(
      /\s/g,
      '',
    );
    await panel
      .locator('input[autocomplete="one-time-code"]')
      .fill(await previousCode(secret));
    await page.keyboard.press('Enter');

    const saved = panel.getByRole('checkbox', { name: TEXT.recoverySaved });
    await expect(
      panel.getByRole('button', { name: TEXT.continue }),
    ).toBeDisabled();
    await saved.focus();
    await page.keyboard.press('Space');
    await panel.getByRole('button', { name: TEXT.continue }).press('Enter');
    await expect(
      panel.getByText(TEXT.settings.on, { exact: true }),
    ).toBeVisible();

    await panel
      .getByRole('button', { name: TEXT.settings.disable, exact: true })
      .click();
    await panel.getByLabel(TEXT.settings.password).fill(NEW_ACCOUNT_PASSWORD);
    await panel
      .locator('input[autocomplete="one-time-code"]')
      .fill(authenticatorCode(secret));
    await panel
      .getByRole('button', { name: TEXT.settings.disable, exact: true })
      .click();
    await expect(
      panel.getByText(TEXT.settings.off, { exact: true }),
    ).toBeVisible();
  });
});

test.describe('Every language and width', () => {
  LOCALES.forEach((locale) => {
    test(`${locale}: setup, recovery codes, sessions and the login step fit and are accessible`, async ({
      page,
      request,
      context,
    }) => {
      test.slow();
      const texts = MESSAGES[locale].auth;
      const account = await registerCustomer(request);
      await submitPassword(page, account, {
        locale,
        path: `/${locale}/account/settings`,
      });
      const { heading } = texts.twoFactor.settings;
      const panel = page.getByRole('region', { name: heading });
      const sessions = page.getByRole('region', {
        name: texts.sessions.heading,
      });
      await expect(sessions.getByRole('listitem')).toHaveCount(2);
      await expectFitsEveryWidth(page, sessions);

      await panel
        .getByRole('button', { name: texts.twoFactor.settings.enable })
        .click();
      await panel
        .getByLabel(texts.twoFactor.settings.password)
        .fill(NEW_ACCOUNT_PASSWORD);
      await expectFitsEveryWidth(page, panel);
      await panel
        .getByRole('button', { name: texts.twoFactor.continue })
        .click();
      await expect(panel.getByRole('img')).toBeVisible();
      await expectFitsEveryWidth(page, panel);
      await expectAccessible(page, 'main');

      const secret = (await panel.locator('code').textContent()).replace(
        /\s/g,
        '',
      );
      await panel
        .locator('input[autocomplete="one-time-code"]')
        .fill(await previousCode(secret));
      await panel
        .getByRole('button', { name: texts.twoFactor.confirmSetup })
        .click();
      await expect(panel.getByRole('checkbox')).toBeVisible();
      await expectFitsEveryWidth(page, panel);
      await expectAccessible(page, 'main');
      await panel.getByRole('checkbox').press('Space');
      await panel
        .getByRole('button', { name: texts.twoFactor.continue })
        .click();
      await expect(
        panel.getByRole('button', { name: texts.twoFactor.settings.replace }),
      ).toBeVisible();
      await expectFitsEveryWidth(page, panel);

      await context.clearCookies();
      await submitPassword(page, account, { locale });
      const card = page.getByRole('main');
      await expect(
        card.getByRole('heading', { name: texts.twoFactor.verifyTitle }),
      ).toBeVisible();
      await expectFitsEveryWidth(page, card);
      await card
        .getByRole('button', { name: texts.twoFactor.useRecoveryCode })
        .click();
      await expectFitsEveryWidth(page, card);
      await expectAccessible(page, 'main');
    });
  });
});

test.describe('Active sessions', () => {
  test('ending another device’s session signs that device out, with the reason', async ({
    page,
    request,
    browser,
  }) => {
    const account = await registerCustomer(request);
    const otherContext = await browser.newContext();
    const otherPage = await otherContext.newPage();
    await submitPassword(otherPage, account, { path: '/en/account/bookings' });
    await expect(otherPage).toHaveURL(/\/en\/account\/bookings$/);

    await submitPassword(page, account, { path: '/en/account/settings' });
    const panel = page.getByRole('region', { name: EN.auth.sessions.heading });
    await expect(
      panel.getByText(EN.auth.sessions.current, { exact: true }),
    ).toBeVisible();
    // The registration's own session and the other browser's.
    const endButtons = panel.getByRole('listitem').getByRole('button');
    await expect(endButtons).toHaveCount(2);
    await endButtons.first().click();
    await expect(endButtons).toHaveCount(1);
    await endButtons.first().click();
    await expect(endButtons).toHaveCount(0);

    await otherPage.goto('/en/account/bookings');
    await expect(otherPage).toHaveURL(/\/en\/auth\/login\?redirect=/);
    await expect(
      otherPage.getByText(EN.auth.sessionNotice.ended),
    ).toBeVisible();
    await otherContext.close();
  });

  test('an access token copied before logging out stops working', async ({
    page,
    request,
  }) => {
    const account = await registerCustomer(request);
    const signedIn = page.waitForResponse((r) =>
      r.url().endsWith(`${API}/auth/login`),
    );
    await submitPassword(page, account);
    const { access_token: copied } = (await (await signedIn).json()).data;
    const headers = { Authorization: `Bearer ${copied}` };
    await expect(page).toHaveURL(/\/en$/);
    expect((await request.get(`${API}/auth/me`, { headers })).status()).toBe(
      200,
    );

    await page.getByRole('button', { name: EN.a11y.userMenu }).click();
    const loggedOut = page.waitForResponse((r) =>
      r.url().endsWith('/auth/logout'),
    );
    await page.getByRole('menuitem', { name: EN.nav.logout }).click();
    expect((await loggedOut).ok()).toBe(true);

    expect((await request.get(`${API}/auth/me`, { headers })).status()).toBe(
      HTTP_UNAUTHORIZED,
    );
  });

  test('leaving the page before the sign-out is answered does not sign back in', async ({
    page,
    request,
  }) => {
    const account = await registerCustomer(request);
    await submitPassword(page, account);
    await expect(page).toHaveURL(/\/en$/);
    // The first sign-out never gets an answer; the page is left meanwhile.
    await page.route(`**${API}/auth/logout`, () => {}, { times: 1 });
    const firstSignOut = page.waitForRequest(`**${API}/auth/logout`);
    await page.getByRole('button', { name: EN.a11y.userMenu }).click();
    await page.getByRole('menuitem', { name: EN.nav.logout }).click();
    await firstSignOut;

    await page.goto('/en/account/bookings');
    await expect(page).toHaveURL(/\/en\/auth\/login\?redirect=/);
    await expect(page.getByText(EN.auth.logout.confirmedLater)).toBeVisible();
  });

  test('a sign-out made offline is finished once the connection returns', async ({
    page,
    request,
    context,
  }) => {
    const account = await registerCustomer(request);
    const signedIn = page.waitForResponse((r) =>
      r.url().endsWith(`${API}/auth/login`),
    );
    await submitPassword(page, account);
    const { access_token: copied } = (await (await signedIn).json()).data;
    const headers = { Authorization: `Bearer ${copied}` };
    await expect(page).toHaveURL(/\/en$/);

    await page.getByRole('button', { name: EN.a11y.userMenu }).click();
    await context.setOffline(true);
    await page.getByRole('menuitem', { name: EN.nav.logout }).click();
    await expect(page.getByText(EN.auth.logout.notConfirmed)).toBeVisible();
    // Still valid on the server: exactly what the message says.
    expect((await request.get(`${API}/auth/me`, { headers })).status()).toBe(
      200,
    );

    await context.setOffline(false);
    await expect
      .poll(async () =>
        (await request.get(`${API}/auth/me`, { headers })).status(),
      )
      .toBe(HTTP_UNAUTHORIZED);
    await page.reload();
    await expect(
      page.getByRole('button', { name: EN.a11y.userMenu }),
    ).toHaveCount(0);
  });
});
