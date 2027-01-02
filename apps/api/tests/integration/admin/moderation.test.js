/**
 * What a Moderator works with: decisions that never replace a colleague's
 * unseen, reports that end with a decision, the content of listings nobody
 * else can see yet, the waiting counts and the decisions already made.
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
import { registerAccount } from '../helpers/registerAccount.js';
import { signIn } from '../helpers/signIn.js';
import {
  createBooking,
  createCompany,
  createListing,
  createReview,
} from '../helpers/companyRecords.js';

const PASSWORD = 'Moderation-Pass1!';
const RUN = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const STAFF = {
  moderator: 'MODERATOR',
  colleague: 'MODERATOR',
  support: 'SUPPORT',
};

const people = {};
let companyId;
let listing;

const emailOf = (label) => `moderation-${label}-${RUN}@example.test`;

async function register(label) {
  const credentials = { email: emailOf(label), password: PASSWORD };
  const res = await registerAccount(app, {
    ...credentials,
    firstName: 'Mod',
    lastName: label,
  });
  const { access_token: accessToken, user } = res.body.data;
  people[label] = { accessToken, id: user.id };
  if (!STAFF[label]) return;
  await getMysqlPool().query(
    `INSERT INTO role_user (user_id, role_id)
     SELECT ?, id FROM roles WHERE code = ?`,
    [user.id, STAFF[label]],
  );
  const signedIn = await signIn(app, credentials);
  people[label].accessToken = signedIn.body.data.access_token;
}

function call(who, method, path, body) {
  const req = request(app)
    [method](`/api/v1${path}`)
    .set('Accept-Language', 'ru');
  if (who) req.set('Authorization', `Bearer ${people[who].accessToken}`);
  return req.send(body);
}

const get = (who, path) => call(who, 'get', path);
const patch = (who, path, body) => call(who, 'patch', path, body);

const LISTING_PATH = (id) => `/listings/admin/${id}`;
const COMPANY_PATH = (id) => `/partners/admin/${id}`;
const REVIEW_PATH = (id) => `/reviews/admin/${id}`;

const waitingListing = (title) =>
  createListing(companyId, {
    titles: { en: title, ru: `${title} (ru)` },
    status: 'PENDING_REVIEW',
    moderationStatus: 'PENDING',
  });

async function newReview(status = 'APPROVED') {
  const booking = await createBooking({
    partnerId: companyId,
    listing,
    customerUserId: people.customer.id,
    status: 'COMPLETED',
    dateFrom: '2026-01-10',
    dateTo: '2026-01-12',
  });
  return createReview({
    booking,
    listing,
    customerUserId: people.customer.id,
    rating: 2,
    status,
  });
}

const report = (who, reviewId) =>
  call(who, 'post', `/reviews/${reviewId}/report`, { reasonCode: 'SPAM' });

async function countRows(table, where, params) {
  const [[row]] = await getMysqlPool().query(
    `SELECT COUNT(*) AS total FROM ${table} WHERE ${where}`,
    params,
  );
  return Number(row.total);
}

const countDecisionRecords = (action, targetId) =>
  countRows('audit_logs', 'action = ? AND target_id = ?', [action, targetId]);

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  for (const label of [
    'owner',
    'customer',
    'reporter',
    'moderator',
    'colleague',
    'support',
  ]) {
    // eslint-disable-next-line no-await-in-loop -- accounts one by one
    await register(label);
  }
  companyId = await createCompany(`Moderated ${RUN}`, people.owner.id);
  listing = await createListing(companyId, {
    titles: { en: `Lake House ${RUN}`, ru: `Дом у озера ${RUN}` },
  });
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('a decision on a record that changed meanwhile', () => {
  test('a listing a colleague has just returned is not approved unseen', async () => {
    const { id } = await waitingListing('Changed Listing');
    const seen = (await get('moderator', LISTING_PATH(id))).body.data
      .updated_at;
    const first = await patch(
      'colleague',
      `${LISTING_PATH(id)}/moderation-status`,
      { status: 'REJECTED', notes: 'Add photos.', seenUpdatedAt: seen },
    );
    expect(first.status).toBe(200);
    // The company sends it again: the same status, other content.
    await getMysqlPool().query(
      `UPDATE listings l
       JOIN listing_statuses s ON s.code = 'PENDING_REVIEW'
       SET l.status_id = s.id, l.updated_at = DATE_ADD(l.updated_at, INTERVAL 1 SECOND)
       WHERE l.id = ?`,
      [id],
    );

    const late = await patch(
      'moderator',
      `${LISTING_PATH(id)}/moderation-status`,
      { status: 'REJECTED', notes: 'Too late.', seenUpdatedAt: seen },
    );
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('RECORD_CHANGED');
    expect(
      await countDecisionRecords('listing.moderation_status_changed', id),
    ).toBe(1);
  });

  test('two moderators deciding on one application at once: one decision stands, the other is refused', async () => {
    const id = await createCompany('Raced Company', people.owner.id, {
      verificationStatus: 'PENDING',
    });
    const seen = (await get('moderator', COMPANY_PATH(id))).body.data
      .updated_at;
    const path = `${COMPANY_PATH(id)}/verification-status`;
    const answers = await Promise.all([
      patch('moderator', path, { status: 'APPROVED', seenUpdatedAt: seen }),
      patch('colleague', path, {
        status: 'REJECTED',
        reviewNote: 'Not a real company.',
        seenUpdatedAt: seen,
      }),
    ]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    const winner = answers.find(({ status }) => status === 200);
    const stored = (await get('moderator', COMPANY_PATH(id))).body.data;
    expect(stored.verification_status).toBe(
      winner.body.data.verification_status,
    );
    expect(
      await countDecisionRecords('partner.verification_status_changed', id),
    ).toBe(1);
  });

  test('two moderators deciding on one review at once: one decision stands, the other is refused', async () => {
    const id = await newReview('PENDING');
    const seen = (await get('moderator', REVIEW_PATH(id))).body.data.updated_at;
    const path = `${REVIEW_PATH(id)}/moderation-status`;
    const answers = await Promise.all([
      patch('moderator', path, { status: 'APPROVED', seenUpdatedAt: seen }),
      patch('colleague', path, { status: 'REJECTED', seenUpdatedAt: seen }),
    ]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(
      await countDecisionRecords('review.moderation_status_changed', id),
    ).toBe(1);
  });

  test('a company hidden by a colleague is not shown again by a stale page', async () => {
    const id = await createCompany('Hidden Company', people.owner.id);
    const seen = (await get('moderator', COMPANY_PATH(id))).body.data
      .updated_at;
    const path = `${COMPANY_PATH(id)}/moderation-status`;
    const hidden = await patch('colleague', path, {
      status: 'FLAGGED',
      reviewNote: 'Reported by guests.',
      seenUpdatedAt: seen,
    });
    expect(hidden.status).toBe(200);
    const stale = await patch('moderator', path, {
      status: 'APPROVED',
      seenUpdatedAt: seen,
    });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('RECORD_CHANGED');
  });

  test('the version of the answer is accepted for the next decision', async () => {
    const id = await newReview();
    const path = `${REVIEW_PATH(id)}/moderation-status`;
    const first = await patch('moderator', path, { status: 'REJECTED' });
    const second = await patch('moderator', path, {
      status: 'APPROVED',
      seenUpdatedAt: first.body.data.updated_at,
    });
    expect(second.status).toBe(200);
  });

  test('something that is not a moment in time is refused (422)', async () => {
    const id = await newReview();
    const res = await patch(
      'moderator',
      `${REVIEW_PATH(id)}/moderation-status`,
      { status: 'REJECTED', seenUpdatedAt: 'yesterday' },
    );
    expect(res.status).toBe(422);
  });
});

describe('reports end with a decision', () => {
  test('keeping a reported review closes its reports and tells the author nothing', async () => {
    const id = await newReview();
    await report('reporter', id);
    await report('owner', id);
    const open = (await get('moderator', REVIEW_PATH(id))).body.data;
    expect(open).toMatchObject({ report_count: 2, open_report_count: 2 });

    const kept = await patch(
      'moderator',
      `${REVIEW_PATH(id)}/moderation-status`,
      { status: 'APPROVED', notes: 'The report is unfounded.' },
    );
    expect(kept.status).toBe(200);
    expect(kept.body.data).toMatchObject({
      status: 'APPROVED',
      report_count: 2,
      open_report_count: 0,
      moderated_by_name: 'Mod moderator',
    });
    const [rows] = await getMysqlPool().query(
      'SELECT resolved_by FROM review_reports WHERE review_id = ?',
      [id],
    );
    expect(rows.map((row) => row.resolved_by)).toEqual([
      people.moderator.id,
      people.moderator.id,
    ]);
    expect(
      await countRows('notifications', 'event_type = ? AND resource_id = ?', [
        'review.rejected',
        id,
      ]),
    ).toBe(0);
  });

  test('the author hears of a rejection once, not each time it is confirmed', async () => {
    const id = await newReview();
    const path = `${REVIEW_PATH(id)}/moderation-status`;
    await patch('moderator', path, { status: 'REJECTED' });
    await patch('moderator', path, { status: 'REJECTED' });
    expect(
      await countRows('notifications', 'event_type = ? AND resource_id = ?', [
        'review.rejected',
        id,
      ]),
    ).toBe(1);
  });

  test('sending a review back to waiting leaves its reports open', async () => {
    const id = await newReview();
    await report('reporter', id);
    const res = await patch(
      'moderator',
      `${REVIEW_PATH(id)}/moderation-status`,
      { status: 'PENDING' },
    );
    expect(res.body.data.open_report_count).toBe(1);
  });

  test('the reports list shows the open ones; the answered stay findable', async () => {
    const open = await newReview();
    const answered = await newReview();
    await report('reporter', open);
    await report('reporter', answered);
    await patch('moderator', `${REVIEW_PATH(answered)}/moderation-status`, {
      status: 'APPROVED',
    });
    const ids = async (query) =>
      (
        await get('moderator', `/reviews/admin?${query}&limit=100`)
      ).body.data.map(({ id }) => id);
    const openIds = await ids('hasOpenReports=true');
    expect(openIds).toContain(open);
    expect(openIds).not.toContain(answered);
    expect(await ids('hasReports=true')).toEqual(
      expect.arrayContaining([open, answered]),
    );
  });
});

describe('finding a record', () => {
  const titles = async (path) => {
    const res = await get('moderator', path);
    expect(res.status).toBe(200);
    return res.body.data;
  };

  test('a listing is found by its title in any language and shown in the reader’s', async () => {
    const found = await titles(
      `/listings/admin?keyword=${encodeURIComponent(`Lake House ${RUN}`)}`,
    );
    expect(found.map(({ title }) => title)).toEqual([`Дом у озера ${RUN}`]);
  });

  test('listings are narrowed to one company and one category', async () => {
    const [[category]] = await getMysqlPool().query(
      "SELECT id FROM listing_categories WHERE slug = 'hotels'",
    );
    await getMysqlPool().query('INSERT INTO listing_category_listing SET ?', [
      { listing_id: listing.id, category_id: category.id },
    ]);
    const ofCompany = await titles(
      `/listings/admin?partnerId=${companyId}&limit=100`,
    );
    expect(ofCompany.length).toBeGreaterThan(1);
    expect(ofCompany.every((row) => Number(row.partner_id) === companyId)).toBe(
      true,
    );
    const inCategory = await titles(
      `/listings/admin?partnerId=${companyId}&categoryId=${category.id}`,
    );
    expect(inCategory.map(({ id }) => id)).toEqual([listing.id]);
  });

  test('reviews are found by listing title, by company and by rating', async () => {
    const id = await newReview();
    const reviews = (query) => titles(`/reviews/admin?limit=100&${query}`);
    const byTitle = await reviews(
      `keyword=${encodeURIComponent(`Lake House ${RUN}`)}`,
    );
    expect(byTitle.map((row) => row.id)).toContain(id);
    expect(byTitle.find((row) => row.id === id)).toMatchObject({
      listing_title: `Дом у озера ${RUN}`,
      partner_id: companyId,
      partner_name: `Moderated ${RUN}`,
    });
    const ofCompany = await reviews(`partnerId=${companyId}&rating=2`);
    expect(ofCompany.map((row) => row.id)).toContain(id);
    expect(await reviews(`partnerId=${companyId}&rating=5`)).toEqual([]);
    const ofListing = await reviews(`listingId=${listing.id}`);
    expect(ofListing.map((row) => row.id)).toContain(id);
  });
});

describe('the content of a listing that waits for review', () => {
  const contentPaths = (id) => [
    `/availability/${id}/units`,
    `/listings/${id}/menu`,
    `/listings/${id}/catalog`,
    `/listings/${id}/opening-hours`,
  ];

  test('a moderator reads all of it; a visitor and another customer none', async () => {
    const { id } = await waitingListing('Unseen Content');
    for (const path of contentPaths(id)) {
      // eslint-disable-next-line no-await-in-loop -- one endpoint at a time
      const [moderator, customer, visitor] = await Promise.all([
        get('moderator', path),
        get('customer', path),
        get(null, path),
      ]);
      expect([path, moderator.status]).toEqual([path, 200]);
      expect([path, customer.status]).toEqual([path, 404]);
      expect([path, visitor.status]).toEqual([path, 404]);
    }
    const units = await get('moderator', contentPaths(id)[0]);
    expect(units.body.data).toHaveLength(1);
  });

  test('reading it gives no way to book or change it', async () => {
    const { id, unitIds } = await waitingListing('Read Only Content');
    const edit = await patch('moderator', `/availability/units/${unitIds[0]}`, {
      capacity: 5,
    });
    expect([403, 404]).toContain(edit.status);
    const publicPage = await get('moderator', `/listings/${id}`);
    expect(publicPage.status).toBe(404);
  });

  test('a listing that does not exist is 404 for a moderator too', async () => {
    const res = await get('moderator', '/availability/99999999/units');
    expect(res.status).toBe(404);
  });
});

describe('GET /admin/moderation/queues', () => {
  const readQueues = async () =>
    (await get('moderator', '/admin/moderation/queues')).body.data;

  test('counts what waits, and follows each decision', async () => {
    const before = await readQueues();
    const { id: listingId } = await waitingListing('Counted Listing');
    const applicant = await createCompany('Counted Company', people.owner.id, {
      verificationStatus: 'PENDING',
    });
    await newReview('PENDING');
    const reported = await newReview();
    await report('reporter', reported);
    await report('owner', reported);
    expect(await readQueues()).toEqual({
      listings: before.listings + 1,
      companies: before.companies + 1,
      reviews: before.reviews + 1,
      reported_reviews: before.reported_reviews + 1,
    });

    await patch('moderator', `${LISTING_PATH(listingId)}/moderation-status`, {
      status: 'REJECTED',
      notes: 'Add photos.',
    });
    await patch('moderator', `${COMPANY_PATH(applicant)}/verification-status`, {
      status: 'APPROVED',
    });
    await patch('moderator', `${REVIEW_PATH(reported)}/moderation-status`, {
      status: 'REJECTED',
    });
    expect(await readQueues()).toEqual({
      ...before,
      reviews: before.reviews + 1,
    });
  });

  test('a role that moderates nothing gets no numbers; a customer is refused', async () => {
    const support = await get('support', '/admin/moderation/queues');
    expect(support.status).toBe(200);
    expect(support.body.data).toEqual({
      listings: null,
      companies: null,
      reviews: null,
      reported_reviews: null,
    });
    expect((await get('customer', '/admin/moderation/queues')).status).toBe(
      403,
    );
    expect((await get(null, '/admin/moderation/queues')).status).toBe(401);
  });
});

describe('GET /admin/moderation/decisions', () => {
  const read = async (query = '') => {
    const res = await get(
      'moderator',
      `/admin/moderation/decisions?limit=100${query}`,
    );
    expect(res.status).toBe(200);
    return res.body.data;
  };

  // The whole list, page by page: other test files decide on the same day, and
  // one answer never holds more than a page.
  const readAll = async (query) => {
    const rows = [];
    let cursor = '';
    do {
      // eslint-disable-next-line no-await-in-loop -- each page names the next
      const res = await get(
        'moderator',
        `/admin/moderation/decisions?limit=10${query}${cursor && `&cursor=${cursor}`}`,
      );
      expect(res.status).toBe(200);
      rows.push(...res.body.data);
      cursor = res.body.meta.next_cursor;
    } while (cursor);
    return rows;
  };

  test('shows who decided what, why, and about which record', async () => {
    const id = await newReview();
    await patch('colleague', `${REVIEW_PATH(id)}/moderation-status`, {
      status: 'REJECTED',
      notes: 'Insults the staff.',
    });
    const [entry] = await read(`&subject=REVIEW&targetId=${id}`);
    expect(entry).toEqual({
      id: expect.any(Number),
      subject: 'REVIEW',
      action: 'review.moderation_status_changed',
      target_id: id,
      decision: 'REJECTED',
      previous: 'APPROVED',
      notes: 'Insults the staff.',
      closed_reports: 0,
      listing_title: `Дом у озера ${RUN}`,
      company_name: `Moderated ${RUN}`,
      actor_name: 'Mod colleague',
      created_at: expect.any(String),
    });
  });

  test('narrows by subject, result, own decisions and day', async () => {
    const companyDecisions = await read('&subject=COMPANY');
    expect(companyDecisions.length).toBeGreaterThan(0);
    expect(companyDecisions.every(({ subject }) => subject === 'COMPANY')).toBe(
      true,
    );
    const returned = await read('&decision=REJECTED');
    expect(returned.length).toBeGreaterThan(0);
    expect(returned.every(({ decision }) => decision === 'REJECTED')).toBe(
      true,
    );
    const own = await read('&isOwn=true');
    expect(own.length).toBeGreaterThan(0);
    expect(own.every((row) => row.actor_name === 'Mod moderator')).toBe(true);
    expect(await read('&dateTo=2020-01-01')).toEqual([]);
  });

  test('holds only moderation decisions', async () => {
    const actions = new Set((await read()).map(({ action }) => action));
    [...actions].forEach((action) =>
      expect(action).toMatch(
        /^(listing|partner|review)\.(moderation|verification)_status_changed$/,
      ),
    );
  });

  test('pages through without repeating or losing a decision', async () => {
    const all = (await read()).map(({ id }) => id);
    const seen = [];
    let cursor = '';
    do {
      // eslint-disable-next-line no-await-in-loop -- each page names the next
      const res = await get(
        'moderator',
        `/admin/moderation/decisions?limit=3${cursor && `&cursor=${cursor}`}`,
      );
      seen.push(...res.body.data.map(({ id }) => id));
      cursor = res.body.meta.next_cursor;
    } while (cursor && seen.length < all.length);
    expect(seen.slice(0, all.length)).toEqual(all);
  });

  test('a record id needs its subject (422); no moderation, no history (403)', async () => {
    const path = '/admin/moderation/decisions';
    expect((await get('moderator', `${path}?targetId=5`)).status).toBe(422);
    expect((await get('support', path)).status).toBe(403);
    expect((await get('customer', path)).status).toBe(403);
    expect((await get(null, path)).status).toBe(401);
  });

  test('the period summary adds up to the list and counts own decisions apart', async () => {
    const summary = (
      await get('moderator', '/admin/moderation/decisions/summary?range=today')
    ).body.data;
    const { from, to } = summary.period;
    const listed = await readAll(`&dateFrom=${from}&dateTo=${to}`);
    const countOf = (subject) =>
      listed.filter((row) => row.subject === subject).length;
    expect(new Set(listed.map(({ id }) => id)).size).toBe(listed.length);
    expect(summary.total).toBe(listed.length);
    expect(summary.own).toBe(
      listed.filter((row) => row.actor_name === 'Mod moderator').length,
    );
    expect(
      summary.subjects.map(({ subject, total }) => [subject, total]),
    ).toEqual([
      ['LISTING', countOf('LISTING')],
      ['COMPANY', countOf('COMPANY')],
      ['REVIEW', countOf('REVIEW')],
    ]);
  });
});
