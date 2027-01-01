/**
 * P2.1 (Admin Listing Detail) — end to end against the real backend +
 * demo-seeded database. `useAdminListingDetailQuery` existed with no
 * page consuming it before this slice; these specs prove the new
 * `/:locale/admin/listings/:id` page actually works: reachable from the
 * moderation list, shows real vertical-specific data (not a generic
 * placeholder), enforces RBAC, and the approve/reject moderation
 * workflow still functions from the detail page.
 *
 * Uses the same shared seeded fixture as `reviewReply.spec.js`
 * (listing 37, "Modern Sevan Tour", a real TOUR with real seeded
 * amenities) for the read-only view/RBAC checks —
 * never mutated here, so it's safe to share. The moderation-action test
 * creates and mutates its own throwaway listing instead, to avoid
 * disturbing that shared fixture's moderation state for other specs.
 */

import { test, expect, resetRateLimits } from './fixtures.js';
import { loginPageReturningTo } from './loginReturn.js';
import { ADMIN, passSecondFactor } from './secondFactor.js';
import {
  createListingAwaitingReview,
  deleteListing,
  submitForReview,
} from './listingFixtures.js';

const CUSTOMER = {
  email: 'customer@travelhub.dev',
  password: 'DevCustomer!2024',
};
const TOUR_LISTING_ID = 37;

async function login(page, { email, password }, expectedUrlPattern) {
  await resetRateLimits();
  await page.goto(loginPageReturningTo(expectedUrlPattern));
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await passSecondFactor(page, email);
  await expect(page).toHaveURL(expectedUrlPattern);
}

test.describe('Admin Listing Detail — read-only view', () => {
  test('reachable from the moderation list, shows real company and vertical-specific data', async ({
    page,
  }) => {
    await login(page, ADMIN, /\/en\/admin$/);
    await page.goto('/en/admin/listings');
    // The queue opens on listings that wait for review; listing 37 is
    // published.
    await page.getByRole('combobox', { name: 'Status', exact: true }).click();
    await page.getByRole('option', { name: 'Published', exact: true }).click();
    // The next filter change builds on this one, so the page has to show it
    // first; the URL alone changes a moment earlier.
    await expect(
      page.getByRole('combobox', { name: 'Status', exact: true }),
    ).toContainText('Published');
    await page.getByLabel('Search listings').fill('Modern Sevan Tour');
    await page.keyboard.press('Enter');

    await page.getByRole('link', { name: 'Modern Sevan Tour' }).click();
    await expect(page).toHaveURL(
      new RegExp(`/en/admin/listings/${TOUR_LISTING_ID}$`),
    );

    // Company/partner identity — resolved via a real second query
    // (`GET /partners/admin/:id`), not fabricated from the listing alone.
    await expect(
      page.getByRole('link', { name: 'Caucasus Trail Tours' }),
    ).toBeVisible();

    // Vertical-specific data: the listing type itself (real backend
    // enum value, resolved to a translated label), distinguishing this
    // Tour from a Hotel/Car Rental/etc. — not a generic placeholder.
    const state = page.getByRole('region', { name: 'Status and decision' });
    await expect(state.getByText('Type', { exact: true })).toBeVisible({
      timeout: 10_000,
    });
    await expect(state.getByText(/^Tour\b/)).toBeVisible();

    // Real media/gallery from the listing's own attached photos.
    await expect(page.getByRole('heading', { name: 'Gallery' })).toBeVisible();
  });

  test('a CUSTOMER visiting the admin listing detail URL directly sees the 403 page', async ({
    page,
  }) => {
    await login(page, CUSTOMER, /\/en\/account$/);
    await page.goto(`/en/admin/listings/${TOUR_LISTING_ID}`);
    await expect(page.getByText('Access restricted')).toBeVisible();
  });
});

test.describe('Admin Listing Detail — moderation workflow', () => {
  let listingId;

  // Left behind, these listings would fill the seeded vendor's pickers that
  // other specs use.
  test.afterEach(async () => {
    if (listingId) await deleteListing(listingId);
    listingId = undefined;
  });

  test('returning a listing with a reason and approving it once resubmitted both work from the detail page', async ({
    page,
  }) => {
    listingId = await createListingAwaitingReview(
      `P2.1 Admin Detail Test Listing ${Date.now()}`,
    );

    await login(page, ADMIN, /\/en\/admin$/);
    await page.goto(`/en/admin/listings/${listingId}`);
    await expect(page.getByText('Pending', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Return for changes' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Reason').fill('Missing required photos.');
    await dialog.getByRole('button', { name: 'Return for changes' }).click();
    await expect(page.getByText('Listing returned for changes.')).toBeVisible();
    // In the page header and in the moderation section.
    await expect(page.getByText('Rejected', { exact: true })).toHaveCount(2);
    // With the decision and in the moderation history.
    await expect(
      page.getByText('Missing required photos.', { exact: true }),
    ).toHaveCount(2);
    // Back with the partner: nothing to decide until it is resubmitted.
    await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);

    await submitForReview(listingId);
    await page.reload();
    await page.getByRole('button', { name: 'Approve' }).click();
    await page.getByRole('button', { name: 'Approve' }).last().click();
    await expect(page.getByText('Listing approved.')).toBeVisible();
    await expect(page.getByText('Approved', { exact: true })).toHaveCount(2);
  });
});
