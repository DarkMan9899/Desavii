/**
 * Phase 03.3 — AI a company pays for needs an active company.
 *
 * The six tools of a listing and the assistant, asked in the company's
 * workspace or about its listing, are refused while the company is not
 * approved or is suspended, whatever the page shows, and no usage is
 * recorded. The decision is read at the moment of the request, so a session
 * opened before it gains or keeps nothing. Platform staff and customers are
 * not affected. The provider here is the local one: nothing is paid for.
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
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import { registerAccount } from '../helpers/registerAccount.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { signIn } from '../helpers/signIn.js';
import { createCompany, lookupId } from '../helpers/companyRecords.js';
import { ensure } from '../helpers/completeListing.js';

const API = '/api/v1';
const PASSWORD = 'CompanyAiAccess!2027';
const REFUSED = [403, 'COMPANY_AI_NOT_AVAILABLE'];
const ALLOWED = [200, undefined];
const TOOLS = [
  ['description'],
  ['seo'],
  ['title'],
  ['amenities'],
  ['faqs'],
  ['translate', { targetLanguageCode: 'ru' }],
];

const token = {};
let pool;
let company;
let activeCompany;
let listingId;

function post(who, path, body = {}) {
  return request(app)
    .post(`${API}${path}`)
    .set('Authorization', `Bearer ${token[who]}`)
    .send(body);
}

const outcome = (res) => [res.status, res.body.error?.code];

async function setCompany(verification, moderation) {
  await pool.query(
    'UPDATE partners SET verification_status_id = ?, moderation_status_id = ? WHERE id = ?',
    [
      await lookupId('moderation_statuses', verification),
      await lookupId('moderation_statuses', moderation),
      company,
    ],
  );
}

const usageCount = async () =>
  Number((await pool.query('SELECT COUNT(*) AS n FROM ai_usage_logs'))[0][0].n);

/** Every way the company's own people ask for its AI. */
const askEverything = (who) =>
  Promise.all([
    ...TOOLS.map(([tool, body]) =>
      post(who, `/ai/partner/listings/${listingId}/${tool}`, body),
    ),
    post(who, '/ai/assistant', { message: 'Advice?', companyId: company }),
    post(who, '/ai/assistant', {
      message: 'Improve it?',
      contextType: 'listing',
      contextId: listingId,
    }),
    post(who, '/ai/assistant/stream', {
      message: 'Advice?',
      companyId: company,
    }),
  ]);

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  pool = getMysqlPool();
  const email = `company-ai-${Date.now()}@example.test`;
  const owner = ensure(
    await registerAccount(app, {
      email,
      password: PASSWORD,
      firstName: 'Company',
      lastName: 'Ai',
    }),
    201,
  );
  const ownerId = owner.body.data.user.id;
  company = await createCompany('Ai Waiting', ownerId, 'PENDING');
  activeCompany = await createCompany('Ai Active', ownerId);
  const sessions = {
    owner: { email, password: PASSWORD },
    admin: DEV_CREDENTIALS.admin,
    customer: DEV_CREDENTIALS.customer,
  };
  await Promise.all(
    Object.entries(sessions).map(async ([who, credentials]) => {
      const session = await signIn(app, credentials);
      token[who] = session.body.data.access_token;
    }),
  );
  const [[category]] = await pool.query(
    "SELECT id FROM listing_categories WHERE slug = 'hotels'",
  );
  const listing = ensure(
    await post('owner', '/listings', {
      partnerId: company,
      categoryIds: [category.id],
      translations: [
        {
          languageId: await lookupId('languages', 'en'),
          title: 'Ai Fixture Hotel',
          description: 'A quiet hotel.',
        },
      ],
    }),
    201,
  );
  listingId = listing.body.data.id;
}, 90_000);

// The real limit of AI requests a minute is not what is tested here.
beforeEach(() => resetRateLimits());

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('the company’s own AI', () => {
  test.each([
    ['DRAFT', 'PENDING'],
    ['PENDING', 'PENDING'],
    ['NEEDS_CHANGES', 'PENDING'],
    ['REJECTED', 'PENDING'],
    ['REJECTED', 'APPROVED'],
    ['APPROVED', 'FLAGGED'],
  ])('is refused while it is %s and %s', async (verification, moderation) => {
    await setCompany(verification, moderation);
    const before = await usageCount();
    const answers = await askEverything('owner');
    expect(answers.map(outcome)).toEqual(answers.map(() => REFUSED));
    expect(await usageCount()).toBe(before);
  });

  test('works while it is active, and stops with a decision made meanwhile', async () => {
    await setCompany('APPROVED', 'APPROVED');
    const answers = await askEverything('owner');
    expect(answers.map(outcome)).toEqual(answers.map(() => ALLOWED));

    // The same session, a moment later.
    await setCompany('APPROVED', 'FLAGGED');
    await resetRateLimits();
    const late = await askEverything('owner');
    expect(late.map(outcome)).toEqual(late.map(() => REFUSED));
  });

  test('an active company of the same person does not open it for the other', async () => {
    await setCompany('PENDING', 'PENDING');
    const ask = (companyId, extra = {}) =>
      post('owner', '/ai/assistant', {
        message: 'Advice?',
        companyId,
        ...extra,
      });
    expect(outcome(await ask(activeCompany))).toEqual(ALLOWED);
    expect(
      outcome(
        await ask(activeCompany, {
          contextType: 'listing',
          contextId: listingId,
        }),
      ),
    ).toEqual(REFUSED);
  });
});

describe('everyone else', () => {
  beforeAll(() => setCompany('PENDING', 'PENDING'));

  test('platform staff work with the record of a waiting company', async () => {
    const res = await post('admin', `/ai/partner/listings/${listingId}/title`);
    expect(outcome(res)).toEqual(ALLOWED);
  });

  test('a customer asks for themselves, and for no company', async () => {
    const ask = (body) =>
      post('customer', '/ai/assistant', { message: 'Where to go?', ...body });
    expect(outcome(await ask())).toEqual(ALLOWED);
    expect((await ask({ companyId: activeCompany })).status).toBe(404);
  });
});
