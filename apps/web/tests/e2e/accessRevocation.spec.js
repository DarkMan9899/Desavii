/**
 * Phase 1.7 (TD-070) — an open page notices access that was taken away
 * while the session itself stays valid, end to end:
 * - a staff member removed from a company: the next thing they open in the
 *   Partner workspace is refused by the API, the tab re-checks access at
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
import { PROMOTE_PATHS, createPromotedAccount } from './promotedAccounts.js';
import { loginPageReturningTo } from './loginReturn.js';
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

/** A fresh sign-up the demo partner invites as an Employee, who accepts. */
async function createStaffMember(ownerApi, partnerId) {
  const anonymous = await api();
  const credentials = await registerByApi(anonymous, 'e2e.revoke');
  const staffApi = await api(credentials.token);
  const invited = await ownerApi.post(
    `partners/${partnerId}/staff/invitations`,
    {
      data: {
        email: credentials.email,
        roleCode: 'BOOKING_MANAGER',
        locale: 'en',
      },
    },
  );
  expect(invited.status()).toBe(201);
  const token = (await invited.json()).data.invite_url.split('/').pop();
  expect(
    (await staffApi.post(`partners/invitations/${token}/accept`)).status(),
  ).toBe(200);
  await Promise.all([anonymous.dispose(), staffApi.dispose()]);
  return credentials;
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
  }) => {
    const ownerApi = await api(await apiAccessToken(DEMO_PARTNER));
    const [company] = (await (await ownerApi.get('partners/mine')).json()).data;
    const staff = await createStaffMember(ownerApi, company.partner_id);

    await signIn(page, staff, '/en/partner');
    await expect(
      page.getByRole('link', { name: 'Bookings', exact: true }),
    ).toBeVisible();

    const roster = (
      await (await ownerApi.get(`partners/${company.partner_id}/staff`)).json()
    ).data;
    const membership = roster.find((row) => row.email === staff.email);
    const startedAt = Date.now();
    expect(
      (
        await ownerApi.delete(
          `partners/${company.partner_id}/staff/${membership.id}`,
        )
      ).status(),
    ).toBe(204);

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
    await ownerApi.dispose();
  });

  test('a Manager unassigned from a company sees it leave the list when they come back to the tab', async ({
    page,
  }) => {
    const adminApi = await api(await apiAccessToken(ADMIN));
    const companies = (await (await adminApi.get('partners/admin')).json())
      .data;
    const [kept, removed] = companies.slice(0, 2);
    const manager = await createPromotedAccount(PROMOTE_PATHS.MANAGER);
    const managerApi = await api(await apiAccessToken(manager));
    const managerId = (await (await managerApi.get('auth/me')).json()).data.user
      .id;
    await [kept, removed].reduce(
      (previous, company) =>
        previous.then(async () => {
          const assigned = await adminApi.post(
            `managers/admin/${managerId}/companies`,
            { data: { partnerId: company.id } },
          );
          expect(assigned.ok()).toBe(true);
        }),
      Promise.resolve(),
    );

    await page.clock.install();
    await signIn(page, manager, '/en/manager/companies');
    const main = page.getByRole('main');
    await expect(main.getByText(removed.display_name)).toBeVisible();

    const startedAt = Date.now();
    expect(
      (
        await adminApi.delete(
          `managers/admin/${managerId}/companies/${removed.id}`,
        )
      ).ok(),
    ).toBe(true);
    await page.clock.fastForward(PAST_ROUTINE_INTERVAL);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));

    await expect(main.getByText(removed.display_name)).toHaveCount(0);
    recordDetection(startedAt);
    await expect(main.getByText(kept.display_name)).toBeVisible();
    await Promise.all([adminApi.dispose(), managerApi.dispose()]);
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
