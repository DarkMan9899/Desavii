/**
 * What people are told about a company (Phase 03.4), end to end:
 * - a moderator cannot suspend a company without a reason; its owner, who
 *   works in another company at that moment, reads the reason in the
 *   notification, and the link opens the suspended company with the same
 *   reason; the link of a rejection opens that company's application;
 * - a platform manager is told of a company assigned to them, and the link
 *   in the email opens it in the Manager Workspace.
 */

import { test, expect, request as playwrightRequest } from './fixtures.js';
import { readLastEmail } from './accounts.js';
import { login } from './calendarHelpers.js';
import { createModerator, signInModerator } from './moderatorAccount.js';
import {
  applyForCompany,
  approveCompany,
  createApprovedCompany,
  decideOnCompany,
} from './partnerFixtures.js';
import { createAssignedManager } from './promotedAccounts.js';
import { ADMIN, apiAccessToken } from './secondFactor.js';
import { expectNoHorizontalOverflow } from './selectAssertions.js';

const API_BASE = 'http://localhost:4000/api/v1/';
const SUSPENSION = 'Guests could not find the address.';
const REJECTION = 'The registration number is missing.';
const REQUIRED = 'Write a reason the owner can understand.';
const MANAGER_LINK = /\/en\/manager\?company=\d+/;

const companyField = (page) =>
  page.locator('header').getByRole('combobox', { name: 'Active company' });

async function switchTo(page, companyName) {
  await companyField(page).click();
  await page.getByRole('option', { name: new RegExp(companyName) }).click();
  await expect(companyField(page)).toContainText(companyName);
}

test.describe('What people are told about a company', () => {
  test.slow();

  test('the owner reads why their company was suspended or rejected, in the company it is about', async ({
    page,
    browser,
    request,
  }) => {
    const working = await createApprovedCompany(request, 'e2e.told');
    const second = await applyForCompany(
      request,
      working.owner,
      `E2E Told Second ${working.partnerId}`,
    );
    await approveCompany(request, second.partnerId);
    const third = await applyForCompany(
      request,
      working.owner,
      `E2E Told Third ${working.partnerId}`,
    );
    await decideOnCompany(request, third.partnerId, {
      status: 'REJECTED',
      reviewNote: REJECTION,
    });

    const moderatorPage = await (await browser.newContext()).newPage();
    await signInModerator(
      moderatorPage,
      await createModerator(request, 'e2e.told.moderator'),
      '/en/moderator/companies',
    );
    await moderatorPage.goto(`/en/moderator/companies/${second.partnerId}`);
    await moderatorPage
      .getByRole('main')
      .getByRole('button', { name: 'Suspend' })
      .click();
    const dialog = moderatorPage.getByRole('dialog');
    const confirm = dialog.getByRole('button', { name: 'Suspend' });
    await confirm.click();
    await expect(dialog.getByText(REQUIRED)).toBeVisible();
    await dialog.getByRole('textbox').fill('   ');
    await confirm.click();
    await expect(dialog.getByText(REQUIRED)).toBeVisible();
    await dialog.getByRole('textbox').fill(SUSPENSION);
    await confirm.click();
    await expect(moderatorPage.getByText('Partner suspended.')).toBeVisible();
    await expect(
      moderatorPage.getByRole('main').getByText(SUSPENSION).first(),
    ).toBeVisible();

    await login(page, working.owner, /\/en\/partner$/);
    await switchTo(page, working.name);
    await page.goto('/en/partner/notifications');
    const news = page.getByRole('main');
    await expect(news.getByText(`Reason: ${SUSPENSION}`)).toBeVisible();
    await expect(news.getByText(`Reason: ${REJECTION}`)).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await news
      .getByRole('link', { name: `${second.name} was suspended` })
      .click();
    await expect(page).toHaveURL(/\/en\/partner$/);
    await expect(companyField(page)).toContainText(second.name);
    await expect(
      page.getByRole('status').filter({ hasText: SUSPENSION }),
    ).toBeVisible();
    // The choice stays after a refresh, and another one is not undone by it.
    await switchTo(page, working.name);
    await page.reload();
    await expect(companyField(page)).toContainText(working.name);

    await page.goto('/en/partner/notifications');
    await page
      .getByRole('main')
      .getByRole('link', { name: `${third.name} was not approved` })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/en/partner/apply\\?company=${third.partnerId}$`),
    );
    await expect(
      page.getByRole('main').locator('[aria-current="true"]'),
    ).toHaveText(third.name);
    await expect(page.getByText(REJECTION)).toBeVisible();
  });

  test('a platform manager opens the company they were given from the email', async ({
    page,
    request,
  }) => {
    const first = await createApprovedCompany(request, 'e2e.given.first');
    const given = await createApprovedCompany(request, 'e2e.given.second');
    const adminApi = await playwrightRequest.newContext({
      baseURL: API_BASE,
      extraHTTPHeaders: {
        Authorization: `Bearer ${await apiAccessToken(ADMIN)}`,
      },
    });
    const manager = await createAssignedManager(adminApi, [
      first.partnerId,
      given.partnerId,
    ]);
    await adminApi.dispose();

    await login(page, manager, /\/en\/manager$/);
    await switchTo(page, first.name);
    await page.goto('/en/manager/notifications');
    await expect(
      page
        .getByRole('main')
        .getByRole('link', { name: `${given.name} was assigned to you` }),
    ).toBeVisible();

    let link;
    await expect
      .poll(async () => {
        const email = await readLastEmail(manager.email);
        link = email?.body.includes(given.name)
          ? email.body.match(MANAGER_LINK)?.[0]
          : undefined;
        return link;
      })
      .toBe(`/en/manager?company=${given.partnerId}`);
    await page.goto(link);
    await expect(page).toHaveURL(/\/en\/manager$/);
    await expect(companyField(page)).toContainText(given.name);
  });
});
