/**
 * Calendars exchanged with other sites: what an imported calendar takes out
 * of sale, what a shared one tells the other site, and that a connection
 * reaches nothing outside its own company.
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import app, { services } from '../../../src/app.js';
import {
  getMysqlPool,
  closeMysqlPool,
} from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { markListingBookable } from '../helpers/markListingBookable.js';
import { signIn } from '../helpers/signIn.js';

const DAY_MS = 24 * 60 * 60 * 1000;

let pool;
let vendor;
let customer;
let partnerId;
let otherPartnerId;
let languageId;

/** A calendar day some days from now. */
const day = (offset) =>
  new Date(Date.now() + offset * DAY_MS).toISOString().slice(0, 10);
const compact = (date) => date.replaceAll('-', '');

async function login({ email, password }) {
  const res = await signIn(app, { email, password });
  return res.body.data.access_token;
}

const send = (method, path, token, body = {}) =>
  request(app)
    [method](`/api/v1/${path}`)
    .set('Authorization', `Bearer ${token}`)
    .send(body);

function buildIcs(events) {
  return [
    'BEGIN:VCALENDAR',
    ...events.flatMap(({ uid, start, end }) => [
      'BEGIN:VEVENT',
      `UID:${uid}`,
      start,
      end,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ].join('\r\n');
}

const allDay = (uid, from, to) => ({
  uid,
  start: `DTSTART;VALUE=DATE:${compact(from)}`,
  end: `DTEND;VALUE=DATE:${compact(to)}`,
});

async function createUnits(listingType, unitType, capacities) {
  const listing = await send('post', 'listings', vendor, {
    partnerId,
    listingType,
    translations: [{ languageId, title: `Calendar feed ${Date.now()}` }],
  });
  const listingId = listing.body.data.id;
  await markListingBookable(listingId);
  const unitIds = [];
  for (const [index, capacity] of capacities.entries()) {
    // eslint-disable-next-line no-await-in-loop -- the order names the units
    const unit = await send('post', 'availability/units', vendor, {
      listingId,
      bookableUnitType: unitType,
      capacity,
      unitLabel: `Unit ${index + 1}`,
    });
    unitIds.push(unit.body.data.id);
  }
  return { listingId, unitIds };
}

async function connect({ listingId, unitId, direction, events }) {
  const res = await send('post', 'inventory-connections', vendor, {
    partnerId,
    listingId,
    connectorType: events ? 'ICAL' : 'MANUAL',
    direction,
    name: 'Calendar',
    config: events && { fixtureIcs: buildIcs(events) },
  });
  if (unitId) {
    await send(
      'post',
      `inventory-connections/${res.body.data.id}/mapping`,
      vendor,
      { bookableUnitId: unitId },
    );
  }
  return res.body.data;
}

const sync = (connection) =>
  send('post', `inventory-connections/${connection.id}/sync`, vendor);

/** The days of a unit taken by reservations from elsewhere. */
async function externalDays(unitId, from, to) {
  const res = await request(app)
    .get(`/api/v1/availability/units/${unitId}/breakdown`)
    .query({ from, to })
    .set('Authorization', `Bearer ${vendor}`);
  return res.body.data.filter((row) => row.external > 0).map((row) => row.date);
}

/** The occupied periods of a shared calendar: `[first day, day after]`. */
async function readFeed({ export_token: token }) {
  const res = await request(app)
    .get(`/api/v1/inventory-connections/export/${token}`)
    .buffer(true)
    .parse((response, done) => {
      let text = '';
      response.on('data', (chunk) => {
        text += chunk;
      });
      response.on('end', () => done(null, text));
    });
  expect(res.status).toBe(200);
  const read = (name) =>
    [...res.body.matchAll(new RegExp(`${name};VALUE=DATE:(\\d{8})`, 'g'))].map(
      ([, date]) => date,
    );
  const ends = read('DTEND');
  return read('DTSTART').map((start, index) => [start, ends[index]]);
}

const period = (from, to) => [compact(from), compact(to)];

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  pool = getMysqlPool();
  vendor = await login(DEV_CREDENTIALS.vendor);
  customer = await login(DEV_CREDENTIALS.customer);
  const [[own]] = await pool.query(
    "SELECT id FROM partners WHERE slug = 'yerevan-boutique-hospitality'",
  );
  partnerId = own.id;
  const [[language]] = await pool.query(
    "SELECT id FROM languages WHERE code = 'en'",
  );
  languageId = language.id;
  const [other] = await pool.query(
    `INSERT INTO partners
       (slug, legal_name, display_name, verification_status_id, moderation_status_id, owner_user_id)
     SELECT ?, 'Other Company LLC', 'Other Company', p.verification_status_id,
            p.moderation_status_id, u.id
     FROM partners p JOIN users u ON u.normalized_email = ?
     WHERE p.id = ?`,
    [
      `other-company-${Date.now()}`,
      DEV_CREDENTIALS.customer.email.toLowerCase(),
      partnerId,
    ],
  );
  otherPartnerId = other.insertId;
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('An imported calendar', () => {
  test('takes every night of a stay out of sale, the last one included', async () => {
    const { listingId, unitIds } = await createUnits(
      'PROPERTY',
      'PROPERTY_UNIT',
      [1],
    );
    const connection = await connect({
      listingId,
      unitId: unitIds[0],
      direction: 'IMPORT',
      events: [
        allDay('three-nights', day(20), day(23)),
        allDay('one-night', day(30), day(31)),
      ],
    });

    expect((await sync(connection)).body.data.status).toBe('SUCCESS');
    expect(await externalDays(unitIds[0], day(18), day(33))).toEqual([
      day(20),
      day(21),
      day(22),
      day(30),
    ]);

    const hold = await send('post', 'booking-holds', customer, {
      items: [
        {
          bookableUnitId: unitIds[0],
          dateFrom: day(22),
          dateTo: day(23),
          quantity: 1,
        },
      ],
    });
    expect(hold.status).toBe(409);
  });

  test('leaves the day of departure free when the calendar gives times', async () => {
    const { listingId, unitIds } = await createUnits(
      'PROPERTY',
      'PROPERTY_UNIT',
      [1],
    );
    const connection = await connect({
      listingId,
      unitId: unitIds[0],
      direction: 'IMPORT',
      events: [
        {
          uid: 'timed',
          start: `DTSTART:${compact(day(20))}T150000`,
          end: `DTEND:${compact(day(22))}T110000`,
        },
      ],
    });
    await sync(connection);
    expect(await externalDays(unitIds[0], day(18), day(25))).toEqual([
      day(20),
      day(21),
    ]);
  });

  test('takes the days themselves for anything that is not a stay', async () => {
    const { listingId, unitIds } = await createUnits(
      'CAR_RENTAL',
      'VEHICLE',
      [1],
    );
    const connection = await connect({
      listingId,
      unitId: unitIds[0],
      direction: 'IMPORT',
      events: [allDay('rental', day(20), day(23))],
    });
    await sync(connection);
    expect(await externalDays(unitIds[0], day(18), day(25))).toEqual([
      day(20),
      day(21),
      day(22),
    ]);
  });
});

describe('Reading a calendar again', () => {
  const importInto = async (events) => {
    const { listingId, unitIds } = await createUnits(
      'PROPERTY',
      'PROPERTY_UNIT',
      [1],
    );
    const [unitId] = unitIds;
    const connection = await connect({
      listingId,
      unitId,
      direction: 'IMPORT',
      events,
    });
    return { connection, unitId };
  };

  test('keeps the dates taken when the address answers with something else', async () => {
    const { connection, unitId } = await importInto([
      allDay('stay', day(20), day(22)),
    ]);
    await sync(connection);
    await send('patch', `inventory-connections/${connection.id}`, vendor, {
      config: { fixtureIcs: '<html>Sign in to continue</html>' },
    });

    expect((await sync(connection)).body.data).toMatchObject({
      status: 'FAILED',
      error_code: 'FEED_NOT_A_CALENDAR',
    });
    expect(await externalDays(unitId, day(18), day(25))).toEqual([
      day(20),
      day(21),
    ]);
  });

  test('reports a conflict that lasts only once', async () => {
    const { connection, unitId } = await importInto([
      allDay('clash', day(20), day(22)),
    ]);
    await send('post', 'availability/blocks', vendor, {
      unitId,
      dateFrom: day(20),
      dateTo: day(22),
      quantity: 1,
      reasonCode: 'OWNER_USE',
    });

    expect((await sync(connection)).body.data.conflicts_count).toBe(1);
    expect((await sync(connection)).body.data.conflicts_count).toBe(1);
    const open = await request(app)
      .get(`/api/v1/inventory-connections/${connection.id}/conflicts`)
      .set('Authorization', `Bearer ${vendor}`);
    expect(open.body.data).toHaveLength(1);
  });

  test('leaves alone a connection that is paused or only shares', async () => {
    const { connection, unitId } = await importInto([
      allDay('stay', day(20), day(22)),
    ]);
    await send('patch', `inventory-connections/${connection.id}`, vendor, {
      status: 'PAUSED',
    });
    const { listingId } = await createUnits('HOTEL', 'HOTEL_ROOM', [1]);
    const shared = await connect({ listingId, direction: 'EXPORT' });

    const results =
      await services.inventoryConnectionService.syncAllActiveConnections();
    const readIds = results.map(({ connectionId }) => connectionId);
    expect(readIds).not.toContain(connection.id);
    expect(readIds).not.toContain(shared.id);
    expect(await externalDays(unitId, day(18), day(25))).toEqual([]);
  });
});

describe('A shared calendar', () => {
  test('covers stays reserved on Desavii and blocked days, not only reservations from elsewhere', async () => {
    const { listingId, unitIds } = await createUnits(
      'PROPERTY',
      'PROPERTY_UNIT',
      [1],
    );
    const [unitId] = unitIds;
    const connection = await connect({ listingId, direction: 'EXPORT' });
    expect(await readFeed(connection)).toEqual([]);

    const hold = await send('post', 'booking-holds', customer, {
      items: [
        {
          bookableUnitId: unitId,
          dateFrom: day(40),
          dateTo: day(42),
          quantity: 1,
        },
      ],
    });
    expect(hold.status).toBe(201);
    await send('post', 'availability/blocks', vendor, {
      unitId,
      dateFrom: day(50),
      dateTo: day(53),
      quantity: 1,
      reasonCode: 'MAINTENANCE',
    });
    await send('post', 'availability', vendor, {
      unitId,
      dateFrom: day(60),
      dateTo: day(60),
      status: 'BLOCKED',
    });

    expect(await readFeed(connection)).toEqual([
      period(day(40), day(42)),
      period(day(50), day(53)),
      period(day(60), day(61)),
    ]);
  });

  test('shows a day as taken only when nothing is left to book', async () => {
    const { listingId, unitIds } = await createUnits(
      'HOTEL',
      'HOTEL_ROOM',
      [2, 1],
    );
    const connection = await connect({ listingId, direction: 'EXPORT' });
    const block = (unitId, quantity) =>
      send('post', 'availability/blocks', vendor, {
        unitId,
        dateFrom: day(20),
        dateTo: day(22),
        quantity,
        reasonCode: 'MAINTENANCE',
      });

    await block(unitIds[0], 2);
    expect(await readFeed(connection)).toEqual([]);
    await block(unitIds[1], 1);
    expect(await readFeed(connection)).toEqual([period(day(20), day(22))]);
  });

  test('does not send a calendar its own events back', async () => {
    const { listingId, unitIds } = await createUnits(
      'PROPERTY',
      'PROPERTY_UNIT',
      [1],
    );
    const [unitId] = unitIds;
    const connection = await connect({
      listingId,
      unitId,
      direction: 'BOTH',
      events: [allDay('theirs', day(20), day(23))],
    });
    await sync(connection);
    const other = await connect({ listingId, direction: 'EXPORT' });

    expect(await readFeed(connection)).toEqual([]);
    expect(await readFeed(other)).toEqual([period(day(20), day(23))]);
  });
});

describe('A connection stays inside its company', () => {
  test("cannot be made for another company's listing", async () => {
    const { listingId } = await createUnits('HOTEL', 'HOTEL_ROOM', [1]);
    await pool.query('UPDATE listings SET partner_id = ? WHERE id = ?', [
      otherPartnerId,
      listingId,
    ]);

    const res = await send('post', 'inventory-connections', vendor, {
      partnerId,
      listingId,
      connectorType: 'MANUAL',
      direction: 'EXPORT',
      name: 'Not ours',
    });
    expect(res.status).toBe(404);
  });

  test("cannot settle another company's conflict", async () => {
    const { listingId } = await createUnits('HOTEL', 'HOTEL_ROOM', [1]);
    const own = await connect({ listingId, direction: 'IMPORT' });
    const [foreign] = await pool.query(
      `INSERT INTO inventory_connections (partner_id, connector_type, direction, name, created_by)
       SELECT ?, 'MANUAL', 'IMPORT', 'Theirs', created_by FROM inventory_connections WHERE id = ?`,
      [otherPartnerId, own.id],
    );
    const [run] = await pool.query(
      `INSERT INTO inventory_sync_runs (connection_id, direction, trigger_code, status)
       VALUES (?, 'IMPORT', 'MANUAL', 'PARTIAL')`,
      [foreign.insertId],
    );
    const [conflict] = await pool.query(
      `INSERT INTO inventory_sync_conflicts (sync_run_id, connection_id, conflict_type)
       VALUES (?, ?, 'CAPACITY_CONFLICT')`,
      [run.insertId, foreign.insertId],
    );

    const res = await send(
      'post',
      `inventory-connections/${own.id}/conflicts/${conflict.insertId}/resolve`,
      vendor,
    );
    expect(res.status).toBe(404);
    const [[row]] = await pool.query(
      'SELECT resolved_at FROM inventory_sync_conflicts WHERE id = ?',
      [conflict.insertId],
    );
    expect(row.resolved_at).toBeNull();
  });
});

describe('Creating a connection', () => {
  test('refuses a type nothing can read yet', async () => {
    const res = await send('post', 'inventory-connections', vendor, {
      partnerId,
      connectorType: 'GENERIC_API',
      direction: 'IMPORT',
      name: 'Not built',
    });
    expect(res.status).toBe(422);
  });

  test("takes a unit of the company, and nobody else's", async () => {
    const { listingId, unitIds } = await createUnits(
      'HOTEL',
      'HOTEL_ROOM',
      [1],
    );
    const body = {
      partnerId,
      connectorType: 'ICAL',
      direction: 'IMPORT',
      name: 'With a unit',
      bookableUnitId: unitIds[0],
    };
    const created = await send('post', 'inventory-connections', vendor, {
      ...body,
      listingId,
    });
    expect(created.body.data.bookable_unit_id).toBe(unitIds[0]);

    await pool.query('UPDATE listings SET partner_id = ? WHERE id = ?', [
      otherPartnerId,
      listingId,
    ]);
    const refused = await send('post', 'inventory-connections', vendor, body);
    expect(refused.status).toBe(404);
  });
});

describe('What a connection tells its company', () => {
  test('names its unit and keeps the calendar address to itself', async () => {
    const { listingId, unitIds } = await createUnits(
      'HOTEL',
      'HOTEL_ROOM',
      [1],
    );
    const connection = await connect({
      listingId,
      unitId: unitIds[0],
      direction: 'IMPORT',
      events: [],
    });
    await send('patch', `inventory-connections/${connection.id}`, vendor, {
      config: { feedUrl: 'https://calendar.example/secret.ics' },
    });
    const list = await request(app)
      .get('/api/v1/inventory-connections')
      .query({ partnerId })
      .set('Authorization', `Bearer ${vendor}`);
    const row = list.body.data.find(({ id }) => id === connection.id);
    expect(row).toMatchObject({
      bookable_unit_id: unitIds[0],
      has_feed_url: true,
    });
    expect(JSON.stringify(list.body)).not.toContain('secret.ics');
  });

  test('gives a failed test and a failed sync a code that can be translated', async () => {
    const { listingId, unitIds } = await createUnits(
      'HOTEL',
      'HOTEL_ROOM',
      [1],
    );
    const connection = await connect({
      listingId,
      unitId: unitIds[0],
      direction: 'IMPORT',
      events: [],
    });
    const path = `inventory-connections/${connection.id}`;
    await send('patch', path, vendor, {
      config: { feedUrl: 'https://127.0.0.1/feed.ics' },
    });

    const tested = await send('post', `${path}/test`, vendor);
    expect(tested.body.data).toMatchObject({
      ok: false,
      code: 'FEED_URL_BLOCKED',
    });
    const synced = await sync(connection);
    expect(synced.body.data).toMatchObject({
      status: 'FAILED',
      error_code: 'FEED_URL_BLOCKED',
    });
  });
});
