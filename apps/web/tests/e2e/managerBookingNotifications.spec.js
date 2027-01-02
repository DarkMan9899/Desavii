/**
 * What a platform manager is told about bookings, end to end: a disposable
 * manager of two companies has one of them selected when a guest asks for a
 * night in the other one's hotel.
 * - the notification names the company and opens the booking in the Manager
 *   Workspace with that company selected, and so does the link in the email;
 * - the rejection of the request by somebody else is told the same way;
 * - nothing arrives about a company after its assignment has ended.
 */

import { test, expect, request as playwrightRequest } from './fixtures.js';
import { readLastEmail, registerByApi } from './accounts.js';
import { findBookableHotel, requestHotelNight } from './bookingFixtures.js';
import { loginPageReturningTo } from './loginReturn.js';
import { createAssignedManager } from './promotedAccounts.js';
import { ADMIN, apiAccessToken } from './secondFactor.js';

const API_BASE = 'http://localhost:4000/api/v1/';
// Apart from the nights the payments specs book in the same hotel.
const DAYS_AHEAD = 150;
const BOOKING_LINK = /\/en\/manager\/bookings\/\d+/;

test.describe('Booking notifications of a platform manager', () => {
  let adminApi;
  let hotelCompany;
  let otherCompany;
  let manager;
  let guest;

  const requestNight = () =>
    requestHotelNight(adminApi, {
      accessToken: guest.token,
      guest: { fullName: 'Elena Simonyan', email: guest.email },
      daysAhead: DAYS_AHEAD,
    });

  test.beforeAll(async () => {
    adminApi = await playwrightRequest.newContext({
      baseURL: API_BASE,
      extraHTTPHeaders: {
        Authorization: `Bearer ${await apiAccessToken(ADMIN)}`,
      },
    });
    const { id } = await findBookableHotel(adminApi);
    const hotel = (await (await adminApi.get(`listings/${id}`)).json()).data;
    // The seeded companies come first; the newest are those of other specs.
    const companies = (
      await (await adminApi.get('partners/admin?sort=oldest')).json()
    ).data;
    hotelCompany = companies.find((company) => company.id === hotel.partner_id);
    otherCompany = companies.find(
      (company) =>
        company.id !== hotelCompany.id &&
        company.verification_status === hotelCompany.verification_status,
    );
    manager = await createAssignedManager(adminApi, [
      hotelCompany.id,
      otherCompany.id,
    ]);
    guest = await registerByApi(adminApi, 'e2e.night-guest');
  });

  test.afterAll(async () => {
    await adminApi.dispose();
  });

  test('a new request and its rejection open in their own company, and an ended assignment brings no more', async ({
    page,
  }) => {
    const companyField = page
      .locator('header')
      .getByRole('combobox', { name: 'Active company' });
    const selectOtherCompany = async () => {
      await companyField.click();
      await page
        .getByRole('option', { name: otherCompany.display_name, exact: true })
        .click();
      await expect(companyField).toContainText(otherCompany.display_name);
    };
    const openNotification = async (text) => {
      await page.goto('/en/manager/notifications');
      await expect(companyField).toContainText(otherCompany.display_name);
      await page.getByRole('main').getByRole('link', { name: text }).click();
    };
    const expectOpened = async (booking, { isAwaitingAnswer }) => {
      await expect(page).toHaveURL(
        new RegExp(`/en/manager/bookings/${booking.id}$`),
      );
      await expect(
        page.getByRole('heading', {
          level: 1,
          name: new RegExp(booking.booking_reference),
        }),
      ).toBeVisible();
      await expect(companyField).toContainText(hotelCompany.display_name);
      await expect(
        page.getByRole('main').getByRole('button', { name: /^Confirm/ }),
      ).toHaveCount(isAwaitingAnswer ? 1 : 0);
    };

    await page.goto(loginPageReturningTo('/en/manager'));
    await page.getByLabel('Email').fill(manager.email);
    await page.getByLabel(/^Password/).fill(manager.password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page).toHaveURL(/\/en\/manager$/);
    await selectOtherCompany();

    const booking = await requestNight();
    await openNotification(
      `${hotelCompany.display_name}: new booking request ${booking.booking_reference} is awaiting an answer`,
    );
    await expectOpened(booking, { isAwaitingAnswer: true });

    await selectOtherCompany();
    await expect
      .poll(async () => (await readLastEmail(manager.email)).subject)
      .toBe(`New booking request ${booking.booking_reference}`);
    const { body } = await readLastEmail(manager.email);
    expect(body).toContain(hotelCompany.display_name);
    await page.goto(body.match(BOOKING_LINK)[0]);
    await expectOpened(booking, { isAwaitingAnswer: true });

    const rejected = await adminApi.post(`bookings/${booking.id}/reject`, {
      data: {},
    });
    expect(rejected.ok()).toBe(true);
    await selectOtherCompany();
    await openNotification(
      `${hotelCompany.display_name}: booking request ${booking.booking_reference} was rejected`,
    );
    await expectOpened(booking, { isAwaitingAnswer: false });
    await expect
      .poll(async () => (await readLastEmail(manager.email)).subject)
      .toBe(`Booking request ${booking.booking_reference} rejected`);

    const ended = await adminApi.delete(
      `managers/admin/${manager.userId}/companies/${hotelCompany.id}`,
    );
    expect(ended.ok()).toBe(true);
    const unseen = await requestNight();
    await page.goto('/en/manager/notifications');
    const list = page.getByRole('main');
    // The request and its rejection.
    await expect(
      list.getByText(new RegExp(booking.booking_reference)),
    ).toHaveCount(2);
    await expect(
      list.getByText(new RegExp(unseen.booking_reference)),
    ).toHaveCount(0);
  });
});
