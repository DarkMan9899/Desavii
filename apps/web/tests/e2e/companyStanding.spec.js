/**
 * Company status (Phase 03.1), end to end, on a company of the spec's own:
 * - a moderator suspends it while a guest is about to confirm: nothing is
 *   booked and the guest reads why; after it is restored the same dates can
 *   be booked;
 * - while it is suspended its listing is not public, and everyone keeps the
 *   booking that exists; the owner keeps the workspace, with a notice;
 * - a company that was never approved can be neither suspended nor restored.
 */

import { test, expect } from './fixtures.js';
import { registerByApi } from './accounts.js';
import {
  accessibleDayName,
  clickNextMonthUntil,
  login,
} from './calendarHelpers.js';
import {
  createListingAwaitingReview,
  deleteListing,
  publishAsAdmin,
} from './listingFixtures.js';
import { createModerator, signInModerator } from './moderatorAccount.js';
import {
  createApprovedCompany,
  createCompanyApplication,
} from './partnerFixtures.js';
import { expectNoHorizontalOverflow } from './selectAssertions.js';

const SUSPENDED_NOTICE = 'This company is suspended';

/** The third and the fifth of next month: always ahead, in one view. */
function stayNextMonth() {
  const now = new Date();
  return [3, 5].map((day) =>
    new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, day))
      .toISOString()
      .slice(0, 10),
  );
}

async function pickStay(page) {
  const [checkIn, checkOut] = stayNextMonth();
  await page.getByLabel('Dates', { exact: true }).click();
  await clickNextMonthUntil(page, checkIn, 1);
  const choose = (day) =>
    page
      .getByRole('gridcell', {
        name: new RegExp(`^${accessibleDayName(day)}`),
      })
      .click();
  await choose(checkIn);
  await choose(checkOut);
}

/** Suspends or restores the company on its page, as a moderator does. */
async function decide(page, action, result) {
  await page.getByRole('main').getByRole('button', { name: action }).click();
  const dialog = page.getByRole('dialog');
  if (action === 'Suspend') {
    await dialog.getByRole('textbox').fill('Guests could not find it.');
  }
  await dialog.getByRole('button', { name: action, exact: true }).click();
  await expect(page.getByText(result)).toBeVisible();
}

test.describe('Company status', () => {
  test.slow();

  let removeListing;
  test.afterEach(async () => {
    await removeListing?.();
    removeListing = undefined;
  });

  test('a suspension stops new bookings and hides the listing, and keeps the booking and the workspace', async ({
    page,
    browser,
    request,
  }) => {
    const company = await createApprovedCompany(request, 'e2e.standing');
    const title = `E2E Standing ${company.partnerId}`;
    const listingId = await createListingAwaitingReview(title, {
      partnerId: company.partnerId,
      ownerToken: company.owner.token,
    });
    removeListing = () => deleteListing(listingId, company.owner.token);
    await publishAsAdmin(request, listingId);
    const guest = await registerByApi(request, 'e2e.standing.guest');
    const moderator = await createModerator(request, 'e2e.standing.moderator');

    await login(page, guest, /\/en\/account$/);
    await page.goto(`/en/listings/${listingId}`);
    await pickStay(page);
    await page.getByRole('button', { name: 'Reserve', exact: true }).click();
    await expect(page).toHaveURL(/\/en\/booking\/checkout$/);

    const moderatorPage = await (await browser.newContext()).newPage();
    await signInModerator(moderatorPage, moderator, '/en/moderator/companies');
    await moderatorPage.goto(`/en/moderator/companies/${company.partnerId}`);
    await decide(moderatorPage, 'Suspend', 'Partner suspended.');

    const confirm = page.getByRole('button', {
      name: 'Confirm booking request',
    });
    await confirm.click();
    await expect(
      page.getByText(
        "This listing isn't taking bookings now. Nothing has been booked.",
      ),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/en\/booking\/checkout$/);

    await decide(moderatorPage, 'Restore', 'Partner restored.');
    await confirm.click();
    await expect(page).toHaveURL(/\/en\/account\/bookings\/\d+$/);
    const [bookingId] = page.url().match(/\d+$/);

    await decide(moderatorPage, 'Suspend', 'Partner suspended.');
    await moderatorPage.context().close();
    await page.reload();
    await expect(page.getByText(/^Booking BK-/)).toBeVisible();
    await page.goto(`/en/listings/${listingId}`);
    await expect(
      page.getByRole('heading', { name: 'Page not found' }),
    ).toBeVisible();

    const ownerPage = await (await browser.newContext()).newPage();
    await login(ownerPage, company.owner, /\/en\/partner$/);
    await ['', '/listings', `/bookings/${bookingId}`].reduce(
      async (previous, path) => {
        await previous;
        await ownerPage.goto(`/en/partner${path}`);
        await expect(ownerPage.getByText(SUSPENDED_NOTICE)).toBeVisible();
        await expectNoHorizontalOverflow(ownerPage);
      },
      Promise.resolve(),
    );
    const answer = ownerPage.getByRole('button', { name: 'Confirm booking' });
    await answer.click();
    await expect(answer).toHaveCount(0);
    await expect(
      ownerPage
        .getByRole('main')
        .getByText('Confirmed', { exact: true })
        .first(),
    ).toBeVisible();
    await ownerPage.context().close();
  });

  test('a company that waits for its approval can be neither suspended nor restored', async ({
    page,
    request,
  }) => {
    const company = await createCompanyApplication(request, 'e2e.waiting');
    const moderator = await createModerator(request, 'e2e.waiting.moderator');
    await signInModerator(page, moderator, '/en/moderator/companies');
    await page.goto(`/en/moderator/companies/${company.partnerId}`);
    const actions = page.getByRole('main').getByRole('button');
    await expect(actions.filter({ hasText: 'Approve' })).toBeVisible();
    await expect(actions.filter({ hasText: 'Suspend' })).toHaveCount(0);
    await expect(actions.filter({ hasText: 'Restore' })).toHaveCount(0);
  });
});
