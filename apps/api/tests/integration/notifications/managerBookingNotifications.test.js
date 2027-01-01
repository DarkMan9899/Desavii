/**
 * What the platform's Managers are told about the bookings of the companies
 * assigned to them (TD-170), from the request a guest sends through the API
 * to the email that leaves: who is told, once, in their language and by the
 * channels they chose, and that the owner and the guest are told as before.
 */

import {
  describe,
  test,
  expect,
  beforeAll,
  afterAll,
  afterEach,
} from '@jest/globals';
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
import { sweepPendingVendorBookings } from '../../../src/modules/bookings/jobs/pendingVendorSlaSweep.js';
import { ageBookingRequest } from '../helpers/ageBookingRequest.js';
import {
  addMember,
  assignCompanies,
  createCompany,
  createListing,
  lookupId,
} from '../helpers/companyRecords.js';
import { rememberHoldQuotes, quotedItem } from '../helpers/holdQuotes.js';
import { addIsoDays, businessNow } from '../helpers/isoDates.js';
import {
  publishFixtureListing,
  setFixtureUnitPrices,
} from '../helpers/publishFixtureListing.js';
import { readEmails, registerAccount } from '../helpers/registerAccount.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';

const RUN = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const COMPANY = 'Northern Lights';
const TITLES = { en: 'Lake house', hy: 'Լճի տուն', ru: 'Дом у озера' };
const LANGUAGES = Object.keys(TITLES);
const NIGHTS = 60;

const people = {};
let company;
let foreignCompany;
let unitId;
let nextNight;

async function register(label) {
  const email = `mbn-${label}-${RUN}@example.test`;
  const res = await registerAccount(app, {
    email,
    password: 'ManagerNotice-Pass1!',
    firstName: 'Notice',
    lastName: label,
  });
  const { access_token: accessToken, user } = res.body.data;
  people[label] = { accessToken, id: user.id, email };
}

const as = (who, req) =>
  req.set('Authorization', `Bearer ${people[who].accessToken}`);
const post = (who, path, body = {}) =>
  as(who, request(app).post(`/api/v1/${path}`)).send(body);
const get = (who, path) => as(who, request(app).get(`/api/v1/${path}`));

/** A request for the next free night, as a guest sends it. */
async function book(guest = 'guest') {
  const dateFrom = nextNight;
  nextNight = addIsoDays(nextNight, 1);
  const hold = await post(guest, 'booking-holds', {
    items: [
      { bookableUnitId: unitId, dateFrom, dateTo: nextNight, quantity: 1 },
    ],
  });
  const res = await post(guest, 'bookings', {
    items: [
      quotedItem(rememberHoldQuotes(hold).body.data.items[0].hold_ids, {
        guests: [],
      }),
    ],
    guestContactSnapshot: { fullName: 'Ada Lovelace', email: 'ada@secret.am' },
  });
  expect(res.status).toBe(201);
  return res.body.data;
}

async function answer(who, booking, action) {
  const res = await post(who, `bookings/${booking.id}/${action}`);
  expect(res.status).toBe(200);
}

const nameOf = (userId) =>
  Object.keys(people).find((label) => people[label].id === userId);

/** Who was told of one event of a booking, as whom, with how many emails. */
async function toldAbout(booking, eventType) {
  const [rows] = await getMysqlPool().query(
    `SELECT n.recipient_user_id, n.payload,
            (SELECT COUNT(*) FROM email_outbox eo
              WHERE eo.notification_id = n.id) AS emails
     FROM notifications n
     WHERE n.resource_type = 'booking' AND n.resource_id = ?
       AND n.event_type = ?`,
    [booking.id, eventType],
  );
  return rows
    .map(({ recipient_user_id: userId, payload, emails }) => [
      nameOf(userId),
      payload.audience ?? null,
      emails,
    ])
    .sort(([one], [other]) => one.localeCompare(other));
}

/** Sends the waiting email of one person about one event; its state afterwards. */
async function sendEmail(who, booking, eventType) {
  const [[{ id }]] = await getMysqlPool().query(
    `SELECT eo.id FROM email_outbox eo
     JOIN notifications n ON n.id = eo.notification_id
     WHERE n.resource_type = 'booking' AND n.resource_id = ?
       AND n.event_type = ? AND n.recipient_user_id = ?`,
    [booking.id, eventType, people[who].id],
  );
  return services.emailOutboxService.deliver(id);
}

const sweep = () => sweepPendingVendorBookings(services.bookingService);

const setAssignment = (who, isActive) =>
  getMysqlPool().query(
    `UPDATE manager_companies
     SET deleted_at = ${isActive ? 'NULL' : 'CURRENT_TIMESTAMP(3)'}
     WHERE manager_user_id = ? AND partner_id = ?`,
    [people[who].id, company],
  );
const setStatus = async (who, code) =>
  getMysqlPool().query('UPDATE users SET status_id = ? WHERE id = ?', [
    await lookupId('user_statuses', code),
    people[who].id,
  ]);
const setPreference = (who, channels) =>
  as(who, request(app).patch('/api/v1/notifications/preferences/BOOKING')).send(
    channels,
  );

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  for (const label of ['owner', 'guest', 'manager', 'colleague', 'foreigner']) {
    // eslint-disable-next-line no-await-in-loop -- accounts one by one
    await register(label);
  }
  company = await createCompany(COMPANY, people.owner.id);
  foreignCompany = await createCompany('Elsewhere', people.owner.id);
  await assignCompanies(people.manager.id, [company, foreignCompany]);
  await assignCompanies(people.colleague.id, [company]);
  await assignCompanies(people.foreigner.id, [foreignCompany]);

  const listing = await createListing(company, { titles: TITLES });
  [unitId] = listing.unitIds;
  await publishFixtureListing(listing.id);
  await setFixtureUnitPrices(listing.id);
  const { date: today } = await businessNow(getMysqlPool());
  nextNight = addIsoDays(today, 1);
  const res = await post('owner', 'availability', {
    unitId,
    dateFrom: nextNight,
    dateTo: addIsoDays(nextNight, NIGHTS),
    status: 'AVAILABLE',
  });
  expect(res.status).toBeLessThan(300);
}, 90_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('who is told of what', () => {
  test('a new request: the owner, the guest, and every Manager of this company only', async () => {
    const booking = await book();
    expect(await toldAbout(booking, 'booking.created')).toEqual([
      ['colleague', 'manager', 1],
      ['manager', 'manager', 1],
      ['owner', null, 1],
    ]);
    expect(await toldAbout(booking, 'booking.requested')).toEqual([
      ['guest', null, 1],
    ]);
  });

  test('a confirmation: the guest, and the Managers but the one who confirmed', async () => {
    const booking = await book();
    await answer('manager', booking, 'confirm');
    expect(await toldAbout(booking, 'booking.confirmed')).toEqual([
      ['colleague', 'manager', 1],
      ['guest', null, 1],
    ]);
  });

  test('a rejection by a Manager: the guest and the other Managers, not who rejected', async () => {
    const booking = await book();
    await answer('manager', booking, 'reject');
    expect(await toldAbout(booking, 'booking.rejected')).toEqual([
      ['colleague', 'manager', 1],
      ['guest', null, 1],
    ]);
  });

  test('a rejection by the owner: the guest and every Manager of this company only', async () => {
    const booking = await book();
    await answer('owner', booking, 'reject');
    expect(await toldAbout(booking, 'booking.rejected')).toEqual([
      ['colleague', 'manager', 1],
      ['guest', null, 1],
      ['manager', 'manager', 1],
    ]);
  });

  test('a cancellation by the guest: the owner and the Managers', async () => {
    const booking = await book();
    await answer('owner', booking, 'confirm');
    await answer('guest', booking, 'cancel');
    expect(await toldAbout(booking, 'booking.cancelled')).toEqual([
      ['colleague', 'manager', 1],
      ['manager', 'manager', 1],
      ['owner', 'partner', 1],
    ]);
  });

  test('a cancellation by the company: the guest and the other Managers, not the owner', async () => {
    const booking = await book();
    await answer('owner', booking, 'confirm');
    await answer('colleague', booking, 'cancel');
    expect(await toldAbout(booking, 'booking.cancelled')).toEqual([
      ['guest', 'account', 1],
      ['manager', 'manager', 1],
    ]);
  });

  test('a request that expired: the guest and the Managers, once, however often the sweep runs', async () => {
    const booking = await book();
    await ageBookingRequest(booking.id);
    await Promise.all([sweep(), sweep()]);
    await sweep();
    expect(await toldAbout(booking, 'booking.expired')).toEqual([
      ['colleague', 'manager', 1],
      ['guest', null, 1],
      ['manager', 'manager', 1],
    ]);
  });
});

describe('a person with several roles is told once', () => {
  test('an owner who is also the Manager of the company', async () => {
    await assignCompanies(people.owner.id, [company]);
    const booking = await book();
    await answer('manager', booking, 'confirm');
    await setAssignment('owner', false);
    // As the owner about the request; the owner is not told of a
    // confirmation, so that one is for the Manager.
    expect(await toldAbout(booking, 'booking.created')).toContainEqual([
      'owner',
      null,
      1,
    ]);
    expect(
      (await toldAbout(booking, 'booking.created')).filter(
        ([who]) => who === 'owner',
      ),
    ).toHaveLength(1);
    expect(await toldAbout(booking, 'booking.confirmed')).toEqual([
      ['colleague', 'manager', 1],
      ['guest', null, 1],
      ['owner', 'manager', 1],
    ]);
  });

  test('an owner who is also the Manager and rejects the request themselves', async () => {
    await setAssignment('owner', true);
    const booking = await book();
    await answer('owner', booking, 'reject');
    await setAssignment('owner', false);
    expect(await toldAbout(booking, 'booking.rejected')).toEqual([
      ['colleague', 'manager', 1],
      ['guest', null, 1],
      ['manager', 'manager', 1],
    ]);
  });

  test('a Manager who also works in the company', async () => {
    await addMember(company, people.colleague.id, 'MANAGER');
    const booking = await book();
    expect(await toldAbout(booking, 'booking.created')).toEqual([
      ['colleague', 'manager', 1],
      ['manager', 'manager', 1],
      ['owner', null, 1],
    ]);
  });

  test('a Manager who booked there themselves hears of it as the guest', async () => {
    const booking = await book('manager');
    await answer('owner', booking, 'confirm');
    expect(await toldAbout(booking, 'booking.created')).toEqual([
      ['colleague', 'manager', 1],
      ['owner', null, 1],
    ]);
    expect(await toldAbout(booking, 'booking.requested')).toEqual([
      ['manager', null, 1],
    ]);
    expect(await toldAbout(booking, 'booking.confirmed')).toEqual([
      ['colleague', 'manager', 1],
      ['manager', null, 1],
    ]);
  });
});

describe('a former Manager', () => {
  afterEach(async () => {
    await setAssignment('manager', true);
    await assignCompanies(people.manager.id, []);
    await setStatus('manager', 'ACTIVE');
  });

  const ENDINGS = [
    ['whose assignment has ended', () => setAssignment('manager', false)],
    [
      'who no longer has the role',
      async () =>
        getMysqlPool().query(
          'DELETE FROM role_user WHERE user_id = ? AND role_id = ?',
          [people.manager.id, await lookupId('roles', 'MANAGER')],
        ),
    ],
    ['whose account is suspended', () => setStatus('manager', 'SUSPENDED')],
    ['whose account is banned', () => setStatus('manager', 'BANNED')],
  ];

  test.each(ENDINGS)('%s is not told', async (_, end) => {
    await end();
    const booking = await book();
    expect(await toldAbout(booking, 'booking.created')).toEqual([
      ['colleague', 'manager', 1],
      ['owner', null, 1],
    ]);
  });

  test.each(ENDINGS)(
    '%s does not get an email that was still waiting, and the others do',
    async (_, end) => {
      const booking = await book();
      await end();
      const before = (await readEmails(people.manager.email)).length;
      expect(await sendEmail('manager', booking, 'booking.created')).toBe(
        'OBSOLETE',
      );
      expect(await readEmails(people.manager.email)).toHaveLength(before);
      expect(await sendEmail('colleague', booking, 'booking.created')).toBe(
        'SENT',
      );
      expect(await sendEmail('owner', booking, 'booking.created')).toBe('SENT');
    },
  );

  test.each(ENDINGS)(
    '%s is not told of a rejection, nor sent the waiting email about one',
    async (_, end) => {
      const told = await book();
      await answer('owner', told, 'reject');
      const untold = await book();
      await end();
      await answer('owner', untold, 'reject');
      expect(await toldAbout(untold, 'booking.rejected')).toEqual([
        ['colleague', 'manager', 1],
        ['guest', null, 1],
      ]);
      expect(await sendEmail('manager', told, 'booking.rejected')).toBe(
        'OBSOLETE',
      );
      expect(await sendEmail('colleague', told, 'booking.rejected')).toBe(
        'SENT',
      );
    },
  );

  test('cannot open the booking an earlier notification is about', async () => {
    const booking = await book();
    const open = () => get('manager', `bookings/${booking.id}`);
    const opened = await open();
    expect(opened.status).toBe(200);
    expect(opened.body.data.partner_id).toBe(company);
    await setAssignment('manager', false);
    expect((await open()).status).toBe(404);
  });
});

describe('the channels a Manager chose', () => {
  afterEach(() =>
    setPreference('manager', { inAppEnabled: true, emailEnabled: true }),
  );
  const isListed = async (booking, eventType = 'booking.created') => {
    const { body } = await get('manager', 'notifications?limit=50');
    return body.data.some(
      ({ resource_type: type, resource_id: id, event_type: event }) =>
        type === 'booking' && id === booking.id && event === eventType,
    );
  };

  test.each([
    ['no email', { inAppEnabled: true, emailEnabled: false }, true, 0],
    ['only email', { inAppEnabled: false, emailEnabled: true }, false, 1],
  ])('%s', async (_, channels, isInApp, emails) => {
    expect((await setPreference('manager', channels)).status).toBe(200);
    const booking = await book();
    expect(await toldAbout(booking, 'booking.created')).toContainEqual([
      'manager',
      'manager',
      emails,
    ]);
    expect(await isListed(booking)).toBe(isInApp);
    await answer('colleague', booking, 'reject');
    expect(await toldAbout(booking, 'booking.rejected')).toEqual([
      ['guest', null, 1],
      ['manager', 'manager', emails],
    ]);
    expect(await isListed(booking, 'booking.rejected')).toBe(isInApp);
  });
});

describe('the email', () => {
  test.each(LANGUAGES)(
    'in %s names the company and the listing, opens the Manager Workspace, and tells nothing of the guest',
    async (language) => {
      await getMysqlPool().query(
        'UPDATE users SET preferred_language_id = ? WHERE id = ?',
        [await lookupId('languages', language), people.manager.id],
      );
      const booking = await book();
      const expectEmail = async (eventType) => {
        expect(await sendEmail('manager', booking, eventType)).toBe('SENT');
        const email = (await readEmails(people.manager.email)).at(-1);
        expect(email.subject).toContain(booking.booking_reference);
        [
          COMPANY,
          TITLES[language],
          `${config.webAppUrl}/${language}/manager/bookings/${booking.id}`,
        ].forEach((detail) => expect(email.body).toContain(detail));
        expect(`${email.subject}${email.body}`).not.toMatch(
          /Ada|secret\.am|undefined/,
        );
        return email.subject;
      };
      const subject = await expectEmail('booking.created');
      await answer('colleague', booking, 'reject');
      expect(await expectEmail('booking.rejected')).not.toBe(subject);
    },
  );

  test('about a request somebody has answered meanwhile is not sent', async () => {
    const booking = await book();
    await answer('colleague', booking, 'confirm');
    expect(await sendEmail('manager', booking, 'booking.created')).toBe(
      'OBSOLETE',
    );
    expect(await sendEmail('manager', booking, 'booking.confirmed')).toBe(
      'SENT',
    );
  });
});
