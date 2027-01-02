/**
 * P1.4 (Master Roadmap) — staff roster, invite-by-email, accept, role
 * changes, and revocation for an already-APPROVED partner. Against the
 * real HTTP API/database, every partner created fresh via the real P1.2
 * onboarding flow (create -> submit -> admin approves).
 */

import {
  describe,
  test,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
} from '@jest/globals';
import request from 'supertest';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import app from '../../../src/app.js';
import {
  getMysqlPool,
  closeMysqlPool,
} from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import { signIn } from '../helpers/signIn.js';
import { registerAccount } from '../helpers/registerAccount.js';

let admin;
let pool;

async function login(email, password) {
  const res = await signIn(app, { email, password });
  return {
    accessToken: res.body.data.access_token,
    userId: res.body.data.user.id,
  };
}

async function registerUser(label) {
  const email = `staff-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const res = await registerAccount(app, {
    email,
    password: 'StaffFixture!2024',
    firstName: 'Staff',
    lastName: label,
  });
  return {
    accessToken: res.body.data.access_token,
    userId: res.body.data.user.id,
    email,
  };
}

async function createApprovedPartner(owner, displayName) {
  const createRes = await request(app)
    .post('/api/v1/partners/applications')
    .set('Authorization', `Bearer ${owner.accessToken}`)
    .send({
      displayName,
      legalName: `${displayName} LLC`,
      email: 'contact@example.com',
      phone: '+37400000099',
    });
  const partnerId = createRes.body.data.id;
  await request(app)
    .post(`/api/v1/partners/applications/${partnerId}/submit`)
    .set('Authorization', `Bearer ${owner.accessToken}`);
  await request(app)
    .patch(`/api/v1/partners/admin/${partnerId}/verification-status`)
    .set('Authorization', `Bearer ${admin.accessToken}`)
    .send({ status: 'APPROVED' });
  return partnerId;
}

async function addStaff(partnerId, userId, roleCode) {
  await pool.query(
    `INSERT INTO partner_employees (partner_id, user_id, role_id, created_by, updated_by)
     VALUES (?, ?, (SELECT id FROM partner_employee_roles WHERE code = ?), ?, ?)`,
    [partnerId, userId, roleCode, userId, userId],
  );
}

/** Extracts the raw invite token out of `invite_url` — the same way a real invitee would from the email link. */
function tokenFromInviteUrl(inviteUrl) {
  return inviteUrl.split('/').pop();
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
}, 60_000);

beforeEach(async () => {
  await resetRateLimits();
});

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('Partner staff management (P1.4)', () => {
  test('the owner can invite, the invitee accepts, and both then see each other on the roster', async () => {
    const owner = await registerUser('happyowner');
    const invitee = await registerUser('happyinvitee');
    const partnerId = await createApprovedPartner(owner, 'Dilijan Adventures');

    const inviteRes = await request(app)
      .post(`/api/v1/partners/${partnerId}/staff/invitations`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      // Phase 1.4 (D24 owner decision): an Owner invites a Manager or an
      // Employee (stored as BOOKING_MANAGER); EDITOR is no longer offered.
      .send({
        email: invitee.email,
        roleCode: 'BOOKING_MANAGER',
        locale: 'en',
      });
    expect(inviteRes.status).toBe(201);
    expect(inviteRes.body.data.role).toBe('BOOKING_MANAGER');
    expect(inviteRes.body.data.invite_url).toEqual(
      expect.stringContaining('/partner/invitations/'),
    );
    expect(inviteRes.body.data.is_email_sent).toBe(true);

    const token = tokenFromInviteUrl(inviteRes.body.data.invite_url);

    // Unauthenticated preview — no auth header at all.
    const previewRes = await request(app).get(
      `/api/v1/partners/invitations/${token}`,
    );
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.partner_name).toBe('Dilijan Adventures');
    expect(previewRes.body.data.role).toBe('BOOKING_MANAGER');
    expect(previewRes.body.data.role_name).toBe('Booking Manager');

    const acceptRes = await request(app)
      .post(`/api/v1/partners/invitations/${token}/accept`)
      .set('Authorization', `Bearer ${invitee.accessToken}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.role).toBe('BOOKING_MANAGER');
    expect(acceptRes.body.data.email).toBe(invitee.email);
    expect(acceptRes.body.data.partner_id).toBe(partnerId);

    const staffRes = await request(app)
      .get(`/api/v1/partners/${partnerId}/staff`)
      .set('Authorization', `Bearer ${invitee.accessToken}`);
    expect(staffRes.status).toBe(200);
    const emails = staffRes.body.data.map((row) => row.email);
    expect(emails).toEqual(
      expect.arrayContaining([owner.email, invitee.email]),
    );

    // The invitation no longer shows up as pending.
    const invitationsRes = await request(app)
      .get(`/api/v1/partners/${partnerId}/staff/invitations`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(invitationsRes.body.data).toHaveLength(0);
  });

  test('accepting with a different signed-in email is rejected (403), and the invitation stays pending', async () => {
    const owner = await registerUser('mismatchowner');
    const invitee = await registerUser('mismatchinvitee');
    const stranger = await registerUser('mismatchstranger');
    const partnerId = await createApprovedPartner(owner, 'Sevan Kayaks');

    const inviteRes = await request(app)
      .post(`/api/v1/partners/${partnerId}/staff/invitations`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        email: invitee.email,
        roleCode: 'BOOKING_MANAGER',
        locale: 'en',
      });
    const token = tokenFromInviteUrl(inviteRes.body.data.invite_url);

    const acceptRes = await request(app)
      .post(`/api/v1/partners/invitations/${token}/accept`)
      .set('Authorization', `Bearer ${stranger.accessToken}`);
    expect(acceptRes.status).toBe(403);

    // Still acceptable by the real invitee afterwards.
    const realAcceptRes = await request(app)
      .post(`/api/v1/partners/invitations/${token}/accept`)
      .set('Authorization', `Bearer ${invitee.accessToken}`);
    expect(realAcceptRes.status).toBe(200);
  });

  test('an EDITOR can see the roster but cannot invite/change roles/remove (403)', async () => {
    const owner = await registerUser('editorowner');
    const editor = await registerUser('editoreditor');
    const target = await registerUser('editortarget');
    const partnerId = await createApprovedPartner(owner, 'Editor Staff Co');
    await addStaff(partnerId, editor.userId, 'EDITOR');
    await addStaff(partnerId, target.userId, 'ANALYTICS_VIEWER');

    const listRes = await request(app)
      .get(`/api/v1/partners/${partnerId}/staff`)
      .set('Authorization', `Bearer ${editor.accessToken}`);
    expect(listRes.status).toBe(200);

    const inviteRes = await request(app)
      .post(`/api/v1/partners/${partnerId}/staff/invitations`)
      .set('Authorization', `Bearer ${editor.accessToken}`)
      .send({
        email: 'nobody@example.com',
        roleCode: 'BOOKING_MANAGER',
        locale: 'en',
      });
    expect(inviteRes.status).toBe(403);

    const [[targetRow]] = await pool.query(
      'SELECT id FROM partner_employees WHERE partner_id = ? AND user_id = ?',
      [partnerId, target.userId],
    );
    const roleChangeRes = await request(app)
      .patch(`/api/v1/partners/${partnerId}/staff/${targetRow.id}`)
      .set('Authorization', `Bearer ${editor.accessToken}`)
      .send({ roleCode: 'MANAGER' });
    expect(roleChangeRes.status).toBe(403);

    const removeRes = await request(app)
      .delete(`/api/v1/partners/${partnerId}/staff/${targetRow.id}`)
      .set('Authorization', `Bearer ${editor.accessToken}`);
    expect(removeRes.status).toBe(403);
  });

  // Phase 1.4 (D24): staff/membership management is Owner-only — a
  // Manager is refused (it used to be allowed) and the Owner keeps every
  // operation, including the removed member genuinely losing access.
  test('a MANAGER cannot change a peer role or remove them (403); the target is untouched', async () => {
    const owner = await registerUser('managerowner');
    const manager = await registerUser('managermanager');
    const target = await registerUser('managertarget');
    const partnerId = await createApprovedPartner(owner, 'Manager Staff Co');
    await addStaff(partnerId, manager.userId, 'MANAGER');
    await addStaff(partnerId, target.userId, 'BOOKING_MANAGER');

    const [[targetRow]] = await pool.query(
      'SELECT id FROM partner_employees WHERE partner_id = ? AND user_id = ?',
      [partnerId, target.userId],
    );

    const roleChangeRes = await request(app)
      .patch(`/api/v1/partners/${partnerId}/staff/${targetRow.id}`)
      .set('Authorization', `Bearer ${manager.accessToken}`)
      .send({ roleCode: 'MANAGER' });
    expect(roleChangeRes.status).toBe(403);

    const removeRes = await request(app)
      .delete(`/api/v1/partners/${partnerId}/staff/${targetRow.id}`)
      .set('Authorization', `Bearer ${manager.accessToken}`);
    expect(removeRes.status).toBe(403);

    const inviteRes = await request(app)
      .post(`/api/v1/partners/${partnerId}/staff/invitations`)
      .set('Authorization', `Bearer ${manager.accessToken}`)
      .send({
        email: 'manager-invite@example.com',
        roleCode: 'BOOKING_MANAGER',
        locale: 'en',
      });
    expect(inviteRes.status).toBe(403);

    const [[unchanged]] = await pool.query(
      `SELECT per.code, pe.deleted_at FROM partner_employees pe
       JOIN partner_employee_roles per ON per.id = pe.role_id WHERE pe.id = ?`,
      [targetRow.id],
    );
    expect(unchanged.code).toBe('BOOKING_MANAGER');
    expect(unchanged.deleted_at).toBeNull();
  });

  test('the OWNER can change a member role and remove them; a removed employee genuinely loses access', async () => {
    const owner = await registerUser('staffowner');
    const target = await registerUser('stafftarget');
    const partnerId = await createApprovedPartner(owner, 'Owner Staff Co');
    await addStaff(partnerId, target.userId, 'EDITOR');

    const [[targetRow]] = await pool.query(
      'SELECT id FROM partner_employees WHERE partner_id = ? AND user_id = ?',
      [partnerId, target.userId],
    );

    const roleChangeRes = await request(app)
      .patch(`/api/v1/partners/${partnerId}/staff/${targetRow.id}`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ roleCode: 'BOOKING_MANAGER' });
    expect(roleChangeRes.status).toBe(200);
    expect(roleChangeRes.body.data.role).toBe('BOOKING_MANAGER');

    const removeRes = await request(app)
      .delete(`/api/v1/partners/${partnerId}/staff/${targetRow.id}`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(removeRes.status).toBe(204);

    // Revoked user genuinely loses access — the profile endpoint (any
    // active member's read gate) now 403s them.
    const profileRes = await request(app)
      .get(`/api/v1/partners/${partnerId}/profile`)
      .set('Authorization', `Bearer ${target.accessToken}`);
    expect(profileRes.status).toBe(404);

    // And they no longer appear on the active roster.
    const staffRes = await request(app)
      .get(`/api/v1/partners/${partnerId}/staff`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(staffRes.body.data.some((row) => row.email === target.email)).toBe(
      false,
    );
  });

  // Phase 1.4 (D24): only the Owner holds MANAGE_STAFF, so the Owner is the
  // actor that proves the OWNER row itself is protected.
  test('the OWNER row can never be role-changed or removed via this endpoint (403)', async () => {
    const owner = await registerUser('ownerprotectowner');
    const partnerId = await createApprovedPartner(owner, 'Owner Protect Co');

    const [[ownerRow]] = await pool.query(
      "SELECT pe.id FROM partner_employees pe JOIN partner_employee_roles per ON per.id = pe.role_id WHERE pe.partner_id = ? AND per.code = 'OWNER'",
      [partnerId],
    );

    const roleChangeRes = await request(app)
      .patch(`/api/v1/partners/${partnerId}/staff/${ownerRow.id}`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ roleCode: 'MANAGER' });
    expect(roleChangeRes.status).toBe(403);

    const removeRes = await request(app)
      .delete(`/api/v1/partners/${partnerId}/staff/${ownerRow.id}`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(removeRes.status).toBe(403);
  });

  test("a stranger cannot manage another partner's staff, and cross-partner ids never resolve (404, like missing ones)", async () => {
    const ownerA = await registerUser('crossownerA');
    const ownerB = await registerUser('crossownerB');
    const partnerA = await createApprovedPartner(ownerA, 'Partner A Co');
    const partnerB = await createApprovedPartner(ownerB, 'Partner B Co');

    const inviteRes = await request(app)
      .post(`/api/v1/partners/${partnerB}/staff/invitations`)
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .send({
        email: 'x@example.com',
        roleCode: 'BOOKING_MANAGER',
        locale: 'en',
      });
    expect(inviteRes.status).toBe(404);

    // B's own invitation id, requested through A's partnerId in the URL,
    // must not be reachable at all.
    const bInviteRes = await request(app)
      .post(`/api/v1/partners/${partnerB}/staff/invitations`)
      .set('Authorization', `Bearer ${ownerB.accessToken}`)
      .send({
        email: 'y@example.com',
        roleCode: 'BOOKING_MANAGER',
        locale: 'en',
      });
    const bInvitationId = bInviteRes.body.data.id;

    const crossRevokeRes = await request(app)
      .delete(`/api/v1/partners/${partnerA}/staff/invitations/${bInvitationId}`)
      .set('Authorization', `Bearer ${ownerA.accessToken}`);
    expect(crossRevokeRes.status).toBe(404);
  });

  test('inviting the same email twice supersedes the first invitation (old token stops working)', async () => {
    const owner = await registerUser('resendowner');
    const invitee = await registerUser('resendinvitee');
    const partnerId = await createApprovedPartner(owner, 'Resend Co');

    const firstInviteRes = await request(app)
      .post(`/api/v1/partners/${partnerId}/staff/invitations`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        email: invitee.email,
        roleCode: 'BOOKING_MANAGER',
        locale: 'en',
      });
    const firstToken = tokenFromInviteUrl(firstInviteRes.body.data.invite_url);

    const secondInviteRes = await request(app)
      .post(`/api/v1/partners/${partnerId}/staff/invitations`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ email: invitee.email, roleCode: 'MANAGER', locale: 'en' });
    expect(secondInviteRes.status).toBe(201);

    const staleAcceptRes = await request(app)
      .post(`/api/v1/partners/invitations/${firstToken}/accept`)
      .set('Authorization', `Bearer ${invitee.accessToken}`);
    expect(staleAcceptRes.status).toBe(404);

    const secondToken = tokenFromInviteUrl(
      secondInviteRes.body.data.invite_url,
    );
    const freshAcceptRes = await request(app)
      .post(`/api/v1/partners/invitations/${secondToken}/accept`)
      .set('Authorization', `Bearer ${invitee.accessToken}`);
    expect(freshAcceptRes.status).toBe(200);
    expect(freshAcceptRes.body.data.role).toBe('MANAGER');
  });

  describe('somebody who works in the company already', () => {
    const invite = (owner, partnerId, email) =>
      request(app)
        .post(`/api/v1/partners/${partnerId}/staff/invitations`)
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .send({ email, roleCode: 'BOOKING_MANAGER', locale: 'en' });
    const accept = (person, inviteUrl) =>
      request(app)
        .post(
          `/api/v1/partners/invitations/${tokenFromInviteUrl(inviteUrl)}/accept`,
        )
        .set('Authorization', `Bearer ${person.accessToken}`);
    const openInvitations = async (partnerId) => {
      const [[{ total }]] = await pool.query(
        `SELECT COUNT(*) AS total FROM partner_employee_invitations
         WHERE partner_id = ? AND accepted_at IS NULL AND revoked_at IS NULL`,
        [partnerId],
      );
      return total;
    };

    test('is not invited again: neither the owner nor an employee, however the address is written', async () => {
      const owner = await registerUser('memberowner');
      const employee = await registerUser('memberemployee');
      const partnerId = await createApprovedPartner(owner, 'Members Co');
      await addStaff(partnerId, employee.userId, 'BOOKING_MANAGER');

      for (const email of [
        owner.email,
        employee.email,
        employee.email.toUpperCase(),
        ` ${employee.email} `,
      ]) {
        // eslint-disable-next-line no-await-in-loop -- one address at a time
        const res = await invite(owner, partnerId, email);
        expect(res.status).toBe(409);
        expect(res.body.error.code).toBe('ALREADY_STAFF_MEMBER');
      }
      expect(await openInvitations(partnerId)).toBe(0);

      // In another company they are a stranger.
      const other = await createApprovedPartner(owner, 'Members Other Co');
      expect((await invite(owner, other, employee.email)).status).toBe(201);
    });

    test('can be invited again after leaving', async () => {
      const owner = await registerUser('leftowner');
      const former = await registerUser('leftemployee');
      const partnerId = await createApprovedPartner(owner, 'Former Co');
      await addStaff(partnerId, former.userId, 'BOOKING_MANAGER');
      await pool.query(
        'UPDATE partner_employees SET deleted_at = NOW(3) WHERE partner_id = ? AND user_id = ?',
        [partnerId, former.userId],
      );
      const res = await invite(owner, partnerId, former.email);
      expect(res.status).toBe(201);
      expect((await accept(former, res.body.data.invite_url)).status).toBe(200);
    });

    test('is left with no second invitation when they accept at the moment of another', async () => {
      const owner = await registerUser('raceowner');
      const partnerId = await createApprovedPartner(owner, 'Race Co');
      for (let round = 0; round < 5; round += 1) {
        /* eslint-disable no-await-in-loop -- each round needs its own person */
        const person = await registerUser(`race${round}`);
        const first = await invite(owner, partnerId, person.email);
        const [second, accepted] = await Promise.all([
          invite(owner, partnerId, person.email),
          accept(person, first.body.data.invite_url),
        ]);
        /* eslint-enable no-await-in-loop */
        // Either they joined and the second was refused, or it replaced the first.
        expect([
          [409, 200],
          [201, 404],
        ]).toContainEqual([second.status, accepted.status]);
      }
    });
  });

  test('inviting the OWNER role is rejected (422)', async () => {
    const owner = await registerUser('noownerowner');
    const partnerId = await createApprovedPartner(owner, 'No Owner Invite Co');

    const res = await request(app)
      .post(`/api/v1/partners/${partnerId}/staff/invitations`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ email: 'x@example.com', roleCode: 'OWNER', locale: 'en' });
    expect(res.status).toBe(422);
  });

  // Phase 1.4 (D24 owner decision): an Owner assigns only Manager or
  // Employee (BOOKING_MANAGER). The legacy EDITOR / ANALYTICS_VIEWER codes
  // stay valid for existing members but are never assignable.
  test.each(['EDITOR', 'ANALYTICS_VIEWER'])(
    'the legacy %s code can be neither invited nor assigned (422)',
    async (roleCode) => {
      const owner = await registerUser(`legacy${roleCode.toLowerCase()}owner`);
      const target = await registerUser(
        `legacy${roleCode.toLowerCase()}target`,
      );
      const partnerId = await createApprovedPartner(
        owner,
        `Legacy ${roleCode} Co`,
      );
      await addStaff(partnerId, target.userId, 'BOOKING_MANAGER');

      const inviteRes = await request(app)
        .post(`/api/v1/partners/${partnerId}/staff/invitations`)
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .send({ email: 'legacy@example.com', roleCode, locale: 'en' });
      expect(inviteRes.status).toBe(422);

      const [[targetRow]] = await pool.query(
        'SELECT id FROM partner_employees WHERE partner_id = ? AND user_id = ?',
        [partnerId, target.userId],
      );
      const roleChangeRes = await request(app)
        .patch(`/api/v1/partners/${partnerId}/staff/${targetRow.id}`)
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .send({ roleCode });
      expect(roleChangeRes.status).toBe(422);
    },
  );
});
