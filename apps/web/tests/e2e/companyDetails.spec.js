/**
 * Details of running a company (Phase 03.5), end to end:
 * - in Armenian on a laptop the header's search keeps clear of the controls
 *   beside it, and on a tablet a wide table without rows scrolls by keyboard;
 * - the owner reads the registered legal name, starts a listing from the
 *   company's page, and is told when the invited person works there already;
 * - an admin finds the company by its legal name and opens its listings,
 *   without those of a company with a similar name;
 * - an application with something unsaved asks before another company, the
 *   previous page or a signed-out home page takes its place.
 */

import { test, expect } from './fixtures.js';
import { login } from './calendarHelpers.js';
import {
  createListingAwaitingReview,
  deleteListing,
} from './listingFixtures.js';
import {
  applyForCompany,
  approveCompany,
  createApprovedCompany,
  createCompanyApplication,
  decideOnCompany,
} from './partnerFixtures.js';
import { ADMIN, passSecondFactor } from './secondFactor.js';
import { loginPageReturningTo } from './loginReturn.js';

const MEMBER_REFUSED =
  'This person already works in the company and needs no invitation.';
const SEARCH_SHORTCUT = '[aria-keyshortcuts="Control+K Meta+K"]';

test.describe('Details of running a company', () => {
  test.slow();

  test('the header and a wide table in Armenian', async ({ page, request }) => {
    const { owner, partnerId } = await createApprovedCompany(
      request,
      'e2e.details.header',
    );
    const second = await applyForCompany(
      request,
      owner,
      `E2E Details Second ${partnerId}`,
    );
    await approveCompany(request, second.partnerId);
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page, owner, /\/en\/partner$/);
    await page.goto('/hy/partner/promotions');

    const header = page.locator('header');
    const search = header.locator(SEARCH_SHORTCUT);
    await expect(search).toBeVisible();
    await expect(header.getByText('Ստուգված')).toBeVisible();
    // Everything of the search stays within it.
    expect(
      await search.evaluate((field) => {
        const { right } = field.getBoundingClientRect();
        return [...field.children].every(
          (part) => part.getBoundingClientRect().right <= right,
        );
      }),
    ).toBe(true);
    await search.click();
    await expect(page.getByRole('dialog').getByRole('combobox')).toBeFocused();
    await page.keyboard.press('Escape');

    const table = page.getByRole('region', {
      name: 'Առաջխաղացումներ',
    });
    await expect(page.getByRole('table')).toBeVisible();
    await expect(table).toHaveCount(0);
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(table).toHaveAttribute('tabindex', '0');
    await table.focus();
    await page.keyboard.press('ArrowRight');
    await expect
      .poll(() => table.evaluate((box) => box.scrollLeft))
      .toBeGreaterThan(0);
  });

  test('an application with something unsaved is not left unasked', async ({
    page,
    request,
  }) => {
    const first = await createCompanyApplication(request, 'e2e.details.leave');
    const second = await applyForCompany(
      request,
      first.owner,
      `E2E Leave Second ${first.partnerId}`,
    );
    const returned = {
      status: 'NEEDS_CHANGES',
      reviewNote: 'The phone number does not answer.',
    };
    await decideOnCompany(request, first.partnerId, returned);
    await decideOnCompany(request, second.partnerId, returned);
    await login(page, first.owner, /\/en\/partner/);
    await page.goto(`/en/partner/apply?company=${second.partnerId}`);
    const companyLink = ({ name }) =>
      page.getByRole('main').getByRole('link', { name, exact: true });
    await companyLink(first).click();

    const website = page.getByLabel('Website');
    const question = page.getByRole('dialog', {
      name: 'Leave without saving?',
    });
    const addressOf = ({ partnerId }) => new RegExp(`company=${partnerId}$`);
    const staysWithText = async () => {
      await expect(question).toBeVisible();
      await question.getByRole('button', { name: 'Stay' }).click();
      await expect(question).toBeHidden();
      await expect(page).toHaveURL(addressOf(first));
      await expect(website).toHaveValue('https://typed.example.test');
    };
    await expect(companyLink(first)).toHaveAttribute('aria-current', 'true');
    await website.fill('https://typed.example.test');

    await companyLink(second).click();
    await staysWithText();
    await page.evaluate(() => window.history.back());
    await staysWithText();
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();
    await staysWithText();

    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByText('Draft saved.')).toBeVisible();
    await companyLink(second).click();
    await expect(page).toHaveURL(addressOf(second));
    await expect(question).toBeHidden();

    await website.fill('https://other.example.test');
    await companyLink(first).click();
    await question
      .getByRole('button', { name: 'Leave without saving' })
      .click();
    await expect(page).toHaveURL(addressOf(first));
    await expect(website).toHaveValue('https://typed.example.test');
  });

  test('its registered name, its listings and its people', async ({
    page,
    browser,
    request,
  }) => {
    const company = await createApprovedCompany(request, 'e2e.details');
    const similar = await applyForCompany(
      request,
      company.owner,
      `${company.name} North`,
    );
    await approveCompany(request, similar.partnerId);
    const legalName = `${company.name} LLC`;
    const titles = [`Own ${company.partnerId}`, `Other ${company.partnerId}`];
    const ownerToken = company.owner.token;
    const listings = [
      await createListingAwaitingReview(titles[0], {
        partnerId: company.partnerId,
        ownerToken,
      }),
      await createListingAwaitingReview(titles[1], {
        partnerId: similar.partnerId,
        ownerToken,
      }),
    ];

    try {
      await login(page, company.owner, /\/en\/partner$/);
      await page.goto(`/en/partner?company=${company.partnerId}`);
      await page.goto('/en/partner/staff');
      await page.getByRole('button', { name: 'Invite staff member' }).click();
      const form = page.getByRole('dialog');
      await form.getByRole('textbox').fill(company.owner.email);
      await form.getByRole('button', { name: 'Send invitation' }).click();
      await expect(page.getByText(MEMBER_REFUSED)).toBeVisible();
      await expect(form).toBeVisible();

      await page.goto('/en/partner/profile');
      await expect(page.getByText(legalName, { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Create listing' }).click();
      await expect(page).toHaveURL(/\/en\/partner\/listings\/new$/);

      const adminPage = await (await browser.newContext()).newPage();
      await adminPage.goto(loginPageReturningTo('/en/admin/partners'));
      await adminPage.getByLabel('Email').fill(ADMIN.email);
      await adminPage.getByLabel(/^Password/).fill(ADMIN.password);
      await adminPage.getByRole('button', { name: 'Log in' }).click();
      await passSecondFactor(adminPage);
      await adminPage.getByLabel('Search partners').fill(legalName);
      await adminPage.keyboard.press('Enter');
      await adminPage
        .getByRole('link', { name: company.name, exact: true })
        .click();
      await adminPage.getByRole('link', { name: 'View listings' }).click();
      await expect(
        adminPage.getByText(`Company: ${company.name}`, { exact: true }),
      ).toBeVisible();
      const [own, other] = titles.map((name) =>
        adminPage.getByRole('link', { name, exact: true }),
      );
      await expect(own).toBeVisible();
      await expect(other).toHaveCount(0);
      await adminPage
        .getByRole('button', { name: 'Show all companies' })
        .click();
      await expect(other).toBeVisible();
      await adminPage.context().close();
    } finally {
      await Promise.all(listings.map((id) => deleteListing(id, ownerToken)));
    }
  });
});
