/**
 * The Employee Workspace (Phase 2.5), end to end: a disposable sign-up that
 * joins two companies through invitations, the demo hotels as an Employee
 * and a company of its own.
 * - every entry of the menu opens its page, nothing of an owner is offered
 *   or routed, and addresses in the Partner Workspace still arrive;
 * - a request is confirmed and another one rejected from the workspace, and
 *   both appear where the day is planned;
 * - the server refuses what an Employee may not do, whatever the pages show;
 * - choosing a company shows its records only, also after a reload;
 * - on a phone the menu is a drawer and no page scrolls sideways.
 */

import { test, expect } from './fixtures.js';
import { registerByApi } from './accounts.js';
import { requestHotelNight } from './bookingFixtures.js';
import { loginPageReturningTo } from './loginReturn.js';
import { createApprovedCompany, joinAsEmployee } from './partnerFixtures.js';
import { apiAccessToken } from './secondFactor.js';
import { expectNoHorizontalOverflow } from './selectAssertions.js';

const API_BASE = 'http://localhost:4000/api/v1';
// The owner of the hotel `bookingFixtures.js` books.
const HOTEL_OWNER = {
  email: 'vendor@travelhub.dev',
  password: 'DevVendor!2024',
};
const PHONE = { width: 390, height: 844 };
const MENU = [
  ['Dashboard', ''],
  ['Daily schedule', '/schedule'],
  ['Bookings', '/bookings'],
  ['Calendar and availability', '/calendar'],
  ['Messages', '/messages'],
  ['Notifications', '/notifications'],
  ['Listings', '/listings'],
  ['Company and colleagues', '/company'],
  ['Account and security', '/account'],
];
const NOT_ROUTED = ['analytics', 'staff', 'profile', 'connections', 'reviews'];

const headers = (token) => ({ headers: { Authorization: `Bearer ${token}` } });

const menuOf = (scope) =>
  scope.getByRole('navigation', { name: 'Employee', exact: true });

const companyField = (page) =>
  page.locator('header').getByRole('combobox', { name: 'Active company' });

test.describe('Employee Workspace', () => {
  let employee;
  let hotels;
  let ownCompany;

  async function signIn(page, target) {
    await page.goto(loginPageReturningTo(target));
    await page.getByLabel('Email').fill(employee.email);
    await page.getByLabel(/^Password/).fill(employee.password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page).toHaveURL(new RegExp(`${target}$`));
  }

  async function selectCompany(page, name) {
    await companyField(page).click();
    await page.getByRole('option', { name, exact: true }).click();
    await expect(companyField(page)).toContainText(name);
  }

  test.beforeAll(async ({ request }) => {
    const ownerToken = await apiAccessToken(HOTEL_OWNER);
    const mine = await request.get(
      `${API_BASE}/partners/mine`,
      headers(ownerToken),
    );
    [hotels] = (await mine.json()).data;
    ownCompany = await createApprovedCompany(request, 'e2e.employer');
    employee = await registerByApi(request, 'e2e.employee');
    await joinAsEmployee(request, ownerToken, hotels.partner_id, employee);
    await joinAsEmployee(
      request,
      ownCompany.owner.token,
      ownCompany.partnerId,
      employee,
    );
  });

  test('the menu opens every page, nothing of an owner is there, and old addresses arrive', async ({
    page,
  }) => {
    await signIn(page, '/en/employee');
    await expect(menuOf(page).getByRole('link')).toHaveCount(MENU.length);

    await MENU.reduce(async (previous, [name, path]) => {
      await previous;
      const link = menuOf(page).getByRole('link', { name, exact: true });
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/en/employee${path}(\\?.*)?$`));
      await expect(link).toHaveAttribute('aria-current', 'page');
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    }, Promise.resolve());

    await NOT_ROUTED.reduce(async (previous, path) => {
      await previous;
      await page.goto(`/en/employee/${path}`);
      await expect(
        page.getByRole('heading', { name: 'Page not found' }),
      ).toBeVisible();
    }, Promise.resolve());

    await page.goto('/en/partner/bookings?status=CONFIRMED');
    await expect(page).toHaveURL(/\/en\/employee\/bookings\?status=CONFIRMED$/);
    await page.goto('/en/partner/analytics');
    await expect(
      page.getByRole('heading', { name: 'Access restricted' }),
    ).toBeVisible();
  });

  test('a request is confirmed, another one rejected, and the day shows it', async ({
    page,
    request,
  }) => {
    const guest = await registerByApi(request, 'e2e.guest', {
      firstName: 'Nare',
      lastName: `Guest${Date.now()}`,
    });
    const ask = (daysAhead) =>
      requestHotelNight(request, {
        accessToken: guest.token,
        guest: { fullName: 'Nare Guest', email: guest.email },
        daysAhead,
      });
    const confirmed = await ask(40);
    const rejected = await ask(42);

    await signIn(page, '/en/employee');
    // The link of an e-mail or a notification, without choosing a company.
    await page.goto(`/en/employee/bookings/${confirmed.id}`);
    await expect(companyField(page)).toContainText(hotels.display_name);
    await page.getByRole('button', { name: 'Confirm booking' }).click();
    await expect(page.getByText('Booking confirmed.')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Confirm booking' }),
    ).toHaveCount(0);

    await page.goto(`/en/employee/bookings/${rejected.id}`);
    await page.getByRole('button', { name: 'Reject booking' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Yes, reject' })
      .click();
    await expect(page.getByText('Booking rejected.')).toBeVisible();

    const { date_from: day } = confirmed.items[0];
    await page.goto(`/en/employee/schedule?date=${day.slice(0, 10)}`);
    await expect(
      page.locator(`main a[href="/en/employee/bookings/${confirmed.id}"]`),
    ).toBeVisible();
    await page.goto('/en/employee');
    await expect(
      page
        .locator(`main a[href="/en/employee/bookings/${rejected.id}"]`)
        .first(),
    ).toBeVisible();
  });

  test('the server refuses what an Employee may not do', async ({
    request,
  }) => {
    const as = headers(employee.token);
    const company = `${API_BASE}/partners/${hotels.partner_id}`;
    const statusOf = async (answer) => (await answer).status();

    expect(await statusOf(request.get(`${company}/schedule`, as))).toBe(200);
    expect(
      await Promise.all([
        statusOf(
          request.patch(`${company}/profile`, {
            ...as,
            data: { displayName: 'Taken over' },
          }),
        ),
        statusOf(request.get(`${company}/staff/invitations`, as)),
        statusOf(
          request.post(`${company}/staff/invitations`, {
            ...as,
            data: {
              email: 'friend@example.test',
              roleCode: 'MANAGER',
              locale: 'en',
            },
          }),
        ),
      ]),
    ).toEqual([403, 403, 403]);

    const stranger = await registerByApi(request, 'e2e.stranger');
    const refused = await Promise.all(
      ['schedule', 'booking-changes'].map((path) =>
        statusOf(request.get(`${company}/${path}`, headers(stranger.token))),
      ),
    );
    refused.forEach((status) => expect([403, 404]).toContain(status));
  });

  test('choosing a company shows its records only, also after a reload', async ({
    page,
  }) => {
    await signIn(page, '/en/employee/listings');
    const main = page.getByRole('main');
    const rows = main.locator('a[href*="/en/employee/listings/"]');

    await selectCompany(page, hotels.display_name);
    await expect(rows.first()).toBeVisible();
    const foreign = await rows.first().getAttribute('href');
    await selectCompany(page, ownCompany.name);
    await expect(rows).toHaveCount(0);
    await page.reload();
    await expect(companyField(page)).toContainText(ownCompany.name);
    await expect(rows).toHaveCount(0);

    // A direct link opens the company of its listing.
    await page.goto(foreign);
    await expect(companyField(page)).toContainText(hotels.display_name);
    await expect(
      main.getByRole('button', { name: 'Calendar and availability' }),
    ).toBeVisible();
    await expect(
      main.getByRole('button', { name: /edit|archive/i }),
    ).toHaveCount(0);
  });

  test.describe('on a phone', () => {
    test.use({ viewport: PHONE });

    test('the menu is a drawer and no page scrolls sideways', async ({
      page,
    }) => {
      await signIn(page, '/en/employee');
      await page
        .locator('header')
        .getByRole('button', { name: 'Open menu' })
        .click();
      const drawer = page.getByRole('dialog');
      await expect(menuOf(drawer).getByRole('link')).toHaveCount(MENU.length);
      await menuOf(drawer)
        .getByRole('link', { name: 'Daily schedule', exact: true })
        .click();
      await expect(page).toHaveURL(/\/en\/employee\/schedule$/);
      await expect(drawer).toHaveCount(0);

      await MENU.reduce(async (previous, [, path]) => {
        await previous;
        await page.goto(`/en/employee${path}`);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expectNoHorizontalOverflow(page);
      }, Promise.resolve());
    });
  });
});
