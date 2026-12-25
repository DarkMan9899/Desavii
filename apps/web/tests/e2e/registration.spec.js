/**
 * Phase 1.2 and the Phase 1.8 closure — registration, end to end against
 * the real backend: the email step and its confirmation, field validation, translated API errors in HY/RU/EN
 * (never the API's English text), focus after a failure, preserved values,
 * network and server failures, one answer for new and existing addresses, one request per submit, the post-
 * registration destination (D07 rules, single navigation), a later login
 * landing on the homepage, keyboard use, the `main` landmark, and every
 * supported width without horizontal scrolling.
 */

import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures.js';
import {
  NEW_ACCOUNT_PASSWORD as PASSWORD,
  confirmRegistration,
  readLastEmail,
  registerByApi,
  uniqueEmail,
  verificationPath,
} from './accounts.js';
import { LOCALES, MESSAGES } from './localeTexts.js';

// 320 px is WCAG 2.2's reflow width (1.4.10); 360 px is a common phone.
const WIDTHS = [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920];
const VIEWPORT_HEIGHT = 900;
const REGISTER_URL = '**/api/v1/auth/register';

function formFor(page, locale) {
  const { register } = MESSAGES[locale].auth;
  const field = (label) =>
    page
      .locator('form')
      .getByLabel(new RegExp(`^${label.replace(/[.()]/g, '\\$&')}`));
  return {
    firstName: field(register.firstName),
    lastName: field(register.lastName),
    email: field(register.email),
    phone: field(register.phone),
    password: field(register.password),
    submit: page.getByRole('button', { name: register.submit }),
  };
}

async function fill(form, values) {
  const entries = Object.entries({
    firstName: 'Ani',
    lastName: 'Test',
    email: uniqueEmail('e2e-p12'),
    password: PASSWORD,
    ...values,
  });
  // eslint-disable-next-line no-restricted-syntax -- fields are filled in form order
  for (const [name, value] of entries) {
    // eslint-disable-next-line no-await-in-loop -- sequential by design
    await form[name].fill(value);
  }
}

/** What a submitted form leads to: no session yet, an email to open. */
async function expectEmailStep(page, locale) {
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: MESSAGES[locale].auth.checkEmail.title,
    }),
  ).toBeVisible();
}

async function confirmFromEmail(page, email, locale) {
  await expectEmailStep(page, locale);
  await confirmRegistration(page, { email });
}

test.describe('Registration — success', () => {
  test('Armenian and Cyrillic names register, the account opens once, and the new account is confirmed', async ({
    page,
  }) => {
    const posts = [];
    page.on('request', (request) => {
      if (
        request.method() === 'POST' &&
        request.url().endsWith('/auth/register')
      ) {
        posts.push(request.postDataJSON());
      }
    });
    await page.goto('/hy/auth/register');
    const form = formFor(page, 'hy');
    const email = uniqueEmail('e2e-p12-hy');

    await fill(form, {
      firstName: 'Անի',
      lastName: 'Щербакова-Սարգսյան',
      email: ` ${email} `,
      phone: '+374 10 123456',
    });
    await form.submit.dblclick();
    await confirmFromEmail(page, email, 'hy');

    await expect(page).toHaveURL(/\/hy\/account$/);
    await expect(
      page.getByText(MESSAGES.hy.auth.register.success),
    ).toBeVisible();
    expect(posts).toHaveLength(1);
    expect(posts[0]).toEqual({
      firstName: 'Անի',
      lastName: 'Щербакова-Սարգսյան',
      email,
      phone: '+374 10 123456',
      password: PASSWORD,
      locale: 'hy',
    });
  });

  test('after registering, logging out and in again lands on the homepage (D07), with the CUSTOMER role only', async ({
    page,
  }) => {
    await page.goto('/en/auth/register');
    const form = formFor(page, 'en');
    const email = uniqueEmail('e2e-p12-relogin');
    await fill(form, { email });
    await form.submit.click();
    await confirmFromEmail(page, email, 'en');
    await expect(page).toHaveURL(/\/en\/account$/);

    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/en$/);

    await page.goto('/en/auth/login');
    await page.getByLabel('Email').fill(email.toUpperCase());
    await page.getByLabel(/^Password/).fill(PASSWORD);
    const login = page.waitForResponse((r) => r.url().endsWith('/auth/login'));
    await page.getByRole('button', { name: 'Log in' }).click();
    expect((await (await login).json()).data.user.email).toBe(email);
    await expect(page).toHaveURL(/\/en$/);

    // The new account opens no privileged area: the admin route shows the
    // access-restricted page (`RequireRole` -> `ForbiddenPage`) in place.
    await page.goto('/en/admin');
    await expect(
      page.getByRole('heading', { name: MESSAGES.en.errors.forbidden.title }),
    ).toBeVisible();
  });
});

[
  ['the admin area', '/en/admin/users'],
  ['a partner workspace', '/en/partner/dashboard'],
  ['the manager area', '/en/manager'],
].forEach(([area, target]) => {
  test(`Registration — a return target into ${area} is not followed for a new customer; the account opens`, async ({
    page,
  }) => {
    await page.goto(`/hy/auth/register?redirect=${encodeURIComponent(target)}`);
    const form = formFor(page, 'hy');
    const email = uniqueEmail('e2e-p12-target');
    await fill(form, { email });
    await form.submit.click();
    await confirmFromEmail(page, email, 'hy');
    await expect(page).toHaveURL(/\/hy\/account$/);
  });
});

test('Registration — a page that sent a visitor to sign up is resumed, in the language in use', async ({
  page,
}) => {
  await page.goto(
    `/ru/auth/register?redirect=${encodeURIComponent('/en/listings')}`,
  );
  const form = formFor(page, 'ru');
  const email = uniqueEmail('e2e-p12-resume');
  await fill(form, { email });
  await form.submit.click();
  await confirmFromEmail(page, email, 'ru');
  await expect(page).toHaveURL(/\/ru\/listings$/);
});

test.describe('Registration — the emailed link', () => {
  test('before it is confirmed there is no account: logging in is refused, with a hint about the email', async ({
    page,
  }) => {
    const email = uniqueEmail('e2e-p18-pending');
    await page.goto('/en/auth/register');
    const form = formFor(page, 'en');
    await fill(form, { email });
    await form.submit.click();
    await expectEmailStep(page, 'en');

    await page.goto('/en/auth/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(/^Password/).fill(PASSWORD);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(
      page.getByText(MESSAGES.en.auth.login.unconfirmedHint),
    ).toBeVisible();
    await page.goto('/en/account');
    await expect(page).toHaveURL(/\/en\/auth\/login\?redirect=/);
  });

  test('opening it is not enough: the chosen password is needed, and a used link offers the way on', async ({
    page,
    context,
  }) => {
    const email = uniqueEmail('e2e-p18-link');
    await page.goto('/en/auth/register');
    const form = formFor(page, 'en');
    await fill(form, { email });
    await form.submit.click();
    await expectEmailStep(page, 'en');
    const link = await verificationPath(email);

    await confirmRegistration(page, { email, password: 'Not-The-Same!2026' });
    await expect(
      page.getByText(
        MESSAGES.en.apiErrors.codes.REGISTRATION_PASSWORD_INCORRECT,
      ),
    ).toBeVisible();
    await confirmRegistration(page, { email });
    await expect(page).toHaveURL(/\/en\/account$/);

    await context.clearCookies();
    await page.goto(link);
    await page.locator('input[autocomplete="current-password"]').fill(PASSWORD);
    await page.locator('form button[type="submit"]').click();
    await expect(
      page.getByText(MESSAGES.en.apiErrors.codes.VERIFICATION_LINK_INVALID),
    ).toBeVisible();
    await expect(
      page.getByRole('link', {
        name: MESSAGES.en.auth.verifyEmail.registerAgain,
      }),
    ).toBeVisible();
  });
});

test.describe('Registration — validation and rejected attempts', () => {
  test('an empty submit names every required field, focuses the first and sends nothing', async ({
    page,
  }) => {
    let posts = 0;
    page.on('request', (request) => {
      if (
        request.method() === 'POST' &&
        request.url().endsWith('/auth/register')
      ) {
        posts += 1;
      }
    });
    await page.goto('/ru/auth/register');
    const form = formFor(page, 'ru');
    const { validation } = MESSAGES.ru.auth;

    await form.submit.click();

    await expect(page.getByText(validation.firstNameRequired)).toBeVisible();
    await expect(page.getByText(validation.lastNameRequired)).toBeVisible();
    await expect(page.getByText(validation.emailRequired)).toBeVisible();
    await expect(page.getByText(validation.passwordRequired)).toBeVisible();
    await expect(form.firstName).toBeFocused();
    await expect(form.firstName).toHaveAttribute('aria-invalid', 'true');
    expect(posts).toBe(0);
  });

  test('an invalid email and a weak password are explained on their fields', async ({
    page,
  }) => {
    await page.goto('/en/auth/register');
    const form = formFor(page, 'en');
    await fill(form, { email: 'ani@example', password: 'weakpass' });
    await form.submit.click();

    await expect(form.email).toHaveAttribute('aria-invalid', 'true');
    await expect(
      page.getByText(MESSAGES.en.auth.validation.emailInvalid),
    ).toBeVisible();
    await expect(form.password).toHaveAttribute('aria-invalid', 'true');
    await expect(form.email).toBeFocused();
  });

  LOCALES.forEach((locale) => {
    test(`${locale.toUpperCase()}: an address that already has an account gets the same answer as a new one; only its owner is told, by email`, async ({
      page,
      request,
    }) => {
      const existing = await registerByApi(request, `e2e-p18-known-${locale}`);
      async function answerFor(email) {
        const answered = page.waitForResponse(
          (response) =>
            response.request().method() === 'POST' &&
            response.url().endsWith('/auth/register'),
        );
        await page.goto(`/${locale}/auth/register`);
        const form = formFor(page, locale);
        await fill(form, { email });
        await form.submit.click();
        const response = await answered;
        await expect(
          page.getByRole('heading', {
            level: 1,
            name: MESSAGES[locale].auth.checkEmail.title,
          }),
        ).toBeFocused();
        const text = await page.getByRole('main').innerText();
        return {
          status: response.status(),
          fields: Object.keys((await response.json()).data),
          text: text.replace(email, '').replace(/\d+/g, ''),
        };
      }

      const forKnown = await answerFor(existing.email);
      const forNew = await answerFor(uniqueEmail('e2e-p18-new'));

      expect(forKnown).toEqual(forNew);
      const { body } = await readLastEmail(existing.email);
      expect(body).toContain(`/${locale}/auth/login`);
      expect(body).not.toContain('/verify-email/');
    });
  });

  test('a network failure is explained, nothing is lost, and a retry succeeds', async ({
    page,
  }) => {
    await page.route(REGISTER_URL, (route) => route.abort('failed'));
    await page.goto('/hy/auth/register');
    const form = formFor(page, 'hy');
    const email = uniqueEmail('e2e-p12-network');
    await fill(form, { email });
    await form.submit.click();

    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: MESSAGES.hy.apiErrors.summary.network }),
    ).toBeVisible();
    await expect(form.firstName).toHaveValue('Ani');
    await expect(form.submit).toBeEnabled();

    await page.unroute(REGISTER_URL);
    await form.submit.click();
    await confirmFromEmail(page, email, 'hy');
    await expect(page).toHaveURL(/\/hy\/account$/);
  });

  test('a server failure is explained without exposing the server message', async ({
    page,
  }) => {
    await page.route(REGISTER_URL, (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          data: null,
          meta: null,
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Synthetic internal failure detail',
            details: [],
          },
        }),
      }),
    );
    await page.goto('/ru/auth/register');
    const form = formFor(page, 'ru');
    await fill(form, {});
    await form.submit.click();

    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: MESSAGES.ru.apiErrors.summary.server }),
    ).toBeVisible();
    await expect(
      page.getByText('Synthetic internal failure detail'),
    ).toHaveCount(0);
    await expect(page).toHaveURL(/\/ru\/auth\/register$/);
  });
});

test.describe('Registration — keyboard, landmarks and widths', () => {
  test('the whole form works from the keyboard, in order, and submits with Enter', async ({
    page,
  }) => {
    await page.goto('/en/auth/register');
    const form = formFor(page, 'en');
    await form.firstName.focus();
    await page.keyboard.type('Key');
    await page.keyboard.press('Tab');
    await expect(form.lastName).toBeFocused();
    await page.keyboard.type('Board');
    await page.keyboard.press('Tab');
    await expect(form.email).toBeFocused();
    const email = uniqueEmail('e2e-p12-keys');
    await page.keyboard.type(email);
    await page.keyboard.press('Tab');
    await expect(form.phone).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(form.password).toBeFocused();
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press('Tab');
    await expect(
      page.getByRole('button', { name: 'Show password' }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(form.password).toHaveAttribute('type', 'text');
    await form.password.press('Enter');
    await confirmFromEmail(page, email, 'en');

    await expect(page).toHaveURL(/\/en\/account$/);
  });

  LOCALES.forEach((locale) => {
    test(`${locale.toUpperCase()}: both registration pages have one main landmark and no serious accessibility violation`, async ({
      page,
    }) => {
      // eslint-disable-next-line no-restricted-syntax -- two pages, one after the other
      for (const path of ['auth/register', 'partner/register']) {
        // eslint-disable-next-line no-await-in-loop -- sequential by design
        await page.goto(`/${locale}/${path}`);
        // eslint-disable-next-line no-await-in-loop -- sequential by design
        await expect(page.getByRole('main')).toHaveCount(1);
        // eslint-disable-next-line no-await-in-loop -- sequential by design
        const results = await new AxeBuilder({ page }).analyze();
        const blocking = results.violations.filter(
          (violation) =>
            ['serious', 'critical'].includes(violation.impact) ||
            violation.id === 'landmark-one-main',
        );
        expect(blocking.map((violation) => violation.id)).toEqual([]);
      }
    });
  });

  LOCALES.forEach((locale) => {
    test(`${locale.toUpperCase()}: every supported width shows the whole form without horizontal scrolling or clipped labels`, async ({
      page,
    }) => {
      await page.goto(`/${locale}/auth/register`);
      const form = formFor(page, locale);
      // eslint-disable-next-line no-restricted-syntax -- one width after another
      for (const width of WIDTHS) {
        // eslint-disable-next-line no-await-in-loop -- sequential by design
        await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
        // eslint-disable-next-line no-await-in-loop -- sequential by design
        const layout = await page.evaluate(() => {
          const root = document.scrollingElement;
          const labels = [...document.querySelectorAll('form label')];
          return {
            overflow: root.scrollWidth - root.clientWidth,
            clippedLabels: labels
              .filter((label) => label.scrollWidth > label.clientWidth + 1)
              .map((label) => label.textContent),
            outside: [...document.querySelectorAll('form input, form button')]
              .map((element) => element.getBoundingClientRect())
              .filter((box) => box.left < 0 || box.right > window.innerWidth)
              .length,
          };
        });
        expect(layout, `${locale} at ${width}px`).toEqual({
          overflow: 0,
          clippedLabels: [],
          outside: 0,
        });
        // eslint-disable-next-line no-await-in-loop -- sequential by design
        await expect(form.submit).toBeVisible();
      }
    });
  });

  LOCALES.forEach((locale) => {
    test(`${locale.toUpperCase()}: the email step and the confirmation page fit every width and are accessible`, async ({
      page,
    }) => {
      async function expectFitsAndAccessible() {
        // eslint-disable-next-line no-restricted-syntax -- one width after another
        for (const width of WIDTHS) {
          // eslint-disable-next-line no-await-in-loop -- sequential by design
          await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
          // eslint-disable-next-line no-await-in-loop -- sequential by design
          const overflow = await page.evaluate(() => {
            const root = document.scrollingElement;
            return root.scrollWidth - root.clientWidth;
          });
          expect(overflow, `${locale} at ${width}px`).toBe(0);
        }
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(
          violations
            .filter(({ impact }) => ['serious', 'critical'].includes(impact))
            .map(({ id }) => id),
        ).toEqual([]);
      }
      const { auth } = MESSAGES[locale];
      // Longer than a phone's line and without a place to break.
      const email = uniqueEmail(
        'a.rather.long.mailbox.name.that.does.not.wrap',
      );
      await page.goto(`/${locale}/auth/register`);
      const form = formFor(page, locale);
      await fill(form, { email });
      await form.submit.click();
      await expect(
        page.getByRole('heading', { name: auth.checkEmail.title }),
      ).toBeVisible();
      await expectFitsAndAccessible();

      await page.goto(await verificationPath(email));
      await expect(
        page.getByRole('heading', { name: auth.verifyEmail.title }),
      ).toBeVisible();
      await expectFitsAndAccessible();
    });
  });
});
