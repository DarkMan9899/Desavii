/**
 * Phase 03.3 — one person, any number of companies (D02).
 *
 * Every company has its own application, decision, history and texts: what
 * happens to one leaves the others as they were. The same application is
 * not made or sent twice, however many requests arrive at once. A rejected
 * company is corrected and sent again as the same company, and that lifts
 * no suspension. A description is stored under the language it was written
 * in; a reader of a language without one is shown another, which is never
 * stored.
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
import { signIn } from '../helpers/signIn.js';
import { ensure } from '../helpers/completeListing.js';

const API = '/api/v1';
const PASSWORD = 'MultipleCompanies!2027';
const SIMULTANEOUS = 5;

const token = {};
const userId = {};
let pool;

async function account(name) {
  const email = `several-${name}-${Date.now()}@example.test`;
  const res = ensure(
    await registerAccount(app, {
      email,
      password: PASSWORD,
      firstName: 'Several',
      lastName: name,
    }),
    201,
  );
  userId[name] = res.body.data.user.id;
  const session = await signIn(app, { email, password: PASSWORD });
  token[name] = session.body.data.access_token;
}

function call(who, method, path, body) {
  const req = request(app)[method](`${API}${path}`);
  if (who) req.set('Authorization', `Bearer ${token[who]}`);
  return body === undefined ? req : req.send(body);
}

const create = (who, displayName, extra = {}) =>
  call(who, 'post', '/partners/applications', {
    displayName,
    legalName: `${displayName} LLC`,
    email: 'company@example.test',
    phone: '+37455000111',
    ...extra,
  });
const edit = (who, id, body) =>
  call(who, 'patch', `/partners/applications/${id}`, body);
const submit = (who, id) =>
  call(who, 'post', `/partners/applications/${id}/submit`);
const decide = (id, status, reviewNote) =>
  call('admin', 'patch', `/partners/admin/${id}/verification-status`, {
    status,
    ...(reviewNote && { reviewNote }),
  });
const moderate = (id, status) =>
  call('admin', 'patch', `/partners/admin/${id}/moderation-status`, {
    status,
    ...(status === 'FLAGGED' && { reviewNote: 'Reported by guests.' }),
  });

async function company(who, displayName, extra) {
  return ensure(await create(who, displayName, extra), 201).body.data;
}

async function waiting(who, displayName, extra) {
  const made = await company(who, displayName, extra);
  ensure(await submit(who, made.id), 200);
  return made;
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

const countWhere = async (sql, values) =>
  Number(
    (await pool.query(`SELECT COUNT(*) AS n FROM ${sql}`, values))[0][0].n,
  );

async function storedTexts(id) {
  const [rows] = await pool.query(
    `SELECT l.code, t.description FROM partner_translations t
     JOIN languages l ON l.id = t.language_id WHERE t.partner_id = ?`,
    [id],
  );
  return Object.fromEntries(rows.map((row) => [row.code, row.description]));
}

const codesOf = (answers) =>
  answers.map((res) => res.body.error?.code ?? res.status).sort();

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  pool = getMysqlPool();
  const admin = await signIn(app, DEV_CREDENTIALS.admin);
  token.admin = admin.body.data.access_token;
  await account('owner');
  await account('other');
}, 90_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('several companies of one person', () => {
  test('more are added while others wait and while one is approved', async () => {
    const first = await waiting('owner', 'Several One');
    const second = await waiting('owner', 'Several Two');
    ensure(await decide(first.id, 'APPROVED'), 200);
    const third = await company('owner', 'Several Three');

    const { data } = ensure(
      await call('owner', 'get', '/partners/mine'),
      200,
    ).body;
    expect(
      data.map((one) => [one.partner_id, one.role, one.verification_status]),
    ).toEqual([
      [first.id, 'OWNER', 'APPROVED'],
      [third.id, 'OWNER', 'DRAFT'],
      [second.id, 'OWNER', 'PENDING'],
    ]);
  });

  test('a decision or a suspension of one leaves the others as they were', async () => {
    const [a, b, c] = [
      await waiting('owner', 'Apart A'),
      await waiting('owner', 'Apart B'),
      await waiting('owner', 'Apart C'),
    ];
    const states = () => Promise.all([a, b, c].map(({ id }) => stateOf(id)));

    ensure(await decide(a.id, 'APPROVED'), 200);
    expect(await states()).toEqual([
      'APPROVED APPROVED',
      'PENDING PENDING',
      'PENDING PENDING',
    ]);
    ensure(await decide(b.id, 'REJECTED', 'No licence.'), 200);
    ensure(await moderate(a.id, 'FLAGGED'), 200);
    expect(await states()).toEqual([
      'APPROVED FLAGGED',
      'REJECTED PENDING',
      'PENDING PENDING',
    ]);
    const note = async (id) =>
      ensure(await call('owner', 'get', `/partners/applications/${id}`), 200)
        .body.data.review_note;
    expect(await note(b.id)).toBe('No licence.');
    expect(await note(c.id)).toBeNull();
  });

  test('another person reaches none of them', async () => {
    const { id } = await company('owner', 'Not Yours');
    const answers = await Promise.all([
      call('other', 'get', `/partners/applications/${id}`),
      edit('other', id, { displayName: 'Taken' }),
      submit('other', id),
      call('other', 'get', `/partners/${id}/profile`),
    ]);
    answers.forEach((res) => expect([403, 404]).toContain(res.status));
    expect(
      await countWhere('partners WHERE id = ? AND owner_user_id = ?', [
        id,
        userId.owner,
      ]),
    ).toBe(1);
  });
});

describe('requests at the same moment', () => {
  test('the same application is made once, with one owner', async () => {
    const answers = await Promise.all(
      Array.from({ length: SIMULTANEOUS }, () => create('owner', 'Only Once')),
    );
    expect(codesOf(answers)).toEqual([
      201,
      ...Array(SIMULTANEOUS - 1).fill('COMPANY_APPLICATION_EXISTS'),
    ]);
    expect(
      await countWhere(
        `partner_employees pe JOIN partners p ON p.id = pe.partner_id
         WHERE p.display_name = ?`,
        ['Only Once'],
      ),
    ).toBe(1);
  });

  test('different companies are all made', async () => {
    const answers = await Promise.all(
      Array.from({ length: SIMULTANEOUS }, (_, index) =>
        create('owner', `At Once ${index}`),
      ),
    );
    expect(codesOf(answers)).toEqual(Array(SIMULTANEOUS).fill(201));
  });

  test('a company may have the name of an approved one, or of another person’s', async () => {
    const { id } = await waiting('owner', 'Branch');
    ensure(await create('other', 'Branch'), 201);
    ensure(await decide(id, 'APPROVED'), 200);
    ensure(await create('owner', 'Branch'), 201);
  });

  test('an application is sent once', async () => {
    const { id } = await company('owner', 'Sent Once');
    const answers = await Promise.all(
      Array.from({ length: SIMULTANEOUS }, () => submit('owner', id)),
    );
    expect(codesOf(answers)).toEqual([
      200,
      ...Array(SIMULTANEOUS - 1).fill('APPLICATION_NOT_EDITABLE'),
    ]);
    expect(
      await countWhere('audit_logs WHERE target_id = ? AND action = ?', [
        id,
        'partner.application_submitted',
      ]),
    ).toBe(1);
  });
});

describe('a rejected company', () => {
  test('is corrected and sent again as the same company, with its history', async () => {
    const { id } = await waiting('owner', 'Second Chance', {
      descriptions: { hy: 'Հյուրատուն', ru: 'Гостевой дом' },
    });
    ensure(await decide(id, 'REJECTED', 'The phone does not answer.'), 200);

    const seen = ensure(
      await call('owner', 'get', `/partners/applications/${id}`),
      200,
    ).body.data;
    expect(seen).toMatchObject({
      verification_status: 'REJECTED',
      review_note: 'The phone does not answer.',
    });
    ensure(await edit('owner', id, { phone: '+37410222333' }), 200);
    expect(await stateOf(id)).toBe('REJECTED PENDING');

    const sent = ensure(await submit('owner', id), 200).body.data;
    expect(sent).toMatchObject({
      id,
      verification_status: 'PENDING',
      phone: '+37410222333',
    });
    expect(await storedTexts(id)).toEqual({
      hy: 'Հյուրատուն',
      ru: 'Гостевой дом',
    });
    // Sending it again decides nothing: guests still do not see it.
    expect((await call(null, 'get', `/partners/${sent.slug}`)).status).toBe(
      404,
    );
    const [history] = await pool.query(
      `SELECT action, after_snapshot FROM audit_logs
       WHERE target_type = 'partner' AND target_id = ? ORDER BY id`,
      [id],
    );
    expect(history.map(({ action }) => action)).toEqual([
      'partner.application_created',
      'partner.application_submitted',
      'partner.verification_status_changed',
      'partner.application_submitted',
    ]);
    expect(JSON.stringify(history[2].after_snapshot)).toContain(
      'The phone does not answer.',
    );
  });

  test('stays suspended when it is sent again, and when it is approved', async () => {
    const { id, slug } = await waiting('owner', 'Suspended Too');
    ensure(await decide(id, 'APPROVED'), 200);
    ensure(await moderate(id, 'FLAGGED'), 200);
    expect((await submit('owner', id)).body.error.code).toBe(
      'APPLICATION_NOT_EDITABLE',
    );
    ensure(await decide(id, 'REJECTED', 'No licence.'), 200);
    ensure(await submit('owner', id), 200);
    expect(await stateOf(id)).toBe('PENDING FLAGGED');
    ensure(await decide(id, 'APPROVED'), 200);
    expect(await stateOf(id)).toBe('APPROVED FLAGGED');
    expect((await call(null, 'get', `/partners/${slug}`)).status).toBe(404);
  });
});

describe('the languages of a description', () => {
  test('each is stored as itself, and editing one keeps the others', async () => {
    const { id } = await company('owner', 'Three Languages', {
      descriptions: { hy: 'Հայերեն' },
    });
    expect(await storedTexts(id)).toEqual({ hy: 'Հայերեն' });
    ensure(await edit('owner', id, { descriptions: { ru: 'Русский' } }), 200);
    ensure(await edit('owner', id, { descriptions: { en: 'English' } }), 200);
    ensure(await edit('owner', id, { descriptions: { en: 'English 2' } }), 200);
    ensure(await edit('owner', id, { website: 'https://a.example' }), 200);
    expect(await storedTexts(id)).toEqual({
      hy: 'Հայերեն',
      ru: 'Русский',
      en: 'English 2',
    });
  });

  test.each([
    ['a text without its language', { description: 'Чей это язык?' }],
    ['a language the site has not', { descriptions: { de: 'Deutsch' } }],
  ])('%s is refused, not guessed', async (_, body) => {
    const { id } = await company('owner', `Refused ${Object.keys(body)[0]}`);
    const res = await edit('owner', id, body);
    expect(res.status).toBe(422);
    expect(await storedTexts(id)).toEqual({});
  });

  test('a reader is shown another language, which is not stored', async () => {
    const name = 'Shown Elsewhere';
    const { id, slug } = await waiting('owner', name, {
      descriptions: { hy: 'Միայն հայերեն' },
    });
    ensure(await decide(id, 'APPROVED'), 200);
    const inList = async (locale) => {
      const res = ensure(
        await call(null, 'get', `/partners?limit=50&locale=${locale}`),
        200,
      );
      return res.body.data.find((one) => one.slug === slug)?.description;
    };
    expect(await inList('ru')).toBe('Միայն հայերեն');
    ensure(
      await call('owner', 'patch', `/partners/${id}/profile`, {
        description: 'Только по-русски',
        locale: 'ru',
      }),
      200,
    );
    expect(await inList('ru')).toBe('Только по-русски');
    expect(await inList('hy')).toBe('Միայն հայերեն');
    expect(await storedTexts(id)).toEqual({
      hy: 'Միայն հայերեն',
      ru: 'Только по-русски',
    });
  });
});
