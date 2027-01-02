/**
 * Phase 03.4 — what the owner of a company is told of a decision about it,
 * and a platform Manager of a company given to them, from the request of the
 * person who decides to the email that leaves: with the reason, once, to
 * nobody else, only after the decision is saved, and not any more when it has
 * been overtaken while the email waited.
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import app, { services } from '../../../src/app.js';
import config from '../../../src/config/index.js';
import {
  closeMysqlPool,
  getMysqlPool,
} from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import {
  addMember,
  createCompany,
  lookupId,
} from '../helpers/companyRecords.js';
import { ensure } from '../helpers/completeListing.js';
import { readEmails, registerAccount } from '../helpers/registerAccount.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { signIn } from '../helpers/signIn.js';

const PASSWORD = 'CompanyNews!2027';
const REASON = 'The address on the licence is another one.';
const NAME = 'Sevan & Sons';
const SIMULTANEOUS = 5;
const REASON_MAX_LENGTH = 2000;

const people = {};
let pool;
let sequence = 0;

async function account(label, roleCode) {
  const email = `news-${label}-${Date.now()}@example.test`;
  const res = ensure(
    await registerAccount(app, {
      email,
      password: PASSWORD,
      firstName: 'News',
      lastName: label,
    }),
    201,
  );
  const { id } = res.body.data.user;
  if (roleCode) {
    await pool.query(
      'INSERT INTO role_user (user_id, role_id) SELECT ?, id FROM roles WHERE code = ?',
      [id, roleCode],
    );
  }
  const session = await signIn(app, { email, password: PASSWORD });
  people[label] = { id, email, token: session.body.data.access_token };
}

function call(who, method, path, body) {
  const req = request(app)
    [method](`/api/v1${path}`)
    .set('Authorization', `Bearer ${people[who].token}`);
  return body === undefined ? req : req.send(body);
}

/** A company of its own for each test: its history is only what the test did. */
function newCompany(verificationStatus = 'APPROVED', owner = 'owner') {
  sequence += 1;
  return createCompany(`${NAME} ${sequence}`, people[owner].id, {
    verificationStatus,
  });
}

const KIND = {
  APPROVED: 'verification',
  REJECTED: 'verification',
  NEEDS_CHANGES: 'verification',
  FLAGGED: 'moderation',
};
const decide = (who, id, status, extra = { reviewNote: REASON }) =>
  call(who, 'patch', `/partners/admin/${id}/${KIND[status]}-status`, {
    status,
    ...extra,
  });
const restore = (who, id, extra = {}) =>
  call(who, 'patch', `/partners/admin/${id}/moderation-status`, {
    status: 'APPROVED',
    ...extra,
  });
/** The owner completes the application and sends it again. */
async function submitAgain(id) {
  ensure(
    await call('owner', 'patch', `/partners/applications/${id}`, {
      email: 'company@example.test',
      phone: '+37455000111',
    }),
    200,
  );
  return call('owner', 'post', `/partners/applications/${id}/submit`);
}

async function stateOf(id) {
  const [[row]] = await pool.query(
    `SELECT v.code AS verification, m.code AS moderation
     FROM partners p
     JOIN moderation_statuses v ON v.id = p.verification_status_id
     JOIN moderation_statuses m ON m.id = p.moderation_status_id
     WHERE p.id = ?`,
    [id],
  );
  return `${row.verification} ${row.moderation}`;
}

/** Every notification about a company, oldest first, with its emails. */
async function newsAbout(id, eventType) {
  const [rows] = await pool.query(
    `SELECT n.recipient_user_id AS recipient, n.event_type AS event, n.payload,
            (SELECT GROUP_CONCAT(eo.id) FROM email_outbox eo
              WHERE eo.notification_id = n.id) AS emails
     FROM notifications n
     WHERE n.resource_type = 'partner' AND n.resource_id = ?
     ORDER BY n.id`,
    [id],
  );
  return rows
    .filter(({ event }) => !eventType || event === eventType)
    .map(({ emails, ...row }) => ({
      ...row,
      emails: emails ? emails.split(',').map(Number) : [],
    }));
}

const decisionRecords = async (id) =>
  (
    await pool.query(
      `SELECT actor_id, action, before_snapshot, after_snapshot, created_at
       FROM audit_logs WHERE target_type = 'partner' AND target_id = ?
         AND action LIKE 'partner.%status_changed' ORDER BY id`,
      [id],
    )
  )[0];

const send = (emailId) => services.emailOutboxService.deliver(emailId);
const lastEmail = async (who) => (await readEmails(people[who].email)).at(-1);

async function setLanguage(who, code) {
  await pool.query('UPDATE users SET preferred_language_id = ? WHERE id = ?', [
    await lookupId('languages', code),
    people[who].id,
  ]);
}

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  pool = getMysqlPool();
  const admin = await signIn(app, DEV_CREDENTIALS.admin);
  people.admin = { token: admin.body.data.access_token };
  await account('owner');
  await account('stranger');
  await account('staff');
  await account('moderator', 'MODERATOR');
  await account('manager', 'MANAGER');
  await account('colleague', 'MANAGER');
  await setLanguage('owner', 'en');
  await setLanguage('manager', 'en');
}, 90_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('a decision the owner has to understand', () => {
  const DECISIONS = [
    ['REJECTED', 'PENDING'],
    ['NEEDS_CHANGES', 'PENDING'],
    ['FLAGGED', 'APPROVED'],
  ];

  test.each(DECISIONS)(
    '%s is refused without a reason, and changes nothing',
    async (status, before) => {
      const id = await newCompany(before);
      const state = await stateOf(id);
      const withoutReason = [{}, { reviewNote: '' }, { reviewNote: ' \n\t ' }];
      for (const who of ['admin', 'moderator']) {
        for (const extra of withoutReason) {
          // eslint-disable-next-line no-await-in-loop -- one decision at a time
          const res = await decide(who, id, status, extra);
          expect(res.status).toBe(422);
          expect(res.body.error.details).toEqual([
            { field: 'reviewNote', issue: 'REQUIRED' },
          ]);
        }
      }
      const tooLong = 'x'.repeat(REASON_MAX_LENGTH + 1);
      expect(
        (await decide('admin', id, status, { reviewNote: tooLong })).status,
      ).toBe(422);

      expect(await stateOf(id)).toBe(state);
      expect(await newsAbout(id)).toEqual([]);
      expect(await decisionRecords(id)).toEqual([]);
    },
  );

  test.each(DECISIONS)(
    '%s is recorded with who decided, what it was, what it is, and why',
    async (status, before) => {
      const id = await newCompany(before);
      ensure(
        await decide('moderator', id, status, { reviewNote: `  ${REASON}\n` }),
        200,
      );
      const [record, ...others] = await decisionRecords(id);
      const field = `${KIND[status]}StatusCode`;
      expect(others).toEqual([]);
      expect(record).toMatchObject({
        actor_id: people.moderator.id,
        before_snapshot: { [field]: before },
        after_snapshot: { [field]: status, reviewNote: REASON },
        created_at: expect.any(Date),
      });
    },
  );
});

describe('what the owner is told', () => {
  const EVENTS = [
    {
      event: 'partner.approved',
      path: 'partner',
      make: async (who) => {
        const id = await newCompany('PENDING');
        ensure(await decide(who, id, 'APPROVED'), 200);
        return id;
      },
    },
    {
      event: 'partner.rejected',
      path: 'partner/apply',
      isExplained: true,
      make: async (who) => {
        const id = await newCompany('PENDING');
        ensure(await decide(who, id, 'REJECTED'), 200);
        return id;
      },
    },
    {
      event: 'partner.needs_changes',
      path: 'partner/apply',
      isExplained: true,
      make: async (who) => {
        const id = await newCompany('PENDING');
        ensure(await decide(who, id, 'NEEDS_CHANGES'), 200);
        return id;
      },
    },
    {
      event: 'partner.suspended',
      path: 'partner',
      isExplained: true,
      make: async (who) => {
        const id = await newCompany();
        ensure(await decide(who, id, 'FLAGGED'), 200);
        return id;
      },
    },
    {
      event: 'partner.restored',
      path: 'partner',
      make: async (who) => {
        const id = await newCompany();
        ensure(await decide(who, id, 'FLAGGED'), 200);
        // A reason is not asked for, and one sent anyway is not passed on.
        ensure(await restore(who, id, { reviewNote: 'internal' }), 200);
        return id;
      },
    },
  ];
  const CASES = EVENTS.flatMap((one) =>
    ['admin', 'moderator'].map((who) => [one.event, who, one]),
  );

  test.each(CASES)(
    '%s by the %s: once, to the owner only, with the way to the company',
    async (event, who, { path, isExplained = false, make }) => {
      const id = await make(who);
      const [told, ...others] = await newsAbout(id, event);
      expect(others).toEqual([]);
      expect(told.recipient).toBe(people.owner.id);
      expect(told.payload.reviewNote).toBe(isExplained ? REASON : null);

      expect(told.emails).toHaveLength(1);
      expect(await send(told.emails[0])).toBe('SENT');
      const { body } = await lastEmail('owner');
      expect(body).toContain(`"${told.payload.partnerName}"`);
      expect(body).toContain(
        `\n${config.webAppUrl}/en/${path}?company=${id}\n`,
      );
      expect(body.includes(REASON)).toBe(isExplained);
      expect(body).not.toMatch(/internal|undefined|null/);

      const listed = await call('owner', 'get', '/notifications?limit=100');
      expect(
        listed.body.data.filter(
          (one) => one.event_type === event && one.resource_id === id,
        ),
      ).toHaveLength(1);
      const foreign = await call('stranger', 'get', '/notifications?limit=100');
      expect(foreign.body.data.map((one) => one.resource_id)).not.toContain(id);
    },
  );

  test.each([
    ['en', /Reason: /, /suspended/],
    ['hy', /Պատճառը՝ /, /կասեցվել/],
    ['ru', /Причина: /, /приостановлена/],
  ])('in %s, when that is their language', async (code, reason, suspended) => {
    await setLanguage('owner', code);
    const id = await newCompany();
    ensure(await decide('admin', id, 'FLAGGED'), 200);
    await setLanguage('owner', 'en');
    const [told] = await newsAbout(id);
    expect(await send(told.emails[0])).toBe('SENT');
    const { subject, body } = await lastEmail('owner');
    expect(subject).toMatch(suspended);
    expect(body).toMatch(reason);
    expect(body).toContain(REASON);
    expect(body).toContain(
      `${config.webAppUrl}/${code}/partner?company=${id}\n`,
    );
  });

  test('an approval of a suspended company does not sound like the end of the suspension', async () => {
    const id = await newCompany();
    ensure(await decide('admin', id, 'FLAGGED'), 200);
    ensure(await decide('admin', id, 'REJECTED'), 200);
    ensure(await submitAgain(id), 200);
    ensure(await decide('admin', id, 'APPROVED'), 200);
    expect(await stateOf(id)).toBe('APPROVED FLAGGED');
    const [told] = await newsAbout(id, 'partner.approved');
    expect(told.payload.isSuspended).toBe(true);
    expect(await send(told.emails[0])).toBe('SENT');
    expect((await lastEmail('owner')).body).toMatch(/still suspended/);
  });

  describe('with emails about the company turned off', () => {
    const choose = (isEnabled) =>
      call('owner', 'patch', '/notifications/preferences/PARTNER', {
        inAppEnabled: isEnabled,
        emailEnabled: isEnabled,
      });

    beforeAll(async () => {
      ensure(await choose(false), 200);
    });
    afterAll(async () => {
      ensure(await choose(true), 200);
    });

    test.each([
      ['REJECTED', 'PENDING'],
      ['NEEDS_CHANGES', 'PENDING'],
      ['APPROVED', 'PENDING'],
    ])('no email of %s', async (decision, before) => {
      const id = await newCompany(before);
      ensure(await decide('admin', id, decision), 200);
      const news = await newsAbout(id);
      expect(news).toHaveLength(1);
      expect(news[0].emails).toEqual([]);
    });

    test('a suspension by email all the same, once, and no email of its end', async () => {
      const id = await newCompany();
      const decisions = await Promise.all(
        Array.from({ length: SIMULTANEOUS }, () =>
          decide('admin', id, 'FLAGGED'),
        ),
      );
      expect(decisions.filter(({ status }) => status === 200)).toHaveLength(1);
      const [told, ...others] = await newsAbout(id);
      expect(others).toEqual([]);
      expect(told.emails).toHaveLength(1);
      expect(await send(told.emails[0])).toBe('SENT');
      const { body } = await lastEmail('owner');
      expect(body).toContain(`"${told.payload.partnerName}"`);
      expect(body).toContain(REASON);
      expect(body).toMatch(/cannot take new bookings/);
      expect(body).toMatch(/Existing bookings stay/);

      ensure(await restore('admin', id), 200);
      const [end] = await newsAbout(id, 'partner.restored');
      expect(end.emails).toEqual([]);
    });

    test('a suspension that ended while its email waited is not sent', async () => {
      const id = await newCompany();
      ensure(await decide('admin', id, 'FLAGGED'), 200);
      ensure(await restore('admin', id), 200);
      const [told] = await newsAbout(id, 'partner.suspended');
      expect(told.emails).toHaveLength(1);
      expect(await send(told.emails[0])).toBe('OBSOLETE');
    });
  });
});

describe('nobody is told of what did not happen', () => {
  test.each(['stranger', 'owner', 'manager'])(
    'the %s may not decide',
    async (who) => {
      const waiting = await newCompany('PENDING');
      const active = await newCompany();
      for (const [id, status] of [
        [waiting, 'APPROVED'],
        [waiting, 'REJECTED'],
        [waiting, 'NEEDS_CHANGES'],
        [active, 'FLAGGED'],
      ]) {
        // eslint-disable-next-line no-await-in-loop -- one decision at a time
        expect((await decide(who, id, status)).status).toBe(403);
      }
      expect(await newsAbout(waiting)).toEqual([]);
      expect(await newsAbout(active)).toEqual([]);
      expect(await stateOf(waiting)).toMatch(/^PENDING/);
    },
  );

  test('a decision on an old version is refused in silence', async () => {
    const id = await newCompany('PENDING');
    const res = await decide('admin', id, 'REJECTED', {
      reviewNote: REASON,
      seenUpdatedAt: '2020-01-01T00:00:00.000Z',
    });
    expect(res.body.error.code).toBe('RECORD_CHANGED');
    expect(await newsAbout(id)).toEqual([]);
  });

  test.each(['REJECTED', 'NEEDS_CHANGES', 'FLAGGED'])(
    '%s sent several times at once is one decision and one message',
    async (status) => {
      const id = await newCompany(
        status === 'FLAGGED' ? 'APPROVED' : 'PENDING',
      );
      const answers = await Promise.all(
        Array.from({ length: SIMULTANEOUS }, (_, index) =>
          decide(index % 2 ? 'admin' : 'moderator', id, status),
        ),
      );
      const codes = answers.map((res) => res.status).sort();
      expect(codes).toEqual([200, ...Array(SIMULTANEOUS - 1).fill(409)]);
      expect(await newsAbout(id)).toHaveLength(1);
      expect(await decisionRecords(id)).toHaveLength(1);
    },
  );

  test('of two different decisions on one version, one is made and told', async () => {
    const id = await newCompany('PENDING');
    const seen = ensure(
      await call('admin', 'get', `/partners/admin/${id}`),
      200,
    ).body.data.updated_at;
    const answers = await Promise.all([
      decide('admin', id, 'APPROVED', { seenUpdatedAt: seen }),
      decide('moderator', id, 'REJECTED', {
        reviewNote: REASON,
        seenUpdatedAt: seen,
      }),
    ]);
    expect(answers.map((res) => res.status).sort()).toEqual([200, 409]);
    const [told, ...others] = await newsAbout(id);
    expect(others).toEqual([]);
    expect(told.event).toBe(
      (await stateOf(id)).startsWith('APPROVED')
        ? 'partner.approved'
        : 'partner.rejected',
    );
  });
});

describe('an email that waited', () => {
  const emailOf = async (id, eventType, index = 0) =>
    (await newsAbout(id, eventType))[index].emails[0];

  test('about a suspension is not sent after it was lifted; the news that it was, is', async () => {
    const id = await newCompany();
    ensure(await decide('admin', id, 'FLAGGED'), 200);
    ensure(await restore('admin', id), 200);
    expect(await send(await emailOf(id, 'partner.suspended'))).toBe('OBSOLETE');
    expect(await send(await emailOf(id, 'partner.restored'))).toBe('SENT');
  });

  test('about a suspension is sent once when it was repeated', async () => {
    const id = await newCompany();
    ensure(await decide('admin', id, 'FLAGGED'), 200);
    ensure(await restore('admin', id), 200);
    ensure(await decide('admin', id, 'FLAGGED'), 200);
    expect(await send(await emailOf(id, 'partner.suspended', 0))).toBe(
      'OBSOLETE',
    );
    expect(await send(await emailOf(id, 'partner.restored'))).toBe('OBSOLETE');
    expect(await send(await emailOf(id, 'partner.suspended', 1))).toBe('SENT');
  });

  test.each(['REJECTED', 'NEEDS_CHANGES'])(
    'about %s is not sent once the owner has sent the application again',
    async (status) => {
      const id = await newCompany('PENDING');
      ensure(await decide('admin', id, status), 200);
      ensure(await submitAgain(id), 200);
      const event = `partner.${status.toLowerCase()}`;
      expect(await send(await emailOf(id, event))).toBe('OBSOLETE');
    },
  );

  test('about an approval is not sent once the company is suspended or rejected', async () => {
    const suspended = await newCompany('PENDING');
    ensure(await decide('admin', suspended, 'APPROVED'), 200);
    ensure(await decide('admin', suspended, 'FLAGGED'), 200);
    expect(await send(await emailOf(suspended, 'partner.approved'))).toBe(
      'OBSOLETE',
    );
    const rejected = await newCompany('PENDING');
    ensure(await decide('admin', rejected, 'APPROVED'), 200);
    ensure(await decide('admin', rejected, 'REJECTED'), 200);
    expect(await send(await emailOf(rejected, 'partner.approved'))).toBe(
      'OBSOLETE',
    );
    expect(await send(await emailOf(rejected, 'partner.rejected'))).toBe(
      'SENT',
    );
  });

  test('does not reach somebody who is not the owner any more', async () => {
    const id = await newCompany();
    ensure(await decide('admin', id, 'FLAGGED'), 200);
    await pool.query('UPDATE partners SET owner_user_id = ? WHERE id = ?', [
      people.stranger.id,
      id,
    ]);
    await pool.query(
      `UPDATE partner_employees SET deleted_at = CURRENT_TIMESTAMP(3)
       WHERE partner_id = ? AND user_id = ?`,
      [id, people.owner.id],
    );
    await addMember(id, people.stranger.id, 'OWNER');
    expect(await send(await emailOf(id, 'partner.suspended'))).toBe('OBSOLETE');
  });

  test('is sent once when two processes try it together', async () => {
    const id = await newCompany();
    ensure(await decide('admin', id, 'FLAGGED'), 200);
    const emailId = await emailOf(id, 'partner.suspended');
    const before = (await readEmails(people.owner.email)).length;
    const results = await Promise.all([send(emailId), send(emailId)]);
    expect(results.sort()).toEqual(['SENT', null].sort());
    expect(await send(emailId)).toBeNull();
    expect(await readEmails(people.owner.email)).toHaveLength(before + 1);
  });
});

describe('who can read why', () => {
  test('the owner in their company; staff, strangers and the public cannot', async () => {
    const id = await newCompany();
    await addMember(id, people.staff.id, 'MANAGER');
    ensure(await decide('admin', id, 'FLAGGED'), 200);
    const profile = async (who) =>
      (await call(who, 'get', `/partners/${id}/profile`)).body;
    expect((await profile('owner')).data.suspension_reason).toBe(REASON);
    for (const who of ['staff', 'stranger', 'manager']) {
      // eslint-disable-next-line no-await-in-loop -- one reader at a time
      expect(JSON.stringify(await profile(who))).not.toContain(REASON);
    }
    const mine = await call('staff', 'get', '/partners/mine');
    expect(JSON.stringify(mine.body)).not.toContain(REASON);
  });

  test('the history of decisions stays with those who decide', async () => {
    const id = await newCompany();
    ensure(await decide('moderator', id, 'FLAGGED'), 200);
    const path = `/admin/moderation/decisions?subject=COMPANY&targetId=${id}`;
    for (const who of ['admin', 'moderator']) {
      // eslint-disable-next-line no-await-in-loop -- one reader at a time
      const res = ensure(await call(who, 'get', path), 200);
      expect(JSON.stringify(res.body.data)).toContain(REASON);
    }
    for (const who of ['owner', 'stranger', 'manager']) {
      // eslint-disable-next-line no-await-in-loop -- one reader at a time
      expect((await call(who, 'get', path)).status).toBe(403);
    }
  });

  test('a reason of an earlier suspension is not shown for a company that is active', async () => {
    const id = await newCompany();
    ensure(await decide('admin', id, 'FLAGGED'), 200);
    ensure(await restore('admin', id), 200);
    const { body } = await call('owner', 'get', `/partners/${id}/profile`);
    expect(body.data.suspension_reason).toBeNull();
  });
});

describe('a platform Manager and a new company', () => {
  const ASSIGNED = 'manager.company_assigned';
  const assign = (id, manager = 'manager') =>
    call('admin', 'post', `/managers/admin/${people[manager].id}/companies`, {
      partnerId: id,
    });
  const remove = (id, manager = 'manager') =>
    call(
      'admin',
      'delete',
      `/managers/admin/${people[manager].id}/companies/${id}`,
    );
  const setStatus = async (code) =>
    pool.query('UPDATE users SET status_id = ? WHERE id = ?', [
      await lookupId('user_statuses', code),
      people.manager.id,
    ]);

  test('is told once, and led to that company in the Manager Workspace', async () => {
    const id = await newCompany();
    expect((await assign(id)).status).toBeLessThan(300);
    const [told, ...others] = await newsAbout(id);
    expect(others).toEqual([]);
    expect(told).toMatchObject({
      recipient: people.manager.id,
      event: ASSIGNED,
      payload: { audience: 'manager', partnerId: id },
    });
    expect(await send(told.emails[0])).toBe('SENT');
    const { subject, body } = await lastEmail('manager');
    expect(subject).toBe('A company has been assigned to you');
    expect(body).toContain(`"${told.payload.companyName}"`);
    expect(body).toContain(`\n${config.webAppUrl}/en/manager?company=${id}\n`);
  });

  test('is told once however often and at once they are assigned', async () => {
    const id = await newCompany();
    const answers = await Promise.all(
      Array.from({ length: SIMULTANEOUS }, () => assign(id)),
    );
    expect(answers.filter((res) => res.status < 300)).toHaveLength(1);
    answers
      .filter((res) => res.status >= 300)
      .forEach((res) => expect(res.body.error.code).toBe('ALREADY_ASSIGNED'));
    expect((await assign(id)).status).toBe(409);
    expect(await newsAbout(id)).toHaveLength(1);

    // The same once the assignment is one that had ended.
    ensure(await remove(id), 200);
    const again = await Promise.all(
      Array.from({ length: SIMULTANEOUS }, () => assign(id)),
    );
    expect(again.filter((res) => res.status < 300)).toHaveLength(1);
    expect(await newsAbout(id)).toHaveLength(2);
  });

  test('a new assignment after a removal is news again; of two waiting emails one is sent', async () => {
    const id = await newCompany();
    await assign(id);
    ensure(await remove(id), 200);
    await assign(id);
    const [first, second] = await newsAbout(id, ASSIGNED);
    expect(await send(first.emails[0])).toBe('OBSOLETE');
    expect(await send(second.emails[0])).toBe('SENT');
  });

  test('an email that waited does not reach a Manager who was removed', async () => {
    const id = await newCompany();
    await assign(id);
    ensure(await remove(id), 200);
    const [told] = await newsAbout(id);
    expect(await send(told.emails[0])).toBe('OBSOLETE');
  });

  test('nor one whose account was blocked or who lost the role', async () => {
    const blocked = await newCompany();
    await assign(blocked);
    await setStatus('SUSPENDED');
    const [first] = await newsAbout(blocked);
    expect(await send(first.emails[0])).toBe('OBSOLETE');
    await setStatus('ACTIVE');

    const id = await newCompany();
    await assign(id, 'colleague');
    const roleId = await lookupId('roles', 'MANAGER');
    await pool.query(
      'DELETE FROM role_user WHERE user_id = ? AND role_id = ?',
      [people.colleague.id, roleId],
    );
    const [told] = await newsAbout(id);
    expect(await send(told.emails[0])).toBe('OBSOLETE');
  });

  test('a refused assignment is told to nobody', async () => {
    const id = await newCompany();
    expect((await assign(id, 'stranger')).status).toBeGreaterThanOrEqual(400);
    const own = await call(
      'manager',
      'post',
      `/managers/admin/${people.manager.id}/companies`,
      { partnerId: id },
    );
    expect(own.status).toBe(403);
    expect(await newsAbout(id)).toEqual([]);
  });
});
