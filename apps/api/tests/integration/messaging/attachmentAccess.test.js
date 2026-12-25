/**
 * Phase 1.7, TD-077 — private message attachments.
 *
 * An attachment can only be read through
 * `GET /messaging/conversations/:id/attachments/:attachmentId`, by someone
 * who may read that conversation at that moment. The storage path itself has
 * no public address: not for new files, not for files uploaded before this
 * rule, and not through any spelling of the path. Listing photos and the
 * other public folders keep working.
 *
 * Access is taken away the way production takes it away — membership,
 * assignment, role, participation — while the person's token stays valid.
 */

import path from 'node:path';
import { promises as fs } from 'node:fs';
import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import app from '../../../src/app.js';
import {
  getMysqlPool,
  closeMysqlPool,
} from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { createStorageProvider } from '../../../src/infrastructure/storage/createStorageProvider.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import {
  loadDevVendorCompany,
  createPublishedListing,
  openListingConversation,
} from '../helpers/messagingRelationships.js';
import { signIn } from '../helpers/signIn.js';
import { registerAccount } from '../helpers/registerAccount.js';

const PASSWORD = 'Attachment!2024';
const RUN = Date.now();
const UNKNOWN_ID = 2_147_000_000;
const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

const storageRoot = createStorageProvider().rootDir;
let pool;
let company;
let admin;
let owner;
let customer;
let unrelatedCustomer;
let otherCompanyOwner;

async function login(email, password) {
  const res = await signIn(app, { email, password });
  return {
    accessToken: res.body.data.access_token,
    userId: res.body.data.user.id,
  };
}

async function registerUser(label) {
  const email = `attachment-${label}-${RUN}@example.com`;
  await registerAccount(app, {
    email,
    password: PASSWORD,
    firstName: 'Fixture',
    lastName: label,
  });
  return login(email, PASSWORD);
}

const as = (user) => ({ Authorization: `Bearer ${user.accessToken}` });
const api = (urlPath) => `/api/v1/messaging${urlPath}`;

async function idOf(table, code) {
  const [[row]] = await pool.query(`SELECT id FROM ${table} WHERE code = ?`, [
    code,
  ]);
  return row.id;
}

async function addMembership(partnerId, userId, code) {
  await pool.query(
    'INSERT INTO partner_employees (partner_id, user_id, role_id) VALUES (?, ?, ?)',
    [partnerId, userId, await idOf('partner_employee_roles', code)],
  );
}

async function removeMembership(partnerId, userId) {
  await pool.query(
    `UPDATE partner_employees SET deleted_at = CURRENT_TIMESTAMP(3)
     WHERE partner_id = ? AND user_id = ? AND deleted_at IS NULL`,
    [partnerId, userId],
  );
}

async function addGlobalRole(userId, code) {
  await pool.query('INSERT INTO role_user (role_id, user_id) VALUES (?, ?)', [
    await idOf('roles', code),
    userId,
  ]);
}

async function removeGlobalRole(userId, code) {
  await pool.query('DELETE FROM role_user WHERE role_id = ? AND user_id = ?', [
    await idOf('roles', code),
    userId,
  ]);
}

async function createCompany(label, ownerUserId) {
  const approved = await idOf('moderation_statuses', 'APPROVED');
  const [result] = await pool.query(
    `INSERT INTO partners
      (legal_name, display_name, slug, verification_status_id, moderation_status_id, owner_user_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      `${label} LLC`,
      label,
      `attachment-${label.toLowerCase()}-${RUN}`,
      approved,
      approved,
      ownerUserId,
    ],
  );
  await addMembership(result.insertId, ownerUserId, 'OWNER');
  return result.insertId;
}

/** A listing inquiry from the customer to the owner and any extra staff. */
async function openConversation(...staff) {
  const res = await openListingConversation(customer.accessToken, {
    vendorToken: owner.accessToken,
    company,
    participantUserIds: [owner.userId, ...staff.map((user) => user.userId)],
  });
  expect(res.status).toBe(201);
  return res.body.data.id;
}

async function openAs(user, participantUserIds) {
  const res = await request(app)
    .post(api('/conversations'))
    .set(as(user))
    .send({ participantUserIds });
  expect(res.status).toBe(201);
  return res.body.data.id;
}

/** A row as stored before Phase 1.7, which the API no longer creates. */
async function insertContextFreeConversation(creator, other) {
  const [{ insertId }] = await pool.query(
    'INSERT INTO conversations (created_by) VALUES (?)',
    [creator.userId],
  );
  await pool.query(
    'INSERT INTO conversation_participants (conversation_id, user_id) VALUES ?',
    [[creator, other].map((user) => [insertId, user.userId])],
  );
  return insertId;
}

async function upload(user, conversationId) {
  const res = await request(app)
    .post(api(`/conversations/${conversationId}/attachments`))
    .set(as(user))
    .set('Content-Type', 'image/png')
    .send(ONE_PX_PNG);
  expect(res.status).toBe(201);
  return res.body.data;
}

/** @returns {Promise<{conversationId: number, messageId: number, attachmentId: number}>} */
async function sendAttachment(user, conversationId) {
  const attachment = await upload(user, conversationId);
  const res = await request(app)
    .post(api(`/conversations/${conversationId}/messages`))
    .set(as(user))
    .send({ body: `file ${RUN}`, attachmentMediaIds: [attachment.id] });
  expect(res.body.data.attachments).toHaveLength(1);
  return {
    conversationId,
    messageId: res.body.data.id,
    attachmentId: attachment.id,
  };
}

function download(user, { conversationId, attachmentId }) {
  const req = request(app).get(
    api(`/conversations/${conversationId}/attachments/${attachmentId}`),
  );
  return user ? req.set(as(user)) : req;
}

async function expectDownloaded(user, attachment) {
  const res = await download(user, attachment);
  expect(res.status).toBe(200);
  expect(Buffer.compare(res.body, ONE_PX_PNG)).toBe(0);
  return res;
}

async function expectRefused(user, attachment, status) {
  const res = await download(user, attachment);
  expect(res.status).toBe(status);
  expect(res.body.success).toBe(false);
  expect(res.body.data).toBeNull();
}

async function storedUrl(attachmentId) {
  const [[row]] = await pool.query('SELECT url FROM media WHERE id = ?', [
    attachmentId,
  ]);
  return row.url;
}

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  pool = getMysqlPool();

  admin = await login(
    DEV_CREDENTIALS.admin.email,
    DEV_CREDENTIALS.admin.password,
  );
  owner = await login(
    DEV_CREDENTIALS.vendor.email,
    DEV_CREDENTIALS.vendor.password,
  );
  customer = await login(
    DEV_CREDENTIALS.customer.email,
    DEV_CREDENTIALS.customer.password,
  );
  unrelatedCustomer = await registerUser('unrelated');
  otherCompanyOwner = await registerUser('other-owner');
  await createCompany('OtherCompany', otherCompanyOwner.userId);
  company = await loadDevVendorCompany();
}, 120_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('who may download an attachment', () => {
  let attachment;

  beforeAll(async () => {
    attachment = await sendAttachment(customer, await openConversation());
  });

  test('both participants get the exact file, never a cacheable or inline copy', async () => {
    await expectDownloaded(customer, attachment);
    const res = await expectDownloaded(owner, attachment);
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.headers['content-length']).toBe(String(ONE_PX_PNG.length));
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.headers['content-disposition']).toMatch(/^attachment;/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  test('platform support (messaging.view_all) may', async () => {
    await expectDownloaded(admin, attachment);
  });

  test('an anonymous visitor may not', async () => {
    await expectRefused(null, attachment, 401);
  });

  test('an unrelated customer and the owner of another company may not', async () => {
    await expectRefused(unrelatedCustomer, attachment, 404);
    await expectRefused(otherCompanyOwner, attachment, 404);
  });

  test('the attachment cannot be fetched through another conversation the caller belongs to', async () => {
    const otherConversationId = await openConversation();
    await expectRefused(
      customer,
      { ...attachment, conversationId: otherConversationId },
      404,
    );
  });

  test('other media ids and unknown ids are not found, malformed ids are rejected', async () => {
    const [[listingMedia]] = await pool.query(
      "SELECT id FROM media WHERE mediable_type NOT IN ('message', 'conversation') LIMIT 1",
    );
    const ids = [UNKNOWN_ID, ...(listingMedia ? [listingMedia.id] : [])];
    await Promise.all(
      ids.map((attachmentId) =>
        expectRefused(customer, { ...attachment, attachmentId }, 404),
      ),
    );
    await expectRefused(customer, { ...attachment, attachmentId: 'abc' }, 422);
  });

  test('no response names the storage location', async () => {
    const res = await request(app)
      .get(api(`/conversations/${attachment.conversationId}/messages`))
      .set(as(owner));
    const [returned] = res.body.data[0].attachments;
    expect(returned).toMatchObject({
      id: attachment.attachmentId,
      url: api(
        `/conversations/${attachment.conversationId}/attachments/${attachment.attachmentId}`,
      ),
      requires_auth: true,
    });
    expect(res.text).not.toContain('/uploads/');
  });
});

describe('access ends when the right to it ends', () => {
  /** Everything a lost conversation must refuse, not only the file. */
  async function expectConversationLost(user, attachment) {
    const { conversationId } = attachment;
    await expectRefused(user, attachment, 404);
    const [detail, messages, reply, list, search] = await Promise.all([
      request(app)
        .get(api(`/conversations/${conversationId}`))
        .set(as(user)),
      request(app)
        .get(api(`/conversations/${conversationId}/messages`))
        .set(as(user)),
      request(app)
        .post(api(`/conversations/${conversationId}/messages`))
        .set(as(user))
        .send({ body: 'still here?' }),
      request(app).get(api('/conversations')).set(as(user)),
      request(app)
        .get(api('/messages/search'))
        .query({ q: `file ${RUN}` })
        .set(as(user)),
    ]);
    expect([detail.status, messages.status, reply.status]).toEqual([
      404, 404, 404,
    ]);
    expect(list.body.data.map((row) => row.id)).not.toContain(conversationId);
    expect(
      search.body.data.map((message) => message.conversation_id),
    ).not.toContain(conversationId);
    const unread = await request(app)
      .get(api('/conversations/unread-count'))
      .set(as(user));
    expect(Object.values(unread.body.data)).toEqual([0]);
  }

  test('an employee removed from the company loses the file and the conversation; the others keep it', async () => {
    const employee = await registerUser('removed-employee');
    await addMembership(company.partnerId, employee.userId, 'BOOKING_MANAGER');
    const attachment = await sendAttachment(
      customer,
      await openConversation(employee),
    );
    await expectDownloaded(employee, attachment);

    await removeMembership(company.partnerId, employee.userId);
    await expectConversationLost(employee, attachment);
    await expectDownloaded(owner, attachment);
    await expectDownloaded(customer, attachment);

    // Hired again: the same rule, read live, opens it again.
    await addMembership(company.partnerId, employee.userId, 'EDITOR');
    await expectDownloaded(employee, attachment);
  });

  test('a removed employee is not notified about new messages in it, the owner still is', async () => {
    const notificationCount = async (user) => {
      const [[row]] = await pool.query(
        'SELECT COUNT(*) AS count FROM notifications WHERE recipient_user_id = ?',
        [user.userId],
      );
      return row.count;
    };
    const employee = await registerUser('unnotified-employee');
    await addMembership(company.partnerId, employee.userId, 'EDITOR');
    const conversationId = await openConversation(employee);
    await removeMembership(company.partnerId, employee.userId);
    const ownerCountBefore = await notificationCount(owner);
    await sendAttachment(customer, conversationId);
    expect(await notificationCount(owner)).toBe(ownerCountBefore + 1);
    expect(await notificationCount(employee)).toBe(0);
  });

  test('a removed employee who asks the company something as a customer keeps that new conversation', async () => {
    const formerEmployee = await registerUser('returning-customer');
    await addMembership(company.partnerId, formerEmployee.userId, 'EDITOR');
    await removeMembership(company.partnerId, formerEmployee.userId);
    const res = await openListingConversation(formerEmployee.accessToken, {
      vendorToken: owner.accessToken,
      company,
      participantUserIds: [owner.userId],
    });
    const attachment = await sendAttachment(formerEmployee, res.body.data.id);
    await expectDownloaded(formerEmployee, attachment);
  });

  test('a colleague chat is lost to the one who left and kept by the one who stayed', async () => {
    const employee = await registerUser('colleague');
    await addMembership(company.partnerId, employee.userId, 'EDITOR');
    const res = await request(app)
      .post(api('/conversations'))
      .set(as(employee))
      .send({ participantUserIds: [owner.userId] });
    const attachment = await sendAttachment(owner, res.body.data.id);
    await expectDownloaded(employee, attachment);

    await removeMembership(company.partnerId, employee.userId);
    await expectConversationLost(employee, attachment);
    await expectDownloaded(owner, attachment);
  });

  test('an unassigned Manager, and an assigned one whose Manager role was revoked, both lose it', async () => {
    const unassigned = await registerUser('unassigned-manager');
    const demoted = await registerUser('demoted-manager');
    await addGlobalRole(unassigned.userId, 'MANAGER');
    await addGlobalRole(demoted.userId, 'MANAGER');
    await Promise.all(
      [unassigned, demoted].map((manager) =>
        request(app)
          .post(`/api/v1/managers/admin/${manager.userId}/companies`)
          .set(as(admin))
          .send({ partnerId: company.partnerId })
          .expect((res) => expect(res.status).toBeLessThan(300)),
      ),
    );
    const attachment = await sendAttachment(
      customer,
      await openConversation(unassigned, demoted),
    );
    await expectDownloaded(unassigned, attachment);
    await expectDownloaded(demoted, attachment);

    await request(app)
      .delete(
        `/api/v1/managers/admin/${unassigned.userId}/companies/${company.partnerId}`,
      )
      .set(as(admin))
      .expect((res) => expect(res.status).toBeLessThan(300));
    await removeGlobalRole(demoted.userId, 'MANAGER');
    await expectConversationLost(unassigned, attachment);
    await expectConversationLost(demoted, attachment);
  });

  test('a participant marked as having left loses it', async () => {
    const attachment = await sendAttachment(customer, await openConversation());
    await pool.query(
      `UPDATE conversation_participants SET left_at = CURRENT_TIMESTAMP(3)
       WHERE conversation_id = ? AND user_id = ?`,
      [attachment.conversationId, customer.userId],
    );
    await expectRefused(customer, attachment, 404);
    await expectDownloaded(owner, attachment);
  });

  test('a revoked Support role stops reading other conversations and the ones Support opened', async () => {
    const agent = await registerUser('support-agent');
    await addGlobalRole(agent.userId, 'SUPPORT');
    const watched = await sendAttachment(customer, await openConversation());
    const opened = await request(app)
      .post(api('/conversations'))
      .set(as(agent))
      .send({ participantUserIds: [unrelatedCustomer.userId] });
    const own = await sendAttachment(unrelatedCustomer, opened.body.data.id);
    await expectDownloaded(agent, watched);
    await expectDownloaded(agent, own);

    await removeGlobalRole(agent.userId, 'SUPPORT');
    await expectRefused(agent, watched, 404);
    await expectConversationLost(agent, own);
    await expectDownloaded(unrelatedCustomer, own);
  });

  test('a revoked Support role also loses threads with company staff and those a colleague added them to', async () => {
    const agent = await registerUser('support-colleague');
    await addGlobalRole(agent.userId, 'SUPPORT');
    const [withStaff, addedByColleague] = await Promise.all([
      openAs(agent, [owner.userId]),
      openAs(admin, [agent.userId, unrelatedCustomer.userId]),
    ]);
    const staffFile = await sendAttachment(owner, withStaff);
    const colleagueFile = await sendAttachment(
      unrelatedCustomer,
      addedByColleague,
    );
    await expectDownloaded(agent, staffFile);
    await expectDownloaded(agent, colleagueFile);

    await removeGlobalRole(agent.userId, 'SUPPORT');
    await expectConversationLost(agent, staffFile);
    await expectConversationLost(agent, colleagueFile);
    await expectDownloaded(owner, staffFile);
    await expectDownloaded(unrelatedCustomer, colleagueFile);
  });

  test('a customer keeps threads from before contexts existed, with a company or with Support', async () => {
    const [withCompany, withSupport] = await Promise.all([
      insertContextFreeConversation(customer, owner),
      insertContextFreeConversation(customer, admin),
    ]);
    const files = [
      await sendAttachment(customer, withCompany),
      await sendAttachment(customer, withSupport),
    ];
    await Promise.all(files.map((file) => expectDownloaded(customer, file)));
    await expectDownloaded(owner, files[0]);
    const list = await request(app)
      .get(api('/conversations'))
      .set(as(customer));
    const listedIds = list.body.data.map((conversation) => conversation.id);
    expect(listedIds).toEqual(
      expect.arrayContaining([withCompany, withSupport]),
    );
  });
});

describe('files without a readable message', () => {
  test('an upload that is not sent yet belongs to its uploader alone', async () => {
    const conversationId = await openConversation();
    const { id: attachmentId } = await upload(customer, conversationId);
    await expectDownloaded(customer, { conversationId, attachmentId });
    await expectRefused(owner, { conversationId, attachmentId }, 404);
    await expectRefused(admin, { conversationId, attachmentId }, 404);
  });

  test('deleting the message ends access to its attachment for everyone', async () => {
    const attachment = await sendAttachment(customer, await openConversation());
    await request(app)
      .delete(
        api(
          `/conversations/${attachment.conversationId}/messages/${attachment.messageId}`,
        ),
      )
      .set(as(customer))
      .expect(204);
    await Promise.all(
      [customer, owner, admin].map((user) =>
        expectRefused(user, attachment, 404),
      ),
    );
  });

  test('a file missing from storage is a clean not found', async () => {
    const attachment = await sendAttachment(customer, await openConversation());
    await pool.query('UPDATE media SET url = ? WHERE id = ?', [
      `/uploads/messaging/${attachment.conversationId}/gone.png`,
      attachment.attachmentId,
    ]);
    await expectRefused(customer, attachment, 404);
  });
});

describe('the storage path is not a way around the check', () => {
  /** Spellings that name the same file on a case-insensitive Windows disk. */
  function spellings(url) {
    const inside = url.slice('/uploads/messaging/'.length);
    return [
      url,
      `/uploads/MESSAGING/${inside}`,
      `/UPLOADS/messaging/${inside}`,
      `/uploads//messaging/${inside}`,
      `/uploads/./messaging/${inside}`,
      `/uploads/%6dessaging/${inside}`,
      `/uploads/messaging%2F${inside}`,
      `/uploads/messaging%5C${inside}`,
      `/uploads/messaging./${inside}`,
      `/uploads/messaging%20/${inside}`,
      `/uploads/MESSAG~1/${inside}`,
      `/uploads/listings/../messaging/${inside}`,
      `/uploads/listings/..%2Fmessaging/${inside}`,
      `/uploads/listings/..%5Cmessaging%5C${inside}`,
      `/uploads/listings/%2e%2e/messaging/${inside}`,
      `/api/v1${url}`,
    ];
  }

  async function expectUnreachable(url) {
    const responses = await Promise.all(
      spellings(url).flatMap((spelling) => [
        request(app).get(spelling),
        request(app).get(spelling).set(as(customer)),
      ]),
    );
    responses.forEach((res) => {
      expect([400, 401, 403, 404]).toContain(res.status);
      expect(res.headers['content-type']).toMatch(/json/);
    });
  }

  test('a new attachment has no public address, signed in or not', async () => {
    const { attachmentId } = await sendAttachment(
      customer,
      await openConversation(),
    );
    const url = await storedUrl(attachmentId);
    expect(url).toMatch(/^\/uploads\/messaging\//);
    await fs.access(path.join(storageRoot, url.slice('/uploads/'.length)));
    await expectUnreachable(url);
  });

  test('a file uploaded before this rule is closed at its old address and still opens for its participants', async () => {
    const attachment = await sendAttachment(customer, await openConversation());
    // The name the platform used to give: upload time and uploader id.
    const legacyKey = `messaging/${attachment.conversationId}/${RUN}-${customer.userId}.png`;
    await fs.writeFile(path.join(storageRoot, legacyKey), ONE_PX_PNG);
    await pool.query('UPDATE media SET url = ? WHERE id = ?', [
      `/uploads/${legacyKey}`,
      attachment.attachmentId,
    ]);
    await expectUnreachable(`/uploads/${legacyKey}`);
    await expectDownloaded(owner, attachment);
    await expectRefused(unrelatedCustomer, attachment, 404);
  });

  test('a listing photo stays public', async () => {
    const listingId = await createPublishedListing(owner.accessToken, company);
    const res = await request(app)
      .post(`/api/v1/listings/${listingId}/media`)
      .set(as(owner))
      .set('Content-Type', 'image/png')
      .send(ONE_PX_PNG);
    expect(res.status).toBe(201);
    const photo = await request(app).get(res.body.data.url);
    expect(photo.status).toBe(200);
    expect(photo.headers['content-type']).toMatch(/^image\//);
  });
});
