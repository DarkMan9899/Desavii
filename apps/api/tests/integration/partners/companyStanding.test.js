/**
 * Phase 03.1 — company status protects publication and booking.
 *
 * Only an approved company that is not suspended has public listings and
 * takes new holds and bookings; everything it already has stays, and no
 * listing changes its own status because of it. Suspending and restoring is
 * only for approved companies, so it can never stand in for an approval.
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
import { setFixtureUnitPrices } from '../helpers/publishFixtureListing.js';
import { signIn } from '../helpers/signIn.js';
import {
  addMember,
  assignCompanies,
  createBooking,
  createCompany,
  createListing,
  createReview,
  lookupId,
} from '../helpers/companyRecords.js';

const API = '/api/v1';
const PASSWORD = 'CompanyStanding!2027';
const GUEST_CONTACT = { fullName: 'Guest', email: 'guest@example.test' };
// Long enough for a request that is not waiting for a lock to be answered.
const SETTLE_MS = 400;

// Every state a company can be in that is not "approved and not suspended".
const INELIGIBLE = [
  ['suspended', 'APPROVED', 'FLAGGED'],
  ['rejected after an approval', 'REJECTED', 'APPROVED'],
  ['rejected and suspended', 'REJECTED', 'FLAGGED'],
  ['rejected, never approved', 'REJECTED', 'PENDING'],
  ['waiting for review', 'PENDING', 'PENDING'],
  ['waiting, but once restored', 'PENDING', 'APPROVED'],
  ['asked for changes', 'NEEDS_CHANGES', 'PENDING'],
  ['a draft', 'DRAFT', 'PENDING'],
];

const p = {};
let pool;
let company;
let listing;
let slug;
let nextDay = 40;

async function account(label, prepare = async () => {}) {
  const email = `standing-${label}-${Date.now()}@example.test`;
  const res = await registerAccount(app, {
    email,
    password: PASSWORD,
    firstName: 'Standing',
    lastName: label,
  });
  const userId = res.body.data.user.id;
  await prepare(userId);
  const session = await signIn(app, { email, password: PASSWORD });
  return { userId, email, token: session.body.data.access_token };
}

async function grantRole(userId, code) {
  await pool.query(
    'INSERT INTO role_user (user_id, role_id) SELECT ?, id FROM roles WHERE code = ?',
    [userId, code],
  );
}

function call(who, method, path, body) {
  const req = request(app)[method](`${API}${path}`);
  if (who) req.set('Authorization', `Bearer ${p[who].token}`);
  return body === undefined ? req : req.send(body);
}

async function setStatus(partnerId, verification, moderation) {
  await pool.query(
    `UPDATE partners SET verification_status_id = ?, moderation_status_id = ?
     WHERE id = ?`,
    [
      await lookupId('moderation_statuses', verification),
      await lookupId('moderation_statuses', moderation),
      partnerId,
    ],
  );
}

async function statusOf(partnerId) {
  const [[row]] = await pool.query(
    `SELECT v.code AS verification, m.code AS moderation
     FROM partners p
     JOIN moderation_statuses v ON v.id = p.verification_status_id
     JOIN moderation_statuses m ON m.id = p.moderation_status_id
     WHERE p.id = ?`,
    [partnerId],
  );
  return [row.verification, row.moderation];
}

async function listingStatus(id) {
  const [[row]] = await pool.query(
    `SELECT s.code FROM listings l JOIN listing_statuses s ON s.id = l.status_id
     WHERE l.id = ?`,
    [id],
  );
  return row.code;
}

async function bookingCount(partnerId) {
  const [[{ total }]] = await pool.query(
    'SELECT COUNT(*) AS total FROM bookings WHERE partner_id = ?',
    [partnerId],
  );
  return total;
}

/** One free night nobody else in this file uses. */
function freeNight() {
  nextDay += 2;
  const day = (offset) =>
    new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  return { dateFrom: day(nextDay), dateTo: day(nextDay + 1) };
}

async function hold(unitId = listing.unitIds[0], night = freeNight()) {
  return rememberHoldQuotes(
    await call('customer', 'post', '/booking-holds', {
      items: [{ bookableUnitId: unitId, quantity: 1, ...night }],
    }),
  );
}

function book(held) {
  return call('customer', 'post', '/bookings', {
    items: [quotedItem(held.body.data.items[0].hold_ids, { guests: [] })],
    guestContactSnapshot: GUEST_CONTACT,
  });
}

function decide(who, partnerId, kind, status, extra = {}) {
  return call(who, 'patch', `/partners/admin/${partnerId}/${kind}-status`, {
    status,
    // Read only where the decision needs a reason.
    reviewNote: 'Reported by guests.',
    ...extra,
  });
}

const idsOf = (res) => res.body.data.map(({ id }) => id);

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  pool = getMysqlPool();
  const admin = await signIn(app, DEV_CREDENTIALS.admin);
  p.admin = { token: admin.body.data.access_token };
  p.moderator = await account('moderator', (id) => grantRole(id, 'MODERATOR'));
  p.customer = await account('customer');
  p.owner = await account('owner', async (id) => {
    company = await createCompany('Standing Hotels', id);
  });
  p.employee = await account('employee', (id) =>
    addMember(company, id, 'BOOKING_MANAGER'),
  );
  p.manager = await account('manager', (id) => assignCompanies(id, [company]));
  listing = await createListing(company, {
    titles: { en: 'Standing Hotel' },
    unitCapacities: [2],
  });
  await setFixtureUnitPrices(listing.id);
  const [[row]] = await pool.query('SELECT slug FROM partners WHERE id = ?', [
    company,
  ]);
  slug = row.slug;
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('what guests see and may do', () => {
  test('an active company is public, in the directory and bookable', async () => {
    const page = await call(null, 'get', `/listings/${listing.id}`);
    expect(page.status).toBe(200);
    expect(page.body.data.company.slug).toBe(slug);
    const search = await call(null, 'get', `/search?partnerId=${company}`);
    expect(idsOf(search)).toEqual([listing.id]);
    expect((await call(null, 'get', `/partners/${slug}`)).status).toBe(200);
    expect((await hold()).status).toBe(201);
  });

  test.each(INELIGIBLE)(
    'a company that is %s has no public listing and takes no hold',
    async (_, verification, moderation) => {
      await setStatus(company, verification, moderation);
      try {
        const pages = [
          `/listings/${listing.id}`,
          `/listings/${listing.id}/media`,
          `/listings/${listing.id}/menu`,
          `/listings/${listing.id}/catalog`,
          `/listings/${listing.id}/opening-hours`,
          `/availability/${listing.id}/units`,
          `/availability/${listing.id}`,
          `/reviews?listingId=${listing.id}`,
          `/partners/${slug}`,
          `/partners/${slug}/listings`,
        ];
        const answers = await Promise.all(
          pages.map(async (path) => [
            path,
            (await call(null, 'get', path)).status,
          ]),
        );
        expect(answers).toEqual(pages.map((path) => [path, 404]));

        const lists = [
          `/search?partnerId=${company}`,
          `/search/listings?partnerId=${company}`,
          `/search/map?partnerId=${company}`,
          '/search/suggestions?q=Standing',
          `/listings?partnerId=${company}`,
        ];
        const found = await Promise.all(
          lists.map(async (path) => [
            path,
            idsOf(await call(null, 'get', path)),
          ]),
        );
        expect(found).toEqual(lists.map((path) => [path, []]));

        const refused = await hold();
        expect(refused.status).toBe(404);
        expect(
          (
            await call('customer', 'post', '/favorites', {
              listingId: listing.id,
            })
          ).status,
        ).toBe(404);
        expect(await listingStatus(listing.id)).toBe('PUBLISHED');
      } finally {
        await setStatus(company, 'APPROVED', 'APPROVED');
      }
      expect((await call(null, 'get', `/listings/${listing.id}`)).status).toBe(
        200,
      );
    },
  );

  test('the listing of another company is not affected', async () => {
    const other = await createCompany('Standing Neighbour', p.owner.userId);
    const theirs = await createListing(other, { titles: { en: 'Neighbour' } });
    await setStatus(company, 'APPROVED', 'FLAGGED');
    const page = await call(null, 'get', `/listings/${theirs.id}`);
    await setStatus(company, 'APPROVED', 'APPROVED');
    expect(page.status).toBe(200);
  });
});

describe('holds taken before the company lost its standing', () => {
  test.each([
    ['suspended', 'moderation', 'FLAGGED', 'APPROVED'],
    ['rejected', 'verification', 'REJECTED', 'APPROVED'],
  ])(
    '%s: the hold makes no booking, and can again once the company is back',
    async (_, kind, lose, regain) => {
      const held = await hold();
      const before = await bookingCount(company);
      expect((await decide('moderator', company, kind, lose)).status).toBe(200);

      expect((await book(held)).status).toBe(404);
      expect(await bookingCount(company)).toBe(before);

      expect((await decide('moderator', company, kind, regain)).status).toBe(
        200,
      );
      expect((await book(held)).status).toBe(201);
    },
  );

  test('a booking sent while the suspension is being written waits for it, then is refused', async () => {
    const held = await hold();
    const before = await bookingCount(company);
    const decision = await pool.getConnection();
    try {
      await decision.beginTransaction();
      await decision.query('SELECT id FROM partners WHERE id = ? FOR UPDATE', [
        company,
      ]);
      await decision.query(
        `UPDATE partners SET moderation_status_id =
           (SELECT id FROM moderation_statuses WHERE code = 'FLAGGED')
         WHERE id = ?`,
        [company],
      );
      let isAnswered = false;
      const booking = book(held).then((res) => {
        isAnswered = true;
        return res;
      });
      await new Promise((resolve) => {
        setTimeout(resolve, SETTLE_MS);
      });
      expect(isAnswered).toBe(false);
      await decision.commit();
      expect((await booking).status).toBe(404);
      expect(await bookingCount(company)).toBe(before);
    } finally {
      await decision.rollback();
      decision.release();
      await setStatus(company, 'APPROVED', 'APPROVED');
    }
  });

  test('a suspension sent while a booking is being written waits for it', async () => {
    const booking = await pool.getConnection();
    try {
      await booking.beginTransaction();
      await booking.query('SELECT id FROM partners WHERE id = ? FOR SHARE', [
        company,
      ]);
      let isAnswered = false;
      const suspension = decide(
        'moderator',
        company,
        'moderation',
        'FLAGGED',
      ).then((res) => {
        isAnswered = true;
        return res;
      });
      await new Promise((resolve) => {
        setTimeout(resolve, SETTLE_MS);
      });
      expect(isAnswered).toBe(false);
      await booking.commit();
      expect((await suspension).status).toBe(200);
    } finally {
      await booking.rollback();
      booking.release();
      await setStatus(company, 'APPROVED', 'APPROVED');
    }
  });
});

describe('what an ineligible company keeps', () => {
  test.each([
    ['suspended', 'APPROVED', 'FLAGGED', 'SUSPENDED'],
    ['rejected after an approval', 'REJECTED', 'APPROVED', 'NOT_APPROVED'],
  ])(
    '%s: workspace, bookings, messages and cancellation still work',
    async (_, verification, moderation, standing) => {
      const requests = await Promise.all(
        ['PENDING_VENDOR', 'CONFIRMED', 'CONFIRMED'].map((status) =>
          createBooking({
            partnerId: company,
            listing,
            customerUserId: p.customer.userId,
            status,
            ...freeNight(),
          }),
        ),
      );
      const [toConfirm, toCancel, confirmed] = requests;
      await setStatus(company, verification, moderation);
      try {
        for (const who of ['owner', 'employee']) {
          // eslint-disable-next-line no-await-in-loop -- one person at a time
          const mine = await call(who, 'get', '/partners/mine');
          expect(mine.body.data).toContainEqual(
            expect.objectContaining({ partner_id: company, standing }),
          );
        }
        const assigned = await call(
          'manager',
          'get',
          '/managers/mine/companies',
        );
        expect(assigned.body.data).toEqual([
          expect.objectContaining({ partner_id: company, standing }),
        ]);
        expect(
          (await call('owner', 'get', `/listings/${listing.id}`)).status,
        ).toBe(200);
        expect(
          (await call('owner', 'get', `/partners/${company}/dashboard`)).status,
        ).toBe(200);

        for (const { id } of requests) {
          // eslint-disable-next-line no-await-in-loop -- one booking at a time
          const seen = await call('customer', 'get', `/bookings/${id}`);
          expect(seen.status).toBe(200);
          expect(seen.body.data.listing_is_public).toBe(false);
        }
        expect(
          (await call('owner', 'post', `/bookings/${toConfirm.id}/confirm`, {}))
            .status,
        ).toBe(200);
        const conversation = await call(
          'customer',
          'post',
          '/messaging/conversations',
          {
            contextType: 'booking',
            contextId: confirmed.id,
            participantUserIds: [p.owner.userId],
          },
        );
        expect(conversation.status).toBe(201);
        const messages = `/messaging/conversations/${conversation.body.data.id}/messages`;
        for (const who of ['customer', 'owner']) {
          // eslint-disable-next-line no-await-in-loop -- a question, then its answer
          const sent = await call(who, 'post', messages, { body: 'Hello' });
          expect(sent.status).toBe(201);
        }
        expect(
          (
            await call('customer', 'post', `/bookings/${toCancel.id}/cancel`, {
              reason: 'Plans changed',
            })
          ).status,
        ).toBe(200);
      } finally {
        await setStatus(company, 'APPROVED', 'APPROVED');
      }
    },
  );

  // Phase 03.3: to correct what was prepared and send it again.
  test('a company that was rejected without an approval has its workspace', async () => {
    let waiting;
    const owner = await account('applicant', async (id) => {
      waiting = await createCompany('Standing Applicant', id, {
        verificationStatus: 'PENDING',
      });
      await setStatus(waiting, 'REJECTED', 'PENDING');
    });
    p.applicant = owner;
    const mine = await call('applicant', 'get', '/partners/mine');
    expect(mine.body.data).toEqual([
      expect.objectContaining({
        partner_id: waiting,
        verification_status: 'REJECTED',
        standing: 'NOT_APPROVED',
      }),
    ]);
  });

  test('a review stays with its author while the listing is hidden', async () => {
    const booking = await createBooking({
      partnerId: company,
      listing,
      customerUserId: p.customer.userId,
      status: 'COMPLETED',
      dateFrom: '2026-05-01',
      dateTo: '2026-05-02',
    });
    const id = await createReview({
      booking,
      listing,
      customerUserId: p.customer.userId,
      rating: 5,
    });
    await setStatus(company, 'APPROVED', 'FLAGGED');
    const mine = await call('customer', 'get', '/reviews/mine');
    await setStatus(company, 'APPROVED', 'APPROVED');
    expect(mine.body.data).toContainEqual(
      expect.objectContaining({ id, listing_is_public: false }),
    );
    const shown = await call(null, 'get', `/reviews?listingId=${listing.id}`);
    expect(idsOf(shown)).toEqual([id]);
  });
});

describe.each(['admin', 'moderator'])('decisions by the %s', (who) => {
  test.each(['DRAFT', 'PENDING', 'NEEDS_CHANGES', 'REJECTED'])(
    'a company in %s can be neither suspended nor restored',
    async (verification) => {
      const id = await createCompany(`Standing ${who}`, p.owner.userId);
      await setStatus(id, verification, 'PENDING');
      for (const status of ['FLAGGED', 'APPROVED']) {
        // eslint-disable-next-line no-await-in-loop -- in this order
        const res = await decide(who, id, 'moderation', status);
        expect(res.status).toBe(409);
        expect(res.body.error.code).toBe('COMPANY_NOT_APPROVED');
      }
      expect(await statusOf(id)).toEqual([verification, 'PENDING']);
    },
  );

  test('suspending and restoring changes no listing', async () => {
    const id = await createCompany(`Standing States ${who}`, p.owner.userId);
    const statuses = ['PUBLISHED', 'DRAFT', 'PENDING_REVIEW', 'UNPUBLISHED'];
    const listings = [];
    for (const status of statuses) {
      listings.push(
        // eslint-disable-next-line no-await-in-loop -- one listing at a time
        await createListing(id, { titles: { en: status }, status }),
      );
    }
    for (const status of ['FLAGGED', 'APPROVED']) {
      // eslint-disable-next-line no-await-in-loop -- in this order
      expect((await decide(who, id, 'moderation', status)).status).toBe(200);
      // eslint-disable-next-line no-await-in-loop -- after each decision
      const now = await Promise.all(listings.map((l) => listingStatus(l.id)));
      expect(now).toEqual(statuses);
    }
    const shown = await call(null, 'get', `/search?partnerId=${id}`);
    expect(idsOf(shown)).toEqual([listings[0].id]);
  });

  test('approving again does not lift a suspension; restoring does', async () => {
    const id = await createCompany(`Standing Again ${who}`, p.owner.userId);
    await decide(who, id, 'moderation', 'FLAGGED');
    await decide(who, id, 'verification', 'REJECTED', { reviewNote: 'Note' });
    expect((await decide(who, id, 'moderation', 'APPROVED')).status).toBe(409);
    await decide(who, id, 'verification', 'APPROVED');
    expect(await statusOf(id)).toEqual(['APPROVED', 'FLAGGED']);
    expect((await decide(who, id, 'moderation', 'APPROVED')).status).toBe(200);
    expect(await statusOf(id)).toEqual(['APPROVED', 'APPROVED']);
  });

  test('approving a company approves none of its listings', async () => {
    const id = await createCompany(`Standing First ${who}`, p.owner.userId);
    await setStatus(id, 'PENDING', 'PENDING');
    const waiting = await createListing(id, {
      titles: { en: 'Waiting' },
      status: 'PENDING_REVIEW',
      moderationStatus: 'PENDING',
    });
    expect((await decide(who, id, 'verification', 'APPROVED')).status).toBe(
      200,
    );
    expect(await statusOf(id)).toEqual(['APPROVED', 'APPROVED']);
    expect(await listingStatus(waiting.id)).toBe('PENDING_REVIEW');
    expect((await call(null, 'get', `/listings/${waiting.id}`)).status).toBe(
      404,
    );
  });

  test('a listing of a suspended company cannot be approved, but can be returned', async () => {
    const id = await createCompany(`Standing Queue ${who}`, p.owner.userId);
    const waiting = await createListing(id, {
      titles: { en: 'In the queue' },
      status: 'PENDING_REVIEW',
      moderationStatus: 'PENDING',
    });
    await decide(who, id, 'moderation', 'FLAGGED');
    const path = `/listings/admin/${waiting.id}/moderation-status`;
    const approval = await call(who, 'patch', path, { status: 'APPROVED' });
    expect(approval.status).toBe(409);
    expect(approval.body.error.code).toBe('COMPANY_NOT_ACTIVE');
    expect(await listingStatus(waiting.id)).toBe('PENDING_REVIEW');

    const returned = await call(who, 'patch', path, {
      status: 'REJECTED',
      notes: 'Add photos',
    });
    expect(returned.status).toBe(200);
    expect(await listingStatus(waiting.id)).toBe('DRAFT');
  });
});

describe('publication by other ways', () => {
  test('neither publishing nor reviving an expired listing works for a suspended company', async () => {
    const id = await createCompany('Standing Publish', p.owner.userId);
    const unpublished = await createListing(id, {
      titles: { en: 'Unpublished' },
      status: 'UNPUBLISHED',
    });
    const expired = await createListing(id, {
      titles: { en: 'Expired' },
      status: 'UNPUBLISHED',
      expiresInDays: -1,
      isFrozen: true,
    });
    await setStatus(id, 'APPROVED', 'FLAGGED');
    const period = { publicationPeriodDays: 90 };
    const answers = [
      await call(
        'admin',
        'post',
        `/listings/${unpublished.id}/publish`,
        period,
      ),
      await call('owner', 'post', `/listings/${expired.id}/renew`, period),
    ];
    answers.forEach((res) => {
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('COMPANY_NOT_ACTIVE');
    });
    expect(await listingStatus(unpublished.id)).toBe('UNPUBLISHED');
    expect(await listingStatus(expired.id)).toBe('UNPUBLISHED');
  });
});
