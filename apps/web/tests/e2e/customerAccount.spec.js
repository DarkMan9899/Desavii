/**
 * The Customer Account as a whole, with accounts of its own: what a new
 * customer finds, the way of a booking from request to cancellation, saved
 * places in every language, what another person can not open, and every
 * page at every width in both themes.
 */

import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures.js';
import { registerByApi } from './accounts.js';
import { findBookableHotel, requestHotelNight } from './bookingFixtures.js';
import { LOCALES, MESSAGES } from './localeTexts.js';
import { loginPageReturningTo } from './loginReturn.js';
import { ADMIN, apiAccessToken } from './secondFactor.js';

const API = 'http://localhost:4000/api/v1';
const EN = MESSAGES.en;
const WIDTHS = [320, 390, 430, 768, 1024, 1280, 1440, 1920];
const HEIGHT = 900;
const PAGES = [
  '',
  '/bookings',
  '/favorites',
  '/trip-planner',
  '/reviews',
  '/messages',
  '/notifications',
  '/profile',
  '/security',
  '/settings',
  '/support',
];
const SERIOUS = ['serious', 'critical'];
const DEMO_CUSTOMER = {
  email: 'anna.harutyunyan@example.com',
  password: 'DemoPass!2024',
};
// Hotels of a company whose requests no other spec listens to, one for each
// test that books.
const HOTELS = {
  journey: {
    slug: 'sprintj-vanadzor-central-hotel',
    roomLabel: 'Standard Room',
  },
  privacy: {
    slug: 'sprintj-gyumri-heritage-hotel',
    roomLabel: 'Heritage Room',
  },
};

const as = ({ token }) => ({ headers: { Authorization: `Bearer ${token}` } });

async function signIn(page, account, locale = 'en') {
  // Signing in answers in the language of the sign-in page.
  await page.goto(
    loginPageReturningTo(`/${locale}/account`).replace('/en/', `/${locale}/`),
  );
  await page.locator('input[autocomplete="email"]').fill(account.email);
  await page
    .locator('input[autocomplete="current-password"]')
    .fill(account.password);
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/account$`));
}

const requestStay = (request, account, daysAhead, hotel) =>
  requestHotelNight(request, {
    hotel,
    accessToken: account.token,
    guest: { fullName: 'E2E Traveller', email: account.email },
    daysAhead,
  });

/** One after the other: they share the page. */
const eachInTurn = (items, visit) =>
  items.reduce(
    (previous, item) => previous.then(() => visit(item)),
    Promise.resolve(),
  );

const settled = (page) =>
  expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);

test.describe('A new customer', () => {
  test('finds every page of the menu, each saying what will be there', async ({
    page,
    request,
  }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await signIn(page, await registerByApi(request, 'new-customer'));
    await expect(
      page.getByRole('heading', { name: EN.dashboard.start.title }),
    ).toBeVisible();

    const menu = page.getByRole('navigation', { name: EN.nav.account });
    await expect(menu.getByRole('link')).toHaveCount(PAGES.length);
    await eachInTurn(PAGES, async (path) => {
      const link = menu.locator(`a[href="/en/account${path}"]`);
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/en/account${path}$`));
      await expect(link).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.getByRole('alert')).toHaveCount(0);
    });
    expect(errors).toEqual([]);
  });

  test('keeps a phone number, then takes it away', async ({
    page,
    request,
  }) => {
    await signIn(page, await registerByApi(request, 'phone-customer'));
    await page.goto('/en/account/profile');
    const phone = page.getByRole('textbox', {
      name: EN.profile.form.phone,
    });
    const save = page.getByRole('button', { name: EN.profile.form.save });
    await eachInTurn(['+37411222333', ''], async (number) => {
      await phone.fill(number);
      await save.click();
      await expect(save).toBeDisabled();
      await page.reload();
      await expect(phone).toHaveValue(number);
    });
  });
});

test.describe('A booking', () => {
  test('is a request, then a reservation, then cancelled — and never two of them at once', async ({
    page,
    request,
  }) => {
    test.slow();
    const customer = await registerByApi(request, 'booking-customer');
    const booking = await requestStay(request, customer, 40, HOTELS.journey);
    const ticket = page.locator(`a[href="/en/account/bookings/${booking.id}"]`);
    const { list, detail } = EN.bookings;
    const listed = (group) =>
      page
        .goto(`/en/account/bookings?group=${group}`)
        .then(() => settled(page));

    await signIn(page, customer);
    await expect(
      page.getByRole('region', { name: EN.dashboard.requests.heading }),
    ).toContainText(EN.dashboard.requests.description);
    await listed('requests');
    await expect(ticket).toHaveCount(1);
    await listed('upcoming');
    await expect(page.getByText(list.emptyGroup.upcoming)).toBeVisible();

    await page.goto(`/en/account/bookings/${booking.id}`);
    await expect(
      page.getByText(detail.explanation.PENDING_VENDOR),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: detail.cancelAction }),
    ).toHaveCount(0);

    const confirmed = await request.post(
      `${API}/bookings/${booking.id}/confirm`,
      as({ token: await apiAccessToken(ADMIN) }),
    );
    expect(confirmed.ok()).toBe(true);
    await page.goto('/en/account');
    await expect(
      page.getByRole('link', { name: EN.dashboard.nextTrip.viewDetails }),
    ).toHaveAttribute('href', `/en/account/bookings/${booking.id}`);
    await listed('requests');
    await expect(ticket).toHaveCount(0);
    await listed('upcoming');
    await ticket.click();

    await page.getByRole('button', { name: detail.cancelAction }).click();
    const dialog = page.getByRole('dialog', {
      name: detail.cancelConfirmTitle,
    });
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText(detail.explanation.CONFIRMED)).toBeVisible();
    await page.getByRole('button', { name: detail.cancelAction }).click();
    await dialog
      .getByRole('button', { name: detail.cancelConfirmAction })
      .click();
    await expect(
      page.getByText(detail.explanation.CANCELLED_BY_CUSTOMER),
    ).toBeVisible();
    await expect(
      page.getByRole('region', { name: detail.history }).getByRole('listitem'),
    ).toHaveCount(3);
    await listed('closed');
    await expect(ticket).toHaveCount(1);
  });

  test("someone else's booking and its history are not found", async ({
    page,
    request,
  }) => {
    const owner = await registerByApi(request, 'booking-owner');
    const stranger = await registerByApi(request, 'booking-stranger');
    const { id } = await requestStay(request, owner, 44, HOTELS.privacy);
    await eachInTurn(['', '/history'], async (path) => {
      const url = `${API}/bookings/${id}${path}`;
      expect((await request.get(url, as(owner))).status()).toBe(200);
      expect((await request.get(url, as(stranger))).status()).toBe(404);
      expect((await request.get(url)).status()).toBe(401);
    });

    await signIn(page, stranger);
    await page.goto(`/en/account/bookings/${id}`);
    await expect(
      page.getByRole('heading', { name: EN.workspace.common.notFound.title }),
    ).toBeVisible();
    await expect(page.locator('main')).not.toContainText('E2E Traveller');
  });
});

// TD-152: one card for each language a listing is written in.
test('a saved place is there once in every language, until it is removed', async ({
  page,
  request,
}) => {
  const customer = await registerByApi(request, 'favorites-customer');
  const { id, slug } = await findBookableHotel(request);
  const saved = await request.post(`${API}/favorites`, {
    ...as(customer),
    data: { listingId: id },
  });
  expect(saved.ok()).toBe(true);

  await signIn(page, customer);
  await eachInTurn(LOCALES, async (locale) => {
    await page.goto(`/${locale}/account/favorites`);
    const cards = page.locator('main article');
    await expect(cards).toHaveCount(1);
    await expect(
      cards.locator(`a[href="/${locale}/listings/${slug}"]`).first(),
    ).toBeVisible();
    await expect(
      page.getByText(
        MESSAGES[locale].favorites.page.saved_one.replace('{{count}}', '1'),
      ),
    ).toBeVisible();
  });

  await page.goto('/en/account/favorites');
  await page
    .locator('main article')
    .getByRole('button', { name: EN.favorites.button.remove })
    .click();
  await expect(
    page.getByRole('heading', { name: EN.favorites.page.emptyTitle }),
  ).toBeVisible();
});

/** Every page of the seeded customer, with one booking and one conversation. */
async function pagesOfDemoCustomer(request) {
  const token = await apiAccessToken(DEMO_CUSTOMER);
  const firstOf = async (path) => {
    const response = await request.get(`${API}${path}`, as({ token }));
    return (await response.json()).data[0].id;
  };
  return [
    ...PAGES,
    `/bookings/${await firstOf('/bookings')}`,
    `/messages/${await firstOf('/messaging/conversations')}`,
  ];
}

/**
 * Checks an account page in a tab of its own. The development server sends
 * about a thousand files for a page load; one tab that loads every page can
 * ask for more than the browser allows.
 */
async function inOwnTab(context, url, check) {
  const page = await context.newPage();
  await page.goto(url);
  await expect(page.locator('main h1'), url).toBeVisible();
  await settled(page);
  await check(page);
  await page.close();
}

LOCALES.forEach((locale) => {
  test(`${locale}: every page fits every width`, async ({
    page,
    context,
    request,
  }) => {
    test.slow();
    const paths = await pagesOfDemoCustomer(request);
    await signIn(page, DEMO_CUSTOMER, locale);
    await eachInTurn(paths, (path) =>
      inOwnTab(context, `/${locale}/account${path}`, (tab) =>
        eachInTurn(WIDTHS, async (width) => {
          await tab.setViewportSize({ width, height: HEIGHT });
          const scrollWidth = await tab.evaluate(
            () => document.documentElement.scrollWidth,
          );
          expect(scrollWidth, `${path} at ${width}`).toBeLessThanOrEqual(width);
        }),
      ),
    );
  });
});

['light', 'dark'].forEach((theme) => {
  test(`${theme}: every page is accessible, on a phone too`, async ({
    page,
    context,
    request,
  }) => {
    test.slow();
    const paths = await pagesOfDemoCustomer(request);
    await context.addInitScript(
      (value) =>
        window.localStorage.setItem(
          'desavii.customer.theme',
          JSON.stringify(value),
        ),
      theme,
    );
    await signIn(page, DEMO_CUSTOMER);
    await eachInTurn(paths, (path) =>
      inOwnTab(context, `/en/account${path}`, async (tab) => {
        await expect(tab.locator('html')).toHaveAttribute(
          'data-workspace-theme',
          theme,
        );
        await eachInTurn([1440, 390], async (width) => {
          await tab.setViewportSize({ width, height: HEIGHT });
          const { violations } = await new AxeBuilder({ page: tab }).analyze();
          expect(
            violations
              .filter(({ impact }) => SERIOUS.includes(impact))
              .map(({ id: rule, nodes }) => `${rule}: ${nodes[0].html}`),
            `${path} at ${width}`,
          ).toEqual([]);
        });
      }),
    );
  });
});
