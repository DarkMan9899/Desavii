/**
 * Phase 1.7 (TD-070) — an open page notices access that was taken away
 * while the session itself stays valid, end to end:
 * - a staff member removed from a company: the next thing they open in the
 *   Employee Workspace is refused by the API, the tab re-checks access at
 *   once and the workspace is replaced by "Access restricted" — also after
 *   going back, so no page fetched under the old access is shown again;
 * - a Manager unassigned from one of two companies, coming back to the tab
 *   later (focus): the company leaves the list without any click;
 * - a Marketing role removed: the next Marketing page is refused.
 * Each test records how long detection took (test annotation
 * `detection-ms`, from the revocation to the narrower screen). Detection is
 * prompt, not instantaneous: it waits for the next request, focus,
 * reconnect or navigation (`useAccessRevalidation.js`).
 *
 * Accounts are disposable sign-ups (removed by the next `db:seed:demo`):
 * the demo hotels partner invites one as staff; the admin promotes others
 * through the real admin API.
 */

import { test, expect, request as playwrightRequest } from './fixtures.js';
import { registerByApi } from './accounts.js';
import {
  PROMOTE_PATHS,
  createAssignedManager,
  createPromotedAccount,
} from './promotedAccounts.js';
import { loginPageReturningTo } from './loginReturn.js';
import { joinAsEmployee, removeFromStaff } from './partnerFixtures.js';
import { ADMIN, apiAccessToken, passSecondFactor } from './secondFactor.js';

const API_BASE = 'http://localhost:4000/api/v1/';
const DEMO_PARTNER = {
  email: 'partner.hotels@example.com',
  password: 'DemoPass!2024',
};
// One past the routine re-check interval (`ROUTINE_MIN_INTERVAL_MS`, 15 s).
const PAST_ROUTINE_INTERVAL = '00:16';

async function api(token) {
  return playwrightRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

async function signIn(page, credentials, workspace) {
  await page.goto(loginPageReturningTo(workspace));
  await page.getByLabel('Email').fill(credentials.email);
  await page.getByLabel(/^Password/).fill(credentials.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await passSecondFactor(page, credentials.email);
  await expect(page).toHaveURL(new RegExp(`${workspace}$`));
}

function recordDetection(startedAt) {
  const detectionMs = Date.now() - startedAt;
  test.info().annotations.push({
    type: 'detection-ms',
    description: String(detectionMs),
  });
  return detectionMs;
}

test.describe('Access taken away during an open session', () => {
  test('a removed staff member is shown "Access restricted" on their next step, and going back shows nothing cached', async ({
    page,
    request,
  }) => {
    const ownerToken = await apiAccessToken(DEMO_PARTNER);
    const ownerApi = await api(ownerToken);
    const [company] = (await (await ownerApi.get('partners/mine')).json()).data;
    await ownerApi.dispose();
    const staff = await registerByApi(request, 'e2e.revoke');
    await joinAsEmployee(request, ownerToken, company.partner_id, staff);

    await signIn(page, staff, '/en/employee');
    await expect(
      page.getByRole('link', { name: 'Bookings', exact: true }),
    ).toBeVisible();

    const startedAt = Date.now();
    await removeFromStaff(request, ownerToken, company.partner_id, staff);

    await page.getByRole('link', { name: 'Bookings', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Access restricted' }),
    ).toBeVisible();
    recordDetection(startedAt);
    await expect(
      page.getByRole('link', { name: 'Bookings', exact: true }),
    ).toHaveCount(0);

    await page.goBack();
    await expect(
      page.getByRole('heading', { name: 'Access restricted' }),
    ).toBeVisible();
  });

  test('a Manager unassigned from a company sees it leave the list when they come back to the tab', async ({
    page,
  }) => {
    const adminApi = await api(await apiAccessToken(ADMIN));
    // The seeded companies come first; the newest are those of other specs.
    const companies = (
      await (await adminApi.get('partners/admin?sort=oldest')).json()
    ).data;
    const [kept, removed] = companies.slice(0, 2);
    const manager = await createAssignedManager(adminApi, [
      kept.id,
      removed.id,
    ]);

    await page.clock.install();
    await signIn(page, manager, '/en/manager/companies');
    const main = page.getByRole('main');
    await expect(main.getByText(removed.display_name)).toBeVisible();

    const startedAt = Date.now();
    expect(
      (
        await adminApi.delete(
          `managers/admin/${manager.userId}/companies/${removed.id}`,
        )
      ).ok(),
    ).toBe(true);
    await page.clock.fastForward(PAST_ROUTINE_INTERVAL);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));

    await expect(main.getByText(removed.display_name)).toHaveCount(0);
    recordDetection(startedAt);
    await expect(main.getByText(kept.display_name)).toBeVisible();
    await adminApi.dispose();
  });

  test('a removed Marketing role is refused on the next Marketing page', async ({
    page,
  }) => {
    const marketer = await createPromotedAccount(PROMOTE_PATHS.MARKETING);
    const adminApi = await api(await apiAccessToken(ADMIN));
    const marketerApi = await api(await apiAccessToken(marketer));
    const marketerId = (await (await marketerApi.get('auth/me')).json()).data
      .user.id;

    await signIn(page, marketer, '/en/marketing');
    const postsLink = page.getByRole('link', { name: 'Blog Posts' });
    await expect(postsLink).toBeVisible();

    const startedAt = Date.now();
    expect(
      (
        await adminApi.post('blog/admin/marketing-role/demote', {
          data: { userId: marketerId },
        })
      ).ok(),
    ).toBe(true);
    await postsLink.click();
    await expect(
      page.getByRole('heading', { name: 'Access restricted' }),
    ).toBeVisible();
    recordDetection(startedAt);
    await Promise.all([adminApi.dispose(), marketerApi.dispose()]);
  });
});
