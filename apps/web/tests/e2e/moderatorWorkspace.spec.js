/**
 * The Moderator Workspace (Phase 2.4), end to end: a disposable sign-up with
 * the MODERATOR role and its own second factor, and records of its own.
 * - signing in needs the second factor and opens the workspace; every entry
 *   of the menu opens its page, nothing of the Admin Workspace is there, and
 *   addresses from the time moderators worked in `/admin` still arrive;
 * - a company, a listing and a reported review are decided in the browser,
 *   leave their queue and appear in the decision history;
 * - a decision somebody else made in the meantime is never overwritten;
 * - somebody who is no moderator gets neither the pages nor the data;
 * - on a phone the menu is a drawer and no page scrolls sideways.
 */

import { test, expect } from './fixtures.js';
import { registerByApi } from './accounts.js';
import {
  createListingAwaitingReview,
  deleteListing,
} from './listingFixtures.js';
import { loginPageReturningTo } from './loginReturn.js';
import {
  createModerator,
  moderatorToken,
  signInModerator,
} from './moderatorAccount.js';
import { createCompanyApplication } from './partnerFixtures.js';
import { ADMIN, apiAccessToken } from './secondFactor.js';
import { expectNoHorizontalOverflow } from './selectAssertions.js';

const API_BASE = 'http://localhost:4000/api/v1';
const PHONE = { width: 390, height: 844 };
const SECTIONS = [
  ['Dashboard', ''],
  ['Listings', '/listings'],
  ['Companies', '/companies'],
  ['Reviews', '/reviews'],
  ['Reports', '/reports'],
  ['Decision history', '/history'],
  ['Notifications', '/notifications'],
  ['Account and security', '/account'],
];
// Listings whose reviews other specs hide or answer at the same moment.
const USED_REVIEW_LISTINGS = [37, 39];
const ADMIN_ONLY = ['users', 'admin/audit-logs', 'managers/admin', 'users/1'];

const headers = (token) => ({ headers: { Authorization: `Bearer ${token}` } });

const menuOf = (page) =>
  page.getByRole('navigation', { name: 'Moderator', exact: true });

/** Presses the action, then the same action in the dialog it opens. */
async function decide(page, action, note) {
  await page.getByRole('main').getByRole('button', { name: action }).click();
  const dialog = page.getByRole('dialog');
  if (note) await dialog.getByRole('textbox').fill(note);
  await dialog.getByRole('button', { name: action, exact: true }).click();
  return dialog;
}

test.describe('Moderator Workspace', () => {
  let moderator;

  test.beforeAll(async ({ request }) => {
    moderator = await createModerator(request, 'e2e.moderator');
  });

  test('the menu opens every page, and old admin addresses arrive here', async ({
    page,
  }) => {
    await signInModerator(page, moderator, '/en/moderator');
    await expect(menuOf(page).getByRole('link')).toHaveCount(SECTIONS.length);

    await SECTIONS.reduce(async (previous, [name, path]) => {
      await previous;
      // A queue's name goes on with how much waits in it.
      const link = menuOf(page).getByRole('link', {
        name: new RegExp(`^${name}(, waiting: .+)?$`),
      });
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/en/moderator${path}$`));
      await expect(link).toHaveAttribute('aria-current', 'page');
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    }, Promise.resolve());

    await page.goto('/en/admin/reviews');
    await expect(page).toHaveURL(/\/en\/moderator\/reviews(\?.*)?$/);
    await page.goto('/en/admin/users');
    await expect(
      page.getByRole('heading', { name: 'Access restricted' }),
    ).toBeVisible();
  });

  test('a company is approved, leaves the queue and is in the history', async ({
    page,
    request,
  }) => {
    const company = await createCompanyApplication(request, 'e2e.applicant');
    await signInModerator(page, moderator, '/en/moderator/companies');
    await page.getByRole('link', { name: company.name }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: company.name }),
    ).toBeVisible();
    await decide(page, 'Approve');
    await expect(
      page.getByText('Partner verification approved.'),
    ).toBeVisible();
    await expect(
      page.getByRole('main').getByRole('button', { name: 'Approve' }),
    ).toHaveCount(0);

    await menuOf(page)
      .getByRole('link', { name: /^Companies/ })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: company.name })).toHaveCount(0);

    await menuOf(page).getByRole('link', { name: 'Decision history' }).click();
    const decision = page
      .getByRole('row')
      .filter({ has: page.getByRole('link', { name: company.name }) });
    await expect(decision).toContainText('Approved');
    await expect(decision).toContainText('Mane Moderator');
  });

  test('a listing goes back with a reason; one decided meanwhile is not overwritten', async ({
    page,
    request,
  }) => {
    const title = `E2E moderation ${Date.now()}`;
    const [returned, contested] = await Promise.all([
      createListingAwaitingReview(`${title} A`),
      createListingAwaitingReview(`${title} B`),
    ]);
    try {
      await signInModerator(page, moderator, '/en/moderator/listings');
      await page.goto(
        `/en/moderator/listings?keyword=${encodeURIComponent(title)}`,
      );
      await page.getByRole('link', { name: `${title} A` }).click();
      await expect(page).toHaveURL(
        new RegExp(`/en/moderator/listings/${returned}$`),
      );
      // What can be booked is part of what is reviewed.
      await expect(page.getByText('Standard Room')).toBeVisible();
      await decide(page, 'Return for changes', 'Add photos of the rooms.');
      await expect(
        page.getByText('Listing returned for changes.'),
      ).toBeVisible();
      await expect(
        page.getByText('Add photos of the rooms.').first(),
      ).toBeVisible();

      await page.goto(`/en/moderator/listings/${contested}`);
      await expect(
        page.getByRole('heading', { level: 1, name: `${title} B` }),
      ).toBeVisible();
      const elsewhere = await request.patch(
        `${API_BASE}/listings/admin/${contested}/moderation-status`,
        {
          ...headers(await apiAccessToken(ADMIN)),
          data: { status: 'REJECTED', notes: 'Decided by a colleague.' },
        },
      );
      expect(elsewhere.ok(), await elsewhere.text()).toBe(true);
      const dialog = await decide(page, 'Return for changes', 'My own reason.');
      await expect(dialog.getByText(/status changed elsewhere/)).toBeVisible();
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await expect(
        page.getByText('Decided by a colleague.').first(),
      ).toBeVisible();
      await expect(page.getByText('My own reason.')).toHaveCount(0);
    } finally {
      await Promise.all([returned, contested].map(deleteListing));
    }
  });

  test('a reported review is kept, and its report is closed', async ({
    page,
    request,
  }) => {
    const token = await moderatorToken(moderator);
    const { data: reviews } = await (
      await request.get(
        `${API_BASE}/reviews/admin?moderationStatus=APPROVED&limit=50`,
        headers(token),
      )
    ).json();
    const review = reviews.find(
      ({ report_count: reports, listing_id: listingId }) =>
        reports === 0 && !USED_REVIEW_LISTINGS.includes(listingId),
    );
    const guest = await registerByApi(request, 'e2e.reporter');
    const reported = await request.post(
      `${API_BASE}/reviews/${review.id}/report`,
      {
        ...headers(guest.token),
        data: { reasonCode: 'FAKE', details: 'Reported by a test.' },
      },
    );
    expect(reported.ok(), await reported.text()).toBe(true);

    await signInModerator(page, moderator, '/en/moderator/reports');
    await page.goto(`/en/moderator/reports/${review.id}`);
    await expect(page.getByText('Reported by a test.')).toBeVisible();
    await decide(page, 'Keep the review');
    await expect(
      page.getByText('The review stays published. Its reports are closed.'),
    ).toBeVisible();
    await expect(
      page.getByRole('main').getByRole('button', { name: 'Keep the review' }),
    ).toHaveCount(0);

    const after = await (
      await request.get(
        `${API_BASE}/reviews/admin/${review.id}`,
        headers(token),
      )
    ).json();
    expect(after.data).toMatchObject({
      status: 'APPROVED',
      open_report_count: 0,
    });
  });

  test('the API refuses a moderator what only administrators do', async ({
    request,
  }) => {
    const token = await moderatorToken(moderator);
    const answers = await Promise.all(
      ADMIN_ONLY.map((path) =>
        request.get(`${API_BASE}/${path}`, headers(token)),
      ),
    );
    expect(answers.map((answer) => answer.status())).toEqual(
      ADMIN_ONLY.map(() => 403),
    );
  });

  test('somebody who is no moderator gets neither the pages nor the data', async ({
    page,
    request,
  }) => {
    const guest = await registerByApi(request, 'e2e.guest');
    const answer = await request.get(
      `${API_BASE}/admin/moderation/queues`,
      headers(guest.token),
    );
    expect(answer.status()).toBe(403);

    await page.goto(loginPageReturningTo('/en/moderator'));
    await page.getByLabel('Email').fill(guest.email);
    await page.getByLabel(/^Password/).fill(guest.password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(
      page.getByRole('button', { name: 'Account menu' }),
    ).toBeVisible();
    await page.goto('/en/moderator/companies');
    await expect(
      page.getByRole('heading', { name: 'Access restricted' }),
    ).toBeVisible();
  });

  test('on a phone the menu is a drawer, and no page scrolls sideways', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await signInModerator(page, moderator, '/en/moderator');
    await SECTIONS.reduce(async (previous, [name, path]) => {
      await previous;
      await page.getByRole('button', { name: 'Open menu' }).click();
      const drawer = page.getByRole('dialog');
      await drawer
        .getByRole('link', { name: new RegExp(`^${name}(, waiting: .+)?$`) })
        .click();
      await expect(drawer).toBeHidden();
      await expect(page).toHaveURL(new RegExp(`/en/moderator${path}$`));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }, Promise.resolve());
  });
});
