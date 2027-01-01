/**
 * Companies with listings, bookings and reviews in an exact state, written
 * straight into the test database. For tests of what a company's own pages
 * read: the way a record gets into such a state has its own tests.
 */

import { getMysqlPool } from '../../../src/infrastructure/database/mysqlPool.js';

const HOUR_MS = 60 * 60 * 1000;
const GUEST_CONTACT = Object.freeze({
  fullName: 'Guest Contact',
  email: 'guest-contact@example.test',
  phone: '+37455000000',
});

let sequence = 0;

/** Unique within the run, so files sharing one database do not collide. */
function nextSuffix() {
  sequence += 1;
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}-${sequence}`;
}

async function insert(table, values) {
  const [result] = await getMysqlPool().query('INSERT INTO ?? SET ?', [
    table,
    values,
  ]);
  return result.insertId;
}

export async function lookupId(table, code) {
  const [[row]] = await getMysqlPool().query(
    'SELECT id FROM ?? WHERE code = ?',
    [table, code],
  );
  return row.id;
}

export async function addMember(partnerId, userId, roleCode) {
  return insert('partner_employees', {
    partner_id: partnerId,
    user_id: userId,
    role_id: await lookupId('partner_employee_roles', roleCode),
  });
}

/** Makes the user a platform Manager of these companies, none of them as a member. */
export async function assignCompanies(managerUserId, partnerIds) {
  await getMysqlPool().query(
    `INSERT IGNORE INTO role_user (user_id, role_id)
     SELECT ?, id FROM roles WHERE code = 'MANAGER'`,
    [managerUserId],
  );
  for (const partnerId of partnerIds) {
    // eslint-disable-next-line no-await-in-loop -- a handful of rows in order
    await insert('manager_companies', {
      manager_user_id: managerUserId,
      partner_id: partnerId,
      assigned_at: new Date(),
    });
  }
}

/**
 * Ends every assignment of a platform Manager to this company. For tests on
 * the shared demo company that count who is told of something: other files
 * assign Managers to it and leave them there.
 */
export async function endAssignmentsOfCompany(partnerId) {
  await getMysqlPool().query(
    `UPDATE manager_companies SET deleted_at = CURRENT_TIMESTAMP(3)
     WHERE partner_id = ? AND deleted_at IS NULL`,
    [partnerId],
  );
}

/** @returns {Promise<number>} the company; its owner is a member too */
export async function createCompany(
  displayName,
  ownerUserId,
  { verificationStatus = 'APPROVED' } = {},
) {
  const approved = await lookupId('moderation_statuses', 'APPROVED');
  const partnerId = await insert('partners', {
    legal_name: `${displayName} LLC`,
    display_name: displayName,
    slug: `company-${nextSuffix()}`,
    verification_status_id: await lookupId(
      'moderation_statuses',
      verificationStatus,
    ),
    moderation_status_id: approved,
    owner_user_id: ownerUserId,
  });
  await addMember(partnerId, ownerUserId, 'OWNER');
  return partnerId;
}

/**
 * @param {number} partnerId
 * @param {{titles: Record<string, string>, status?: string,
 *   moderationStatus?: string, expiresInDays?: number, isFrozen?: boolean,
 *   unitCapacities?: number[]}} listing - `titles` by language code
 * @returns {Promise<{id: number, unitIds: number[]}>}
 */
export async function createListing(
  partnerId,
  {
    titles,
    status = 'PUBLISHED',
    moderationStatus = 'APPROVED',
    expiresInDays,
    isFrozen = false,
    unitCapacities = [1],
  },
) {
  const id = await insert('listings', {
    partner_id: partnerId,
    listing_type_id: await lookupId('listing_types', 'HOTEL'),
    slug: `listing-${nextSuffix()}`,
    status_id: await lookupId('listing_statuses', status),
    moderation_status_id: await lookupId(
      'moderation_statuses',
      moderationStatus,
    ),
  });
  if (expiresInDays !== undefined) {
    await getMysqlPool().query(
      `UPDATE listings SET expires_at = DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? HOUR)
       WHERE id = ?`,
      [expiresInDays * 24, id],
    );
  }
  if (isFrozen) {
    await getMysqlPool().query(
      'UPDATE listings SET frozen_at = UTC_TIMESTAMP(3) WHERE id = ?',
      [id],
    );
  }
  for (const [code, title] of Object.entries(titles)) {
    // eslint-disable-next-line no-await-in-loop -- a handful of rows in order
    await insert('listing_translations', {
      listing_id: id,
      // eslint-disable-next-line no-await-in-loop -- see above
      language_id: await lookupId('languages', code),
      title,
    });
  }
  const unitIds = [];
  for (const [index, capacity] of unitCapacities.entries()) {
    unitIds.push(
      // eslint-disable-next-line no-await-in-loop -- a handful of rows in order
      await insert('bookable_units', {
        listing_id: id,
        // eslint-disable-next-line no-await-in-loop -- see above
        bookable_unit_type_id: await lookupId(
          'bookable_unit_types',
          'HOTEL_ROOM',
        ),
        source_table: 'company_records',
        source_id: id * 100 + index,
        capacity,
      }),
    );
  }
  return { id, unitIds };
}

/**
 * @param {{partnerId: number, listing: {id: number, unitIds: number[]},
 *   customerUserId: number, status: string, dateFrom: string,
 *   dateTo: string, requestedHoursAgo?: number, history?: string[],
 *   guestContact?: object}} booking - `history`: the statuses it went
 *   through, all just now
 * @returns {Promise<{id: number, reference: string}>}
 */
export async function createBooking({
  partnerId,
  listing,
  customerUserId,
  status,
  dateFrom,
  dateTo,
  requestedHoursAgo = 0,
  history = [],
  guestContact = GUEST_CONTACT,
}) {
  const reference = `T-${nextSuffix()}`.toUpperCase().slice(0, 30);
  const requestedAt = new Date(Date.now() - requestedHoursAgo * HOUR_MS);
  const id = await insert('bookings', {
    booking_reference: reference,
    customer_user_id: customerUserId,
    partner_id: partnerId,
    listing_id: listing.id,
    booking_type_id: await lookupId('booking_types', 'HOTEL_ROOM_BOOKING'),
    status_id: await lookupId('booking_statuses', status),
    guest_contact_snapshot: JSON.stringify(guestContact),
    currency_id: await lookupId('currencies', 'AMD'),
    subtotal_amount: 1000,
    total_amount: 1000,
    payment_status_id: await lookupId('payment_statuses', 'PAY_AT_PROPERTY'),
    requested_at: requestedAt,
  });
  await insert('booking_items', {
    booking_id: id,
    bookable_unit_id: listing.unitIds[0],
    date_from: dateFrom,
    date_to: dateTo,
    quantity: 1,
    unit_price_amount: 1000,
  });
  for (const code of history) {
    // eslint-disable-next-line no-await-in-loop -- the order matters
    await insert('booking_status_history', {
      booking_id: id,
      // eslint-disable-next-line no-await-in-loop -- see above
      to_status_id: await lookupId('booking_statuses', code),
    });
  }
  return { id, reference };
}

/** @returns {Promise<number>} */
export async function createReview({
  booking,
  listing,
  customerUserId,
  rating,
  status = 'APPROVED',
  reply = null,
}) {
  return insert('reviews', {
    customer_user_id: customerUserId,
    booking_id: booking.id,
    listing_id: listing.id,
    rating,
    title: `Rated ${rating}`,
    status_id: await lookupId('moderation_statuses', status),
    vendor_response: reply,
    vendor_responded_at: reply && new Date(),
  });
}
