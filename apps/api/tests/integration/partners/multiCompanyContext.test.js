/**
 * Phase 1.5: one account, several companies, by direct API calls.
 *
 * Genuine multi-company and multi-role accounts are built here: an owner
 * of two approved companies (plus a pending and a rejected one), an
 * owner who is also a staff Manager elsewhere, a Manager in one company
 * and an Employee in another, an Employee of two companies, a platform
 * Manager assigned to two companies, and an unrelated company's owner.
 * Every assertion is per company: discovery (`GET /partners/mine`,
 * `GET /managers/mine/companies`), role resolution through the Phase 1.4
 * central resolver, the absence of cross-company role inheritance,
 * mutation targeting, invalid and unauthorized company ids, membership
 * revocation, assignment removal, lifecycle filtering, starting another
 * company, and the absence of any company-count cap.
 */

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
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import { signIn } from '../helpers/signIn.js';
import { registerAccount } from '../helpers/registerAccount.js';

const PASSWORD = 'Phase15-MultiCo-Pass1!';
const MISSING_ID = 999_999_999;
const DENIED = [403, 404];
const MANY_COMPANIES = 12;
const RUN = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

let pool;
let languageId;
const co = {};
const p = {};
const membership = {};

async function login(email) {
  const res = await signIn(app, { email, password: PASSWORD });
  return { accessToken: res.body.data.access_token };
}

async function lookupId(table, code) {
  const [[row]] = await pool.query(`SELECT id FROM ${table} WHERE code = ?`, [
    code,
  ]);
  return row.id;
}

async function registerUser(label) {
  const email = `p15-${label}-${RUN}@example.test`;
  const res = await registerAccount(app, {
    email,
    password: PASSWORD,
    firstName: 'Phase15',
    lastName: label,
  });
  return { userId: res.body.data.user.id, email };
}

async function addMembership(partnerId, userId, code) {
  const [result] = await pool.query(
    'INSERT INTO partner_employees (partner_id, user_id, role_id) VALUES (?, ?, ?)',
    [partnerId, userId, await lookupId('partner_employee_roles', code)],
  );
  return result.insertId;
}

async function createCompany(label, ownerUserId, status = 'APPROVED') {
  const statusId = await lookupId('moderation_statuses', status);
  const [result] = await pool.query(
    `INSERT INTO partners
      (legal_name, display_name, slug, verification_status_id, moderation_status_id, owner_user_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      `${label} LLC`,
      label,
      `p15-${label.toLowerCase().replace(/\s+/g, '-')}-${RUN}`,
      statusId,
      statusId,
      ownerUserId,
    ],
  );
  await addMembership(result.insertId, ownerUserId, 'OWNER');
  return result.insertId;
}

/** Registers a user, lets `prepare` give it companies/roles, then logs in (so the token carries any global role). */
async function principal(label, prepare = async () => {}) {
  const user = await registerUser(label);
  await prepare(user.userId);
  return { ...(await login(user.email)), userId: user.userId };
}

function as(who) {
  return { Authorization: `Bearer ${p[who].accessToken}` };
}

function analytics(who, partnerId) {
  return request(app)
    .get(`/api/v1/analytics/partner/overview?partnerId=${partnerId}&range=30`)
    .set(as(who));
}

function createListing(who, partnerId, title) {
  return request(app)
    .post('/api/v1/listings')
    .set(as(who))
    .send({
      partnerId,
      listingType: 'HOTEL',
      translations: [{ languageId, title }],
    });
}

async function storedPhone(partnerId) {
  const [[row]] = await pool.query('SELECT phone FROM partners WHERE id = ?', [
    partnerId,
  ]);
  return row.phone;
}

function mineIds(res) {
  return res.body.data.map((company) => company.partner_id);
}

function roleIn(res, partnerId) {
  return res.body.data.find((company) => company.partner_id === partnerId)
    ?.role;
}

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  pool = getMysqlPool();
  languageId = await lookupId('languages', 'en');

  const adminRes = await signIn(app, {
    email: DEV_CREDENTIALS.admin.email,
    password: DEV_CREDENTIALS.admin.password,
  });
  p.admin = { accessToken: adminRes.body.data.access_token };

  p.multiOwner = await principal('multi-owner', async (id) => {
    co.alpha = await createCompany('P15 Alpha Hotels', id);
    co.beta = await createCompany('P15 Beta Tours', id);
    co.pending = await createCompany('P15 Pending Co', id, 'PENDING');
    co.rejected = await createCompany('P15 Rejected Co', id, 'REJECTED');
  });
  p.outsider = await principal('outsider', async (id) => {
    co.unrelated = await createCompany('P15 Unrelated Co', id);
  });
  p.ownerManager = await principal('owner-manager', async (id) => {
    co.own = await createCompany('P15 Own Cars', id);
    await addMembership(co.alpha, id, 'MANAGER');
  });
  p.managerEmployee = await principal('manager-employee', async (id) => {
    await addMembership(co.alpha, id, 'MANAGER');
    await addMembership(co.beta, id, 'BOOKING_MANAGER');
  });
  p.employeeTwo = await principal('employee-two', async (id) => {
    membership.employeeTwoAlpha = await addMembership(
      co.alpha,
      id,
      'BOOKING_MANAGER',
    );
    membership.employeeTwoBeta = await addMembership(
      co.beta,
      id,
      'BOOKING_MANAGER',
    );
  });
  p.platformManager = await principal('platform-manager', async (id) => {
    await pool.query('INSERT INTO role_user (role_id, user_id) VALUES (?, ?)', [
      await lookupId('roles', 'MANAGER'),
      id,
    ]);
  });
  for (const partnerId of [co.alpha, co.beta]) {
    // eslint-disable-next-line no-await-in-loop -- two sequential admin assignments
    const res = await request(app)
      .post(`/api/v1/managers/admin/${p.platformManager.userId}/companies`)
      .set(as('admin'))
      .send({ partnerId });
    expect(res.status).toBeLessThan(300);
  }
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('discovery: every authorized company, each with its own role', () => {
  test('an owner sees all of their companies, the approved ones first', async () => {
    const res = await request(app)
      .get('/api/v1/partners/mine')
      .set(as('multiOwner'));
    expect(res.status).toBe(200);
    // The workspace opens the first.
    expect(mineIds(res)).toEqual([co.alpha, co.beta, co.pending, co.rejected]);
    expect(roleIn(res, co.alpha)).toBe('OWNER');
    expect(roleIn(res, co.beta)).toBe('OWNER');
  });

  test('pending and rejected companies are both in the list of applications', async () => {
    const res = await request(app)
      .get('/api/v1/partners/applications')
      .set(as('multiOwner'));
    expect(res.status).toBe(200);
    expect(mineIds(res)).toEqual(
      expect.arrayContaining([co.pending, co.rejected]),
    );
  });

  // Phase 03.3: the application is the owner's; staff have the workspace.
  test('the list of applications has no company one only works for', async () => {
    const res = await request(app)
      .get('/api/v1/partners/applications')
      .set(as('ownerManager'));
    expect(mineIds(res)).toEqual([co.own]);
  });

  test.each([
    ['ownerManager', 'own', 'OWNER', 'alpha', 'MANAGER'],
    ['managerEmployee', 'alpha', 'MANAGER', 'beta', 'BOOKING_MANAGER'],
    ['employeeTwo', 'alpha', 'BOOKING_MANAGER', 'beta', 'BOOKING_MANAGER'],
  ])(
    '%s holds %s=%s and %s=%s, each resolved for its own company',
    async (who, first, firstRole, second, secondRole) => {
      const res = await request(app).get('/api/v1/partners/mine').set(as(who));
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(2);
      expect(roleIn(res, co[first])).toBe(firstRole);
      expect(roleIn(res, co[second])).toBe(secondRole);
    },
  );

  test('a platform Manager sees every assigned company', async () => {
    const res = await request(app)
      .get('/api/v1/managers/mine/companies')
      .set(as('platformManager'));
    expect(res.status).toBe(200);
    expect(mineIds(res).sort()).toEqual([co.alpha, co.beta].sort());
  });

  test('there is no artificial company-count limit', async () => {
    p.bigOwner = await principal('big-owner', async (id) => {
      for (let i = 0; i < MANY_COMPANIES; i += 1) {
        // eslint-disable-next-line no-await-in-loop -- sequential fixture inserts
        await createCompany(`P15 Many ${i}`, id);
      }
    });
    const res = await request(app)
      .get('/api/v1/partners/mine')
      .set(as('bigOwner'));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(MANY_COMPANIES);
  });
});

describe('access to every authorized company, rights per company', () => {
  test.each([
    ['multiOwner', 'alpha'],
    ['multiOwner', 'beta'],
    ['ownerManager', 'own'],
    ['ownerManager', 'alpha'],
    ['managerEmployee', 'alpha'],
    ['platformManager', 'alpha'],
    ['platformManager', 'beta'],
  ])(
    '%s may read the analytics of %s (Owner or Manager there)',
    async (who, company) => {
      expect((await analytics(who, co[company])).status).toBe(200);
    },
  );

  test.each([
    ['managerEmployee', 'beta'],
    ['employeeTwo', 'alpha'],
    ['employeeTwo', 'beta'],
  ])(
    '%s may not read the analytics of %s (Employee there)',
    async (who, company) => {
      expect(DENIED).toContain((await analytics(who, co[company])).status);
    },
  );

  test.each([
    ['employeeTwo', 'alpha'],
    ['employeeTwo', 'beta'],
    ['managerEmployee', 'beta'],
    ['platformManager', 'beta'],
  ])('%s may list the bookings of %s', async (who, company) => {
    const res = await request(app)
      .get(`/api/v1/bookings?partnerId=${co[company]}`)
      .set(as(who));
    expect(res.status).toBe(200);
  });
});

describe('no cross-company role inheritance', () => {
  test('being Owner of one company gives no Owner rights in the company where the user is Manager', async () => {
    const before = await storedPhone(co.alpha);
    const ownRes = await request(app)
      .patch(`/api/v1/partners/${co.own}/profile`)
      .set(as('ownerManager'))
      .send({ phone: '+37400001501' });
    expect(ownRes.status).toBe(200);

    const managedRes = await request(app)
      .patch(`/api/v1/partners/${co.alpha}/profile`)
      .set(as('ownerManager'))
      .send({ phone: '+37400001502' });
    expect(managedRes.status).toBe(403);
    expect(await storedPhone(co.alpha)).toBe(before);
  });

  test('being Manager of one company gives no Manager rights where the user is Employee', async () => {
    const managed = await createListing(
      'managerEmployee',
      co.alpha,
      'P15 Manager listing',
    );
    expect(managed.status).toBe(201);

    const employed = await createListing(
      'managerEmployee',
      co.beta,
      'P15 Employee listing',
    );
    expect(DENIED).toContain(employed.status);
  });

  test('an Employee of two companies administers listings in neither', async () => {
    for (const company of ['alpha', 'beta']) {
      // eslint-disable-next-line no-await-in-loop -- two sequential requests
      const res = await createListing('employeeTwo', co[company], 'P15 nope');
      expect(DENIED).toContain(res.status);
    }
  });

  test('a role claimed in the request is ignored', async () => {
    const before = await storedPhone(co.beta);
    const res = await request(app)
      .patch(`/api/v1/partners/${co.beta}/profile?role=OWNER`)
      .set(as('managerEmployee'))
      .send({ phone: '+37400001503', role: 'OWNER' });
    expect(DENIED.concat(422)).toContain(res.status);
    expect(await storedPhone(co.beta)).toBe(before);
  });
});

describe('mutation targeting and unauthorized or invalid companies', () => {
  test('a listing is created in exactly the company the request names', async () => {
    const res = await createListing('multiOwner', co.beta, 'P15 Beta stay');
    expect(res.status).toBe(201);
    const [[row]] = await pool.query(
      'SELECT partner_id FROM listings WHERE id = ?',
      [res.body.data.id],
    );
    expect(row.partner_id).toBe(co.beta);
  });

  test.each([
    ['analytics', (who) => analytics(who, co.unrelated)],
    [
      'bookings',
      (who) =>
        request(app)
          .get(`/api/v1/bookings?partnerId=${co.unrelated}`)
          .set(as(who)),
    ],
    ['listing create', (who) => createListing(who, co.unrelated, 'P15 x')],
    [
      'profile edit',
      (who) =>
        request(app)
          .patch(`/api/v1/partners/${co.unrelated}/profile`)
          .set(as(who))
          .send({ phone: '+37400001504' }),
    ],
  ])(
    'an owner of other companies is refused %s of an unrelated company',
    async (_label, call) => {
      expect(DENIED).toContain((await call('multiOwner')).status);
    },
  );

  test('an unassigned company is refused to a platform Manager', async () => {
    expect(DENIED).toContain(
      (await analytics('platformManager', co.unrelated)).status,
    );
  });

  test.each([
    ['a missing company id', MISSING_ID, DENIED],
    ['a non-numeric company id', 'abc', [400, 403, 404, 422]],
  ])(
    '%s is rejected, never resolved to another company',
    async (_label, id, statuses) => {
      expect(statuses).toContain((await analytics('multiOwner', id)).status);
      const res = await createListing('multiOwner', id, 'P15 invalid');
      expect([...DENIED, 400, 422]).toContain(res.status);
    },
  );
});

describe('lifecycle: revocation, ended assignments, another company', () => {
  test('a removed membership disappears and its company is refused at once', async () => {
    const removal = await request(app)
      .delete(`/api/v1/partners/${co.beta}/staff/${membership.employeeTwoBeta}`)
      .set(as('multiOwner'));
    expect(removal.status).toBeLessThan(300);

    const mine = await request(app)
      .get('/api/v1/partners/mine')
      .set(as('employeeTwo'));
    expect(mineIds(mine)).toEqual([co.alpha]);

    const revoked = await request(app)
      .get(`/api/v1/bookings?partnerId=${co.beta}`)
      .set(as('employeeTwo'));
    expect(DENIED).toContain(revoked.status);
    const kept = await request(app)
      .get(`/api/v1/bookings?partnerId=${co.alpha}`)
      .set(as('employeeTwo'));
    expect(kept.status).toBe(200);
  });

  test('an ended Manager assignment disappears and its company is refused', async () => {
    const res = await request(app)
      .delete(
        `/api/v1/managers/admin/${p.platformManager.userId}/companies/${co.beta}`,
      )
      .set(as('admin'));
    expect(res.status).toBeLessThan(300);

    const mine = await request(app)
      .get('/api/v1/managers/mine/companies')
      .set(as('platformManager'));
    expect(mineIds(mine)).toEqual([co.alpha]);
    expect(DENIED).toContain(
      (await analytics('platformManager', co.beta)).status,
    );
    expect((await analytics('platformManager', co.alpha)).status).toBe(200);
  });

  test('an approved owner may start any number of other companies', async () => {
    p.secondCompany = await principal('second-company', async (id) => {
      co.first = await createCompany('P15 First Co', id);
    });

    const draft = await request(app)
      .post('/api/v1/partners/applications')
      .set(as('secondCompany'))
      .send({ displayName: 'P15 Second Co' });
    expect(draft.status).toBe(201);

    const another = await request(app)
      .post('/api/v1/partners/applications')
      .set(as('secondCompany'))
      .send({ displayName: 'P15 Third Co' });
    expect(another.status).toBe(201);

    const mine = await request(app)
      .get('/api/v1/partners/mine')
      .set(as('secondCompany'));
    expect(mineIds(mine)).toEqual([
      co.first,
      draft.body.data.id,
      another.body.data.id,
    ]);
  });
});
