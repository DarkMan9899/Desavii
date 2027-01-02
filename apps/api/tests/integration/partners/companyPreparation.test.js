/**
 * Phase 03.2 — a company prepares before it is approved (D06).
 *
 * While its application is a draft, waits for review, was returned or
 * rejected (Phase 03.3), its people have the workspace and the rights of their company role: profile,
 * pictures, staff and listings of all nine categories. Nothing of it is
 * public, bookable or promoted. An approval keeps all of it and publishes
 * none of it.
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
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import { registerAccount } from '../helpers/registerAccount.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { rememberHoldQuotes, quotedItem } from '../helpers/holdQuotes.js';
import { signIn } from '../helpers/signIn.js';
import { createCompany, lookupId } from '../helpers/companyRecords.js';
import {
  CATEGORIES,
  ONE_PX_PNG,
  completeListing,
  ensure,
} from '../helpers/completeListing.js';

const API = '/api/v1';
const PASSWORD = 'CompanyPreparation!2027';
const PERIOD = { publicationPeriodDays: 90 };
const APPLICATION_STATUSES = ['DRAFT', 'PENDING', 'NEEDS_CHANGES', 'REJECTED'];
// Seeded: seven days on the home page.
const HOME_PRODUCT_ID = 5;

const p = {};
let pool;
let company;
let categoryIds;
let languageIds;
let cityId;
let nextDay = 60;

const dayFromToday = (days) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

async function account(label) {
  const email = `preparation-${label}-${Date.now()}@example.test`;
  const res = await registerAccount(app, {
    email,
    password: PASSWORD,
    firstName: 'Preparation',
    lastName: label,
  });
  const session = await signIn(app, { email, password: PASSWORD });
  return {
    userId: res.body.data.user.id,
    email,
    token: session.body.data.access_token,
  };
}

function call(who, method, path, body) {
  const req = request(app)[method](`${API}${path}`);
  if (who) req.set('Authorization', `Bearer ${p[who].token}`);
  return body === undefined ? req : req.send(body);
}

/** An application as its owner makes it; waiting for review unless told. */
async function apply(who, displayName, { isSubmitted = true } = {}) {
  const { id } = ensure(
    await call(who, 'post', '/partners/applications', {
      displayName,
      legalName: `${displayName} LLC`,
      email: p[who].email,
      phone: '+37455000111',
    }),
    201,
  ).body.data;
  if (isSubmitted) {
    ensure(await call(who, 'post', `/partners/applications/${id}/submit`), 200);
  }
  return id;
}

async function setVerification(partnerId, code) {
  await pool.query(
    'UPDATE partners SET verification_status_id = ? WHERE id = ?',
    [await lookupId('moderation_statuses', code), partnerId],
  );
}

const decide = (partnerId, status, extra = {}) =>
  call('admin', 'patch', `/partners/admin/${partnerId}/verification-status`, {
    status,
    ...extra,
  });

const myCompanies = async (who) =>
  ensure(await call(who, 'get', '/partners/mine'), 200).body.data;

const draft = (who, partnerId, slug = 'hotels') =>
  call(who, 'post', '/listings', {
    partnerId,
    translations: [
      {
        languageId: languageIds.en,
        title: `Prepared ${slug}`,
        description: `Prepared before the approval: ${slug}.`,
      },
    ],
    categoryIds: [categoryIds[slug]],
  });

async function preparedListing(who, partnerId, slug = 'hotels') {
  const [, unitType, policies] = CATEGORIES.find(([name]) => name === slug);
  const { id } = ensure(await draft(who, partnerId, slug), 201).body.data;
  const content = await completeListing(app, {
    token: p[who].token,
    listingId: id,
    cityId,
    unitType,
    policies,
  });
  return { id, ...content };
}

async function join(who, partnerId, roleCode, inviter = 'owner') {
  const { invite_url: url } = ensure(
    await call(inviter, 'post', `/partners/${partnerId}/staff/invitations`, {
      email: p[who].email,
      roleCode,
      locale: 'en',
    }),
    201,
  ).body.data;
  return call(
    who,
    'post',
    `/partners/invitations/${url.split('/').pop()}/accept`,
  );
}

function holdUnit(unitId) {
  nextDay += 3;
  return call('guest', 'post', '/booking-holds', {
    items: [
      {
        bookableUnitId: unitId,
        quantity: 1,
        dateFrom: dayFromToday(nextDay),
        dateTo: dayFromToday(nextDay + 1),
      },
    ],
  });
}

const members = async (partnerId) =>
  (
    await pool.query(
      `SELECT pe.id, pe.user_id, r.code FROM partner_employees pe
       JOIN partner_employee_roles r ON r.id = pe.role_id
       WHERE pe.partner_id = ? AND pe.deleted_at IS NULL ORDER BY pe.id`,
      [partnerId],
    )
  )[0];

const promote = (listingId, extra = {}) =>
  call('admin', 'post', '/advertising/admin', {
    listingId,
    placementCode: 'HOMEPAGE_SECTION',
    productId: HOME_PRODUCT_ID,
    startDate: dayFromToday(0),
    ...extra,
  });

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  pool = getMysqlPool();
  const admin = await signIn(app, DEV_CREDENTIALS.admin);
  p.admin = { token: admin.body.data.access_token };
  p.owner = await account('owner');
  p.stranger = await account('stranger');
  p.manager = await account('manager');
  p.employee = await account('employee');
  p.guest = await account('guest');
  const byKey = async (sql) =>
    Object.fromEntries((await pool.query(sql))[0].map((r) => [r.k, r.id]));
  languageIds = await byKey('SELECT id, code AS k FROM languages');
  categoryIds = await byKey('SELECT id, slug AS k FROM listing_categories');
  cityId = (await byKey('SELECT id, slug AS k FROM cities')).yerevan;
  company = await apply('owner', 'Prepared Stays');
}, 90_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('the workspace', () => {
  test.each(APPLICATION_STATUSES)(
    'its owner has it while the application is %s',
    async (status) => {
      await setVerification(company, status);
      expect(await myCompanies('owner')).toEqual([
        expect.objectContaining({
          partner_id: company,
          role: 'OWNER',
          verification_status: status,
          standing: 'NOT_APPROVED',
        }),
      ]);
      await setVerification(company, 'PENDING');
    },
  );

  test('nobody else has it', async () => {
    expect(await myCompanies('stranger')).toEqual([]);
  });

  test('a company rejected without an approval keeps it, its listings and the right to prepare more', async () => {
    p.rejected = await account('rejected');
    const id = await apply('rejected', 'Aaa Rejected Stays');
    const listing = ensure(await draft('rejected', id), 201).body.data;
    ensure(await decide(id, 'REJECTED', { reviewNote: 'No licence.' }), 200);

    expect(await myCompanies('rejected')).toEqual([
      expect.objectContaining({
        partner_id: id,
        verification_status: 'REJECTED',
        standing: 'NOT_APPROVED',
      }),
    ]);
    ensure(await call('rejected', 'get', `/listings/${listing.id}`), 200);
    const another = ensure(await draft('rejected', id, 'tours'), 201).body.data;
    expect(another.status).toBe('DRAFT');
  });

  test('an approved company stays the first one, whatever the names', async () => {
    p.both = await account('both');
    const approved = await createCompany('Zzz Approved', p.both.userId);
    const waiting = await apply('both', 'Aaa Waiting');
    expect((await myCompanies('both')).map((c) => c.partner_id)).toEqual([
      approved,
      waiting,
    ]);
  });
});

describe('the company itself', () => {
  test('its profile, contacts and pictures are edited and kept', async () => {
    ensure(
      await call('owner', 'patch', `/partners/${company}/profile`, {
        website: 'https://prepared.example',
        description: 'Rooms with a view.',
        locale: 'en',
      }),
      200,
    );
    ensure(
      await request(app)
        .post(`${API}/partners/${company}/logo`)
        .set('Authorization', `Bearer ${p.owner.token}`)
        .set('Content-Type', 'image/png')
        .send(ONE_PX_PNG),
      200,
    );
    const { data } = ensure(
      await call('owner', 'get', `/partners/${company}/profile`),
      200,
    ).body;
    expect(data).toMatchObject({
      website: 'https://prepared.example',
      verification_status: 'PENDING',
      standing: 'NOT_APPROVED',
      logo_url: expect.any(String),
    });
    expect(data.translations).toContainEqual(
      expect.objectContaining({ description: 'Rooms with a view.' }),
    );
  });

  test('a decision made before a change of its description is refused', async () => {
    const seen = ensure(
      await call('admin', 'get', `/partners/admin/${company}`),
      200,
    ).body.data.updated_at;
    ensure(
      await call('owner', 'patch', `/partners/${company}/profile`, {
        description: 'Something the reviewer has not read.',
        locale: 'en',
      }),
      200,
    );
    const late = await decide(company, 'APPROVED', { seenUpdatedAt: seen });
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('RECORD_CHANGED');
  });

  test('its staff have the rights of their role and no more', async () => {
    ensure(await join('manager', company, 'MANAGER'), 200);
    ensure(await join('employee', company, 'BOOKING_MANAGER'), 200);

    expect(await myCompanies('manager')).toEqual([
      expect.objectContaining({ partner_id: company, role: 'MANAGER' }),
    ]);
    expect(await myCompanies('employee')).toEqual([
      expect.objectContaining({ partner_id: company, role: 'BOOKING_MANAGER' }),
    ]);

    ensure(await draft('manager', company, 'tours'), 201);
    expect((await draft('employee', company, 'tours')).status).toBe(403);
    const answers = await Promise.all(
      ['manager', 'employee'].flatMap((who) => [
        call(who, 'patch', `/partners/${company}/profile`, {
          displayName: 'Renamed',
        }),
        call(who, 'post', `/partners/${company}/staff/invitations`, {
          email: p.stranger.email,
          roleCode: 'MANAGER',
          locale: 'en',
        }),
        call(who, 'post', `/partners/applications/${company}/submit`),
      ]),
    );
    expect(answers.map(({ status }) => status)).toEqual([
      403, 403, 404, 403, 403, 404,
    ]);
  });

  test('its owner does not become a second member by an own invitation', async () => {
    const before = await members(company);
    const invite = (email) =>
      call('owner', 'post', `/partners/${company}/staff/invitations`, {
        email,
        roleCode: 'MANAGER',
        locale: 'en',
      });
    const refused = await invite(p.owner.email);
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('ALREADY_STAFF_MEMBER');

    // An invitation from before such addresses were refused.
    const older = ensure(await invite('older@example.test'), 201).body.data;
    await pool.query(
      `UPDATE partner_employee_invitations
       SET email = ?, normalized_email = ?
       WHERE partner_id = ? AND normalized_email = 'older@example.test'`,
      [p.owner.email, p.owner.email.toLowerCase(), company],
    );
    const accepted = await call(
      'owner',
      'post',
      `/partners/invitations/${older.invite_url.split('/').pop()}/accept`,
    );
    expect(accepted.status).toBe(409);
    expect(await members(company)).toEqual(before);
  });
});

describe('another company', () => {
  test('cannot read, change or fill this one', async () => {
    const { id } = await preparedListing('owner', company);
    await apply('stranger', 'Other Stays');
    const answers = await Promise.all([
      call('stranger', 'get', `/partners/${company}/profile`),
      call('stranger', 'patch', `/partners/${company}/profile`, {
        displayName: 'Taken over',
      }),
      call('stranger', 'get', `/partners/${company}/staff`),
      call('stranger', 'get', `/partners/${company}/dashboard`),
      draft('stranger', company),
      call('stranger', 'get', `/listings/${id}`),
      call('stranger', 'patch', `/listings/${id}`, { policyValues: [] }),
      call('stranger', 'post', `/listings/${id}/submit-for-review`, PERIOD),
      call('stranger', 'delete', `/listings/${id}`),
    ]);
    expect(answers.map(({ status }) => status)).toEqual(Array(9).fill(404));
  });
});

describe.each(CATEGORIES)('a listing in %s', (slug, unitType, policies) => {
  test('is saved unfinished, finished later and sent for review, and is neither public nor bookable', async () => {
    const { id } = ensure(await draft('owner', company, slug), 201).body.data;
    const read = async () =>
      ensure(await call('owner', 'get', `/listings/${id}`), 200).body.data;
    expect(await read()).toMatchObject({
      status: 'DRAFT',
      partner_id: company,
      slug: expect.any(String),
    });

    const { unitId } = await completeListing(app, {
      token: p.owner.token,
      listingId: id,
      cityId,
      unitType,
      policies,
    });
    ensure(
      await call('owner', 'post', '/availability/blackouts', {
        listingId: id,
        dateFrom: dayFromToday(20),
        dateTo: dayFromToday(21),
      }),
      201,
    );
    const ready = ensure(
      await call('owner', 'get', `/listings/${id}/completeness`),
      200,
    ).body.data;
    expect(ready.issues).toEqual([]);

    expect(
      (await call('owner', 'post', `/listings/${id}/publish`, PERIOD)).status,
    ).toBe(403);
    ensure(
      await call('owner', 'post', `/listings/${id}/submit-for-review`, PERIOD),
      200,
    );

    const approval = await call(
      'admin',
      'patch',
      `/listings/admin/${id}/moderation-status`,
      { status: 'APPROVED' },
    );
    expect(approval.status).toBe(409);
    expect(approval.body.error.code).toBe('COMPANY_NOT_ACTIVE');
    expect((await read()).status).toBe('PENDING_REVIEW');

    expect((await call(null, 'get', `/listings/${id}`)).status).toBe(404);
    expect((await holdUnit(unitId)).status).toBe(404);
    const { body } = await call(
      null,
      'get',
      `/search?q=${encodeURIComponent(`Prepared ${slug}`)}`,
    );
    expect(body.data.map((found) => found.id)).not.toContain(id);
  });
});

describe('promotions', () => {
  test('none starts for a company that is not active', async () => {
    const { id } = await preparedListing('owner', company);

    const paid = await promote(id, { markPaidNow: true });
    expect(paid.status).toBe(409);
    expect(paid.body.error.code).toBe('PROMOTION_COMPANY_NOT_ACTIVE');

    // An agreement may be written down; it starts only after the approval.
    const agreed = ensure(await promote(id), 201).body.data;
    ensure(
      await call('admin', 'post', `/advertising/admin/${agreed.id}/mark-paid`),
      200,
    );
    const start = await call(
      'admin',
      'post',
      `/advertising/admin/${agreed.id}/approve`,
    );
    expect(start.status).toBe(409);
    expect(start.body.error.code).toBe('PROMOTION_COMPANY_NOT_ACTIVE');
    const [[{ active }]] = await pool.query(
      `SELECT COUNT(*) AS active FROM advertisements a
       JOIN advertisement_statuses s ON s.id = a.status_id
       WHERE a.listing_id = ? AND s.code IN ('ACTIVE', 'SCHEDULED')`,
      [id],
    );
    expect(active).toBe(0);
  });
});

describe('the approval', () => {
  test('two at once make one company, keep everything and publish nothing', async () => {
    const unfinished = ensure(await draft('owner', company, 'villas'), 201).body
      .data.id;
    const finished = await preparedListing('owner', company);
    ensure(
      await call(
        'owner',
        'post',
        `/listings/${finished.id}/submit-for-review`,
        PERIOD,
      ),
      200,
    );
    const state = async () => ({
      members: await members(company),
      roles: (
        await pool.query(
          'SELECT user_id, role_id FROM role_user WHERE user_id IN (?) ORDER BY 1, 2',
          [[p.owner.userId, p.manager.userId, p.employee.userId]],
        )
      )[0],
      companies: (
        await pool.query(
          'SELECT id, slug, display_name, website, logo_media_id FROM partners WHERE owner_user_id = ?',
          [p.owner.userId],
        )
      )[0],
      listings: (
        await pool.query(
          `SELECT l.id, l.slug, s.code, l.moderation_status_id, l.published_at, l.updated_at,
                  (SELECT COUNT(*) FROM media m WHERE m.mediable_type = 'listing' AND m.mediable_id = l.id) AS photos,
                  (SELECT COUNT(*) FROM bookable_units bu WHERE bu.listing_id = l.id) AS units
           FROM listings l JOIN listing_statuses s ON s.id = l.status_id
           WHERE l.partner_id = ? ORDER BY l.id`,
          [company],
        )
      )[0],
    });
    const before = await state();
    expect(before.companies).toHaveLength(1);

    const answers = await Promise.all([
      decide(company, 'APPROVED'),
      decide(company, 'APPROVED'),
    ]);
    // The owner is told once, so the second one is refused (Phase 03.4).
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);

    expect(await state()).toEqual(before);
    expect(await myCompanies('owner')).toEqual([
      expect.objectContaining({ partner_id: company, standing: 'ACTIVE' }),
    ]);
    const guestAnswers = await Promise.all(
      [unfinished, finished.id].map((id) =>
        call(null, 'get', `/listings/${id}`),
      ),
    );
    expect(guestAnswers.map(({ status }) => status)).toEqual([404, 404]);

    // The listing's own review is what publishes it, and opens booking.
    ensure(
      await call(
        'admin',
        'patch',
        `/listings/admin/${finished.id}/moderation-status`,
        { status: 'APPROVED' },
      ),
      200,
    );
    ensure(await call(null, 'get', `/listings/${finished.id}`), 200);
    const held = rememberHoldQuotes(
      ensure(await holdUnit(finished.unitId), 201),
    );
    ensure(
      await call('guest', 'post', '/bookings', {
        items: [quotedItem(held.body.data.items[0].hold_ids, { guests: [] })],
        guestContactSnapshot: {
          fullName: 'Guest',
          email: 'guest@example.test',
        },
      }),
      201,
    );
    expect((await promote(finished.id, { markPaidNow: true })).status).toBe(
      201,
    );
  });
});
