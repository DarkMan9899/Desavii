/**
 * A company is prepared before its approval (Phase 03.2, D06), end to end.
 * The owner of a working company applies with a second one, opens its
 * workspace from the application, writes a listing there, and finds it
 * again after a reload and after working in the first company. The approval
 * takes the notice away and publishes nothing.
 */

import { test, expect } from './fixtures.js';
import { login } from './calendarHelpers.js';
import { deleteListing } from './listingFixtures.js';
import {
  applyForCompany,
  approveCompany,
  createApprovedCompany,
} from './partnerFixtures.js';
import { expectNoHorizontalOverflow } from './selectAssertions.js';

const WAITING_NOTICE = 'This company is waiting for approval';
const companySwitcher = (page) =>
  page.locator('header').getByRole('combobox', { name: 'Active company' });

async function switchTo(page, companyName) {
  await companySwitcher(page).click();
  await page.getByRole('option', { name: new RegExp(companyName) }).click();
  await expect(companySwitcher(page)).toContainText(companyName);
}

/** Category and basics in the wizard; the draft is saved on the way. */
async function writeDraft(page, title) {
  await page.goto('/en/partner/listings/new');
  await page.getByRole('radio', { name: /Hotels/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel(/^Title/).fill(title);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Location' })).toBeVisible();
  return Number(new URL(page.url()).searchParams.get('listingId'));
}

test.describe('Company preparation before the approval', () => {
  test.slow();

  let removeListing;
  test.afterEach(async () => {
    await removeListing?.();
    removeListing = undefined;
  });

  test('the owner prepares a waiting company, and the approval keeps it and publishes nothing', async ({
    page,
    browser,
    request,
  }) => {
    const working = await createApprovedCompany(request, 'e2e.preparation');
    const waiting = await applyForCompany(
      request,
      working.owner,
      `E2E Waiting ${working.partnerId}`,
    );
    const notice = page.getByText(WAITING_NOTICE);

    await login(page, working.owner, /\/en\/partner$/);
    await expect(companySwitcher(page)).toContainText(working.name);
    await expect(notice).toHaveCount(0);

    await page.goto('/en/partner/apply');
    await page
      .getByRole('link', { name: 'Open the Partner Workspace' })
      .first()
      .click();
    await expect(companySwitcher(page)).toContainText(waiting.name);
    await expect(notice).toBeVisible();
    await page.goto('/en/partner/profile');
    await expect(page.getByLabel('Business name')).toHaveValue(waiting.name);
    await expect(notice).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'View public company page' }),
    ).toHaveCount(0);

    const title = `E2E Prepared ${waiting.partnerId}`;
    const listingId = await writeDraft(page, title);
    removeListing = () => deleteListing(listingId, working.owner.token);
    await page.reload();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByLabel(/^Title/)).toHaveValue(title);

    await page.goto('/en/partner/listings');
    const draft = page.getByRole('main').getByText(title).first();
    await expect(draft).toBeVisible();
    await switchTo(page, working.name);
    await expect(notice).toHaveCount(0);
    await expect(draft).toHaveCount(0);
    await switchTo(page, waiting.name);
    await expect(draft).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await approveCompany(request, waiting.partnerId);
    await page.reload();
    await expect(companySwitcher(page)).toContainText(waiting.name);
    await expect(draft).toBeVisible();
    await expect(notice).toHaveCount(0);

    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto(`/en/listings/${listingId}`);
    await expect(
      visitor.getByRole('heading', { name: 'Page not found' }),
    ).toBeVisible();
    await visitor.context().close();
  });
});
