/**
 * P1.5 (Master Roadmap, Review Trust & Safety): end-to-end report ->
 * moderate flow against the real backend + dev-seeded database. Uses an
 * already-seeded, published listing's existing review (`demo-tours-
 * luxury-jermuk-tour`, id 39) rather than building a fresh
 * booking-to-review journey through the UI, which
 * `partnerProfile.spec.js`-style specs already exercise elsewhere and
 * the backend integration suite (`reviewModeration.test.js`) covers in
 * full — this spec's job is proving the REPORT and MODERATE UI surfaces
 * actually work end to end, not re-proving the booking flow.
 */

import {
  test,
  expect,
  resetRateLimits,
  resolveSeededReview,
} from './fixtures.js';
import { registerByApi, registerNewUser } from './accounts.js';
import { loginPageReturningTo } from './loginReturn.js';
import { ADMIN, apiAccessToken, passSecondFactor } from './secondFactor.js';

const API_BASE = 'http://localhost:4000/api/v1/';
// Not listing 37: this test hides the review for a while, and
// `reviewReply.spec.js`, which may run at the same moment, reads that one's.
const REVIEW_LISTING_ID = 39;

// Module-scoped so `test.afterEach` can reach the id resolved inside the
// test body, regardless of where the test itself fails.
let resolvedReviewId;

async function logout(page) {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/en$/);
}

async function loginAsDevAdmin(page) {
  await page.goto(loginPageReturningTo('/en/admin'));
  await page.getByLabel('Email').fill('admin@travelhub.dev');
  await page.getByLabel(/^Password/).fill('DevAdmin!2024');
  await page.getByRole('button', { name: 'Log in' }).click();
  await passSecondFactor(page);
  await expect(page).toHaveURL(/\/en\/admin$/);
}

test.describe('Review report and moderation — happy path', () => {
  // Unconditional, direct-API restore — runs whether the test above
  // passed or failed partway through. This test rejects the review as
  // one of its own steps and only restores it (Approve) at the very end
  // of the test body; a mid-test failure (assertion error, a transient
  // timeout, anything) after the reject step used to leave the shared
  // seeded review permanently rejected, breaking every later run against
  // it (confirmed: exactly this happened once this session — a session
  // drop during the restore step left review id 1 stuck REJECTED, and
  // every subsequent run failed differently because of it). Mirrors
  // `reviewReply.spec.js`'s identical teardown shape and rationale.
  test.afterEach(async ({ request }) => {
    if (!resolvedReviewId) return;
    try {
      const adminToken = await apiAccessToken(ADMIN);
      await request.patch(
        `${API_BASE}reviews/admin/${resolvedReviewId}/moderation-status`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
          data: { status: 'APPROVED' },
        },
      );
    } catch {
      // Best-effort teardown only — never fail the run over this.
    } finally {
      resolvedReviewId = undefined;
    }
  });

  test('a customer reports an existing review, and an admin sees and rejects it', async ({
    page,
    request,
  }) => {
    const seededReview = await resolveSeededReview(request, REVIEW_LISTING_ID);
    resolvedReviewId = seededReview.id;

    await registerNewUser(page, 'e2e-review-reporter');
    await resetRateLimits();

    await page.goto(`/en/listings/${REVIEW_LISTING_ID}`);
    // Scoped to the target review's own card via its full, distinguishing
    // sentence — this seeded listing can carry more than one review (a
    // shared fixture other runs/seed passes may have added to), so a
    // bare "Report" button lookup is ambiguous; `.last()` on a `hasText`
    // filter resolves to the innermost (smallest) matching container,
    // i.e. this one review's own card, not a page-level ancestor.
    const reviewCard = page
      .locator('div')
      .filter({ hasText: seededReview.text })
      .last();
    await expect(reviewCard).toBeVisible();

    await reviewCard.getByRole('button', { name: 'Report' }).click();
    await page
      .getByLabel('Additional details (optional)')
      .fill('This looks templated across many listings.');
    await page.getByRole('button', { name: 'Submit report' }).click();
    await expect(page.getByText("Thanks — we'll take a look.")).toBeVisible();

    await logout(page);
    await resetRateLimits();
    await loginAsDevAdmin(page);

    await page.getByRole('link', { name: 'Reviews', exact: true }).click();
    await expect(page).toHaveURL(/\/en\/admin\/reviews$/);

    // Default filter is "Reported only" — the just-reported review
    // should already be in view. Reports are permanent, append-only
    // records, and (confirmed this session) more than one review can
    // legitimately carry a report at once — a bare page-wide lookup is
    // ambiguous whenever that happens, so it is scoped to this one review's
    // own row. This table is the shared
    // `DataTable` primitive (real `<tr>` rows), not per-review `<div>`
    // cards like the customer-facing listing page — `getByRole('row')`
    // (this suite's own established table-row idiom, e.g.
    // `inventory.spec.js`'s `ourBlockRow`) scopes correctly here; a
    // `div`-`hasText` filter does not, since there's no per-row div to
    // resolve down to (confirmed: it matched a container spanning both
    // reported rows once a second review also carried a report).
    // The row is found by the review's own address: seeded reviews of
    // different listings share the same sentences.
    const reviewRow = page.getByRole('row').filter({
      has: page.locator(`a[href$="/admin/reviews/${seededReview.id}"]`),
    });
    await expect(reviewRow).toBeVisible();
    await expect(reviewRow).toContainText(seededReview.text);
    await expect(
      reviewRow.getByRole('cell', { name: /^Reports: [1-9]\d*$/ }),
    ).toBeVisible();
    // The review's own page lists what was reported and why.
    await reviewRow.getByRole('link').first().click();
    await expect(page).toHaveURL(/\/en\/admin\/reviews\/\d+$/);
    // A prior run of this same spec against this same shared fixture can
    // leave an earlier report with identical details text still present,
    // so `.first()` (existence of at least one matching report), not a
    // unique match.
    await expect(
      page.getByText('This looks templated across many listings.').first(),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Reject', exact: true }).click();
    await page
      .getByLabel('Notes (optional)')
      .fill('Confirmed duplicate/templated content across listings.');
    await page.getByRole('button', { name: 'Reject' }).last().click();
    await expect(page.getByText('Review rejected.')).toBeVisible();

    // The review is absent from the loaded page, not from one still loading.
    const reviewsLoaded = page.waitForResponse(
      (response) =>
        response.url().includes('/reviews') &&
        response.url().includes(String(REVIEW_LISTING_ID)) &&
        response.ok(),
    );
    await page.goto(`/en/listings/${REVIEW_LISTING_ID}`);
    await reviewsLoaded;
    await expect(
      page.getByRole('button', { name: 'Account menu' }),
    ).toBeVisible();
    await expect(page.getByText(seededReview.text)).toHaveCount(0);

    // Restore the shared seeded fixture to how this test found it —
    // otherwise a second run (or any other spec/manual browsing relying
    // on this listing showing its seeded review) would find it
    // permanently hidden. Still shown in the "Reported only" queue
    // (the report itself isn't undone, only the moderation outcome).
    await page.goto('/en/admin/reviews');
    // `reviewRow` is a live locator (re-queried on use), so it still
    // resolves correctly against this fresh page load.
    await reviewRow.getByRole('button', { name: 'Approve' }).click();
    // Approve asks for confirmation too (no extra input needed, unlike
    // Reject) — the dialog's own confirm button shares the same label.
    await page.getByRole('button', { name: 'Approve' }).last().click();
    await expect(page.getByText('Review approved.')).toBeVisible();
  });
});

// A review the other specs leave alone: `moderatorWorkspace.spec.js` takes
// the first one nobody reported, this takes the last.
const USED_LISTING_IDS = [37, REVIEW_LISTING_ID];

test('an administrator is led to a reported review and keeps it', async ({
  page,
  request,
}) => {
  const headers = { Authorization: `Bearer ${await apiAccessToken(ADMIN)}` };
  const { data: reviews } = await (
    await request.get(
      `${API_BASE}reviews/admin?moderationStatus=APPROVED&limit=50`,
      { headers },
    )
  ).json();
  const review = reviews.findLast(
    ({ report_count: reports, listing_id: listingId }) =>
      reports === 0 && !USED_LISTING_IDS.includes(listingId),
  );
  const guest = await registerByApi(request, 'e2e.admin-reporter');
  const reported = await request.post(
    `${API_BASE}reviews/${review.id}/report`,
    {
      headers: { Authorization: `Bearer ${guest.token}` },
      data: { reasonCode: 'FAKE', details: 'Reported for the administrator.' },
    },
  );
  expect(reported.ok(), await reported.text()).toBe(true);

  await loginAsDevAdmin(page);
  await page.goto('/en/admin/notifications');
  await page
    .getByRole('main')
    .locator(`a[href="/en/admin/reviews/${review.id}"]`)
    .click();
  await expect(page).toHaveURL(new RegExp(`/en/admin/reviews/${review.id}$`));
  await expect(page.getByText('Reported for the administrator.')).toBeVisible();

  const keep = { name: 'Keep the review', exact: true };
  await page.getByRole('main').getByRole('button', keep).click();
  await page.getByRole('dialog').getByRole('button', keep).click();
  await expect(
    page.getByText('The review stays published. Its reports are closed.'),
  ).toBeVisible();
  await expect(page.getByRole('main').getByRole('button', keep)).toHaveCount(0);

  const { data: kept } = await (
    await request.get(`${API_BASE}reviews/admin/${review.id}`, { headers })
  ).json();
  expect(kept).toMatchObject({ status: 'APPROVED', open_report_count: 0 });
});
