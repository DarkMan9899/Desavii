/**
 * Phase 1.7 (TD-077) — private message attachments, end to end:
 * - the people in a conversation see, open and download its files, and the
 *   page never links to a storage address;
 * - someone who is not signed in, another customer and another company are
 *   refused, both on the file's address and on the conversation page;
 * - a staff member removed from the company can no longer open the file;
 * - the storage folder of attachments has no public address, while public
 *   listing photos keep working.
 *
 * The real storage names (new and old) are covered against the server in
 * `apps/api/tests/integration/messaging/attachmentAccess.test.js`.
 *
 * Accounts are disposable sign-ups (removed by the next `db:seed:demo`).
 */

import { test, expect, request as playwrightRequest } from './fixtures.js';
import { registerByApi } from './accounts.js';
import { loginPageReturningTo } from './loginReturn.js';
import { apiAccessToken } from './secondFactor.js';

const API_ORIGIN = 'http://localhost:4000';
const API_BASE = `${API_ORIGIN}/api/v1/`;
const DEMO_PASSWORD = 'DemoPass!2024';
const DEMO_PARTNER = {
  email: 'partner.hotels@example.com',
  password: DEMO_PASSWORD,
};
const OTHER_COMPANY = {
  email: 'partner.tours@example.com',
  password: DEMO_PASSWORD,
};
const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

async function api(token) {
  return playwrightRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

/** A fresh sign-up: its credentials, id and an API context signed in as it. */
async function register(label) {
  const anonymous = await api();
  const account = await registerByApi(anonymous, 'e2e.attachment', {
    lastName: label,
  });
  await anonymous.dispose();
  return { ...account, api: await api(account.token) };
}

async function joinAsStaff(ownerApi, partnerId, person) {
  const invited = await ownerApi.post(
    `partners/${partnerId}/staff/invitations`,
    {
      data: { email: person.email, roleCode: 'BOOKING_MANAGER', locale: 'en' },
    },
  );
  expect(invited.status()).toBe(201);
  const token = (await invited.json()).data.invite_url.split('/').pop();
  const accepted = await person.api.post(
    `partners/invitations/${token}/accept`,
  );
  expect(accepted.status()).toBe(200);
}

async function removeFromStaff(ownerApi, partnerId, person) {
  const roster = (
    await (await ownerApi.get(`partners/${partnerId}/staff`)).json()
  ).data;
  const membership = roster.find((row) => row.email === person.email);
  const removed = await ownerApi.delete(
    `partners/${partnerId}/staff/${membership.id}`,
  );
  expect(removed.status()).toBe(204);
}

async function signIn(page, credentials, workspace) {
  await page.goto(loginPageReturningTo(workspace));
  await page.getByLabel('Email').fill(credentials.email);
  await page.getByLabel(/^Password/).fill(credentials.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(new RegExp(`${workspace}$`));
}

/**
 * A customer asks a company about a listing, with one of its staff in the
 * conversation, and sends a photo.
 */
async function conversationWithPhoto() {
  const ownerApi = await api(await apiAccessToken(DEMO_PARTNER));
  const [company] = (await (await ownerApi.get('partners/mine')).json()).data;
  const partnerId = company.partner_id;
  const [listing] = (
    await (
      await ownerApi.get(`listings?partnerId=${partnerId}&status=PUBLISHED`)
    ).json()
  ).data;
  const [customer, staff] = await Promise.all([
    register('customer'),
    register('staff'),
  ]);
  await joinAsStaff(ownerApi, partnerId, staff);

  const opened = await customer.api.post('messaging/conversations', {
    data: {
      participantUserIds: [staff.userId],
      contextType: 'listing',
      contextId: listing.id,
    },
  });
  expect(opened.ok()).toBe(true);
  const conversationId = (await opened.json()).data.id;
  const uploaded = await customer.api.post(
    `messaging/conversations/${conversationId}/attachments`,
    { headers: { 'Content-Type': 'image/png' }, data: ONE_PX_PNG },
  );
  expect(uploaded.status()).toBe(201);
  const attachment = (await uploaded.json()).data;
  const sent = await customer.api.post(
    `messaging/conversations/${conversationId}/messages`,
    { data: { body: 'Photo', attachmentMediaIds: [attachment.id] } },
  );
  expect(sent.status()).toBe(201);
  return {
    ownerApi,
    partnerId,
    customer,
    staff,
    conversationId,
    fileUrl: `${API_ORIGIN}${attachment.url}`,
  };
}

test.describe('Private message attachments', () => {
  test('both sides see and open the photo; the page never uses a storage address', async ({
    page,
    browser,
  }) => {
    const { customer, staff, conversationId, fileUrl } =
      await conversationWithPhoto();
    const staffPage = await (await browser.newContext()).newPage();
    const storageRequests = [];
    page.on('request', (req) => {
      if (req.url().includes('/uploads/messaging')) {
        storageRequests.push(req.url());
      }
    });

    const people = [
      [page, customer, '/en/account'],
      [staffPage, staff, '/en/partner'],
    ];
    await Promise.all(
      people.map(async ([tab, person, workspace]) => {
        await signIn(tab, person, workspace);
        const fileResponse = tab.waitForResponse(fileUrl);
        await tab.goto(`${workspace}/messages/${conversationId}`);
        expect((await fileResponse).status()).toBe(200);
        const photo = tab.getByAltText('Attachment');
        await expect(photo).toBeVisible();
        await expect(photo).toHaveAttribute('src', /^blob:/);
        await expect
          .poll(() => photo.evaluate((img) => img.naturalWidth))
          .toBeGreaterThan(0);
        const opened = tab.waitForEvent('popup');
        await photo.click();
        expect((await opened).url()).toMatch(/^blob:/);
      }),
    );
    expect(storageRequests).toEqual([]);
    await staffPage.context().close();
  });

  test('anonymous visitors, other customers and other companies are refused', async ({
    page,
  }) => {
    const { conversationId, fileUrl } = await conversationWithPhoto();
    const stranger = await register('stranger');
    const [anonymous, otherCompany] = await Promise.all([
      api(),
      api(await apiAccessToken(OTHER_COMPANY)),
    ]);

    expect((await anonymous.get(fileUrl)).status()).toBe(401);
    expect((await stranger.api.get(fileUrl)).status()).toBe(404);
    expect((await otherCompany.get(fileUrl)).status()).toBe(404);

    // Typed straight into the address bar, signed out and signed in.
    expect((await page.goto(fileUrl)).status()).toBe(401);
    await signIn(page, stranger, '/en/account');
    expect((await page.goto(fileUrl)).status()).toBe(401);
    await page.goto(`/en/account/messages/${conversationId}`);
    await expect(
      page.getByText("Couldn't load this conversation").first(),
    ).toBeVisible();
    await expect(page.getByAltText('Attachment')).toHaveCount(0);
  });

  test('a removed staff member can no longer open the photo', async ({
    page,
  }) => {
    const { ownerApi, partnerId, staff, conversationId, fileUrl } =
      await conversationWithPhoto();
    await signIn(page, staff, '/en/partner');
    await page.goto(`/en/partner/messages/${conversationId}`);
    await expect(page.getByAltText('Attachment')).toBeVisible();
    expect((await staff.api.get(fileUrl)).status()).toBe(200);

    await removeFromStaff(ownerApi, partnerId, staff);

    // The same, still valid, sign-in is refused at once …
    expect((await staff.api.get(fileUrl)).status()).toBe(404);
    // … and neither workspace shows the conversation or its photo again.
    await page.reload();
    await expect(
      page.getByRole('heading', { name: 'Access restricted' }),
    ).toBeVisible();
    await page.goto(`/en/account/messages/${conversationId}`);
    await expect(
      page.getByText("Couldn't load this conversation").first(),
    ).toBeVisible();
    await expect(page.getByAltText('Attachment')).toHaveCount(0);
  });

  test('attachments have no public folder; listing photos stay public', async ({
    page,
    request,
  }) => {
    const ownerApi = await api(await apiAccessToken(DEMO_PARTNER));
    const [company] = (await (await ownerApi.get('partners/mine')).json()).data;
    const [listing] = (
      await (
        await ownerApi.get(
          `listings?partnerId=${company.partner_id}&status=PUBLISHED`,
        )
      ).json()
    ).data;
    const uploaded = await ownerApi.post(`listings/${listing.id}/media`, {
      headers: { 'Content-Type': 'image/png' },
      data: ONE_PX_PNG,
    });
    expect(uploaded.status()).toBe(201);
    const media = (await uploaded.json()).data;
    const publicUrl = new URL(media.url, API_ORIGIN).href;

    expect((await request.get(publicUrl)).status()).toBe(200);
    expect((await page.goto(publicUrl)).status()).toBe(200);
    expect(
      (await page.goto(`${API_ORIGIN}/uploads/messaging/1/1.png`)).status(),
    ).toBe(404);
    await ownerApi.delete(`listings/${listing.id}/media/${media.id}`);
  });
});
