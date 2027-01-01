/**
 * MySQL-backed Booking repository — Sprint 10 (Booking & Reservation
 * Holds Foundation).
 *
 * Owns `bookings`, `booking_items`, `booking_guests`, and
 * `booking_status_history` (Module Catalog #18), migrated in 0008 but
 * unused until now. Stays inside that migration's documented MVP,
 * no-payment-gateway model: `payment_method` is always `'offline'`,
 * `payment_status_id` only ever moves among the four already-seeded
 * values, no `payments`/`invoices` tables exist to write to.
 *
 * Every write here is expected to run inside a caller-supplied
 * transaction connection (`BookingService` opens one for every mutating
 * call, since a booking write always touches at least two of this
 * repository's four tables together) — but every method still defaults
 * `connection` to the pool, same convention as every other Repository in
 * this codebase, so simple reads (`GET /bookings/:id`) don't need a
 * transaction wrapped around them just to satisfy this signature.
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';
import { listingTitleIn } from '../../../infrastructure/database/listingTitle.js';
import { mapMysqlError } from '../../../infrastructure/database/errorMapping.js';
import {
  idKeyset,
  dateKeyset,
  buildPageMeta,
} from '../../../infrastructure/database/pagination.js';
import { CUSTOMER_BOOKING_GROUPS } from '../../../core/domain/customerBookingGroups.js';
import { scopePubliclyVisibleListing } from '../../listings/repositories/listingVisibilitySql.js';
import {
  BUSINESS_TODAY,
  fromBusinessDay,
  throughBusinessDay,
} from '../../../infrastructure/database/businessDay.js';
import { toDateString } from '../../../infrastructure/database/dateFormat.js';

/** `TIME` columns round-trip through mysql2 as `HH:MM:SS` strings already — trimmed to `HH:MM` for display, same convention as `mysqlBookableUnitRepository.js`'s identical helper. */
function toTimeString(value) {
  return value ? String(value).slice(0, 5) : null;
}

function toBookingDomain(row) {
  if (!row) return null;
  return {
    id: row.id,
    bookingReference: row.booking_reference,
    customerUserId: row.customer_user_id,
    partnerId: row.partner_id,
    listingId: row.listing_id,
    bookingTypeCode: row.booking_type_code,
    statusId: row.status_id,
    statusCode: row.status_code,
    customerNotes: row.customer_notes,
    vendorNotes: row.vendor_notes,
    guestContactSnapshot:
      typeof row.guest_contact_snapshot === 'string'
        ? JSON.parse(row.guest_contact_snapshot)
        : row.guest_contact_snapshot,
    currencyCode: row.currency_code,
    subtotalAmount: row.subtotal_amount,
    feesAmount: row.fees_amount,
    discountAmount: row.discount_amount,
    totalAmount: row.total_amount,
    // Pass 8 — the FX display snapshot (brief §23/§24). All five are
    // `null` for a booking with no display currency recorded (every
    // booking created before this pass, or one whose customer never left
    // AMD) — never fabricated, never recomputed after creation.
    displayCurrencyCode: row.display_currency_code ?? null,
    fxAmdPerUnit: row.fx_amd_per_unit ?? null,
    fxEffectiveAt: row.fx_effective_at ?? null,
    displaySubtotalAmount: row.display_subtotal_amount ?? null,
    displayTotalAmount: row.display_total_amount ?? null,
    paymentMethod: row.payment_method,
    paymentStatusCode: row.payment_status_code,
    requestedAt: row.requested_at,
    confirmedAt: row.confirmed_at,
    rejectedAt: row.rejected_at,
    cancelledAt: row.cancelled_at,
    completedAt: row.completed_at,
    cancellationReason: row.cancellation_reason,
    refundStatus: row.refund_status,
    // Step L6.2H3B: only the single-booking read (`findById`) selects it —
    // it names a departure's people (Travelers/Visitors/Participants), since
    // Attractions and Entertainment Venues share one listing type.
    listingCategorySlug: row.listing_category_slug ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    tripDateFrom: row.trip_date_from ? toDateString(row.trip_date_from) : null,
    tripDateTo: row.trip_date_to ? toDateString(row.trip_date_to) : null,
    // Only present when `list()` was called with `includeNames: true`
    // (the company's and the admin's lists in `BookingService#listBookings`)
    // — `undefined` on a customer's own list, matching
    // this file's own established "additive, never a per-row N+1" rule
    // (see `toBookingItemResponse`'s identical reasoning in
    // `bookingDto.js`): one JOIN on the admin path instead of an extra
    // lookup per row.
    customerFirstName: row.customer_first_name,
    customerLastName: row.customer_last_name,
    partnerDisplayName: row.partner_display_name,
    listingTitle: row.listing_title,
  };
}

function toListingPreviewDomain(row) {
  return {
    listingTypeCode: row.listing_type_code,
    listingSlug: row.listing_slug,
    listingCoverUrl: row.listing_cover_url ?? null,
    listingIsPublic: Boolean(row.listing_is_public),
  };
}

/** A row of the customer's own list: the booking, its place and its trip. */
function toCustomerBookingDomain(row) {
  return {
    ...toBookingDomain(row),
    ...toListingPreviewDomain(row),
    trip: {
      start_time: toTimeString(row.trip_start_time),
      end_time: toTimeString(row.trip_end_time),
      unit_label: row.trip_unit_label ?? null,
      bookable_unit_type: row.trip_unit_type ?? null,
      guest_count: row.trip_guest_count ?? null,
      quantity: Number(row.trip_quantity ?? 0),
      item_count: Number(row.trip_item_count ?? 0),
      has_menu_preorder: Boolean(row.has_menu_preorder),
      has_extras: Boolean(row.has_extras),
    },
  };
}

function toItemDomain(row) {
  return {
    id: row.id,
    bookingId: row.booking_id,
    bookableUnitId: row.bookable_unit_id,
    // P2.2E: `unit_label_snapshot` (taken at booking-creation time) wins
    // whenever present — a row created before this snapshot column
    // existed has `NULL` here and falls back to the live
    // `bookable_units`/`bookable_unit_types` LEFT JOIN from
    // `findItemsForBooking` below, exactly as every row did before this
    // change. `null` for a unit that no longer exists AND has no snapshot
    // (the LEFT JOIN makes that possible in principle even though no code
    // path in this repository hard-deletes a `bookable_units` row today;
    // see that method's own comment).
    unitLabel: row.unit_label_snapshot ?? row.unit_label ?? null,
    bookableUnitTypeCode: row.bookable_unit_type_code ?? null,
    dateFrom: toDateString(row.date_from),
    dateTo: toDateString(row.date_to),
    // Sprint A (Time-Aware Booking Foundation): snapshotted at
    // booking-creation time from the selected unit's own
    // `time_slot_start`/`time_slot_end` (see `bookingService.js#resolveItem`)
    // — never client-supplied, so there is nothing here for a client to
    // tamper with. `NULL` for every non-time-slot unit type and every
    // booking created before this migration, same additive/nullable shape
    // as `unit_label_snapshot` above.
    startTime: toTimeString(row.start_time),
    endTime: toTimeString(row.end_time),
    // Sprint B (Car Rental Pickup/Return Interval): snapshotted at
    // booking-creation time from the listing's own single registered
    // location (`bookingService.js#resolveItem` — same-location-return
    // model, see that file's `formatListingLocationLabel`) — never
    // client-supplied. `NULL` for every non-VEHICLE booking and every
    // booking created before this migration.
    pickupLocation: row.pickup_location_snapshot ?? null,
    returnLocation: row.return_location_snapshot ?? null,
    quantity: row.quantity,
    // Step L6.2H2B: a restaurant reservation's party size; NULL for every
    // other item and every booking created before migration 0052 — never 0.
    guestCount: row.guest_count ?? null,
    // Step L6.3B: NIGHTLY / HOURLY for a lodging item (immutable history of
    // what was booked), null for every other unit type.
    bookingMode: row.booking_mode ?? null,
    unitPriceAmount: row.unit_price_amount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toGuestDomain(row) {
  return {
    id: row.id,
    bookingItemId: row.booking_item_id,
    fullName: row.full_name,
    documentNumber: row.document_number,
  };
}

const BOOKING_SELECT = `
  b.id, b.booking_reference, b.customer_user_id, b.partner_id, b.listing_id,
  bt.code AS booking_type_code, b.status_id, bs.code AS status_code,
  b.customer_notes, b.vendor_notes, b.guest_contact_snapshot,
  cur.code AS currency_code, b.subtotal_amount, b.fees_amount, b.discount_amount, b.total_amount,
  dispcur.code AS display_currency_code, b.fx_amd_per_unit, b.fx_effective_at,
  b.display_subtotal_amount, b.display_total_amount,
  b.payment_method, ps.code AS payment_status_code,
  b.requested_at, b.confirmed_at, b.rejected_at, b.cancelled_at, b.completed_at,
  b.cancellation_reason, b.refund_status, b.created_at, b.updated_at
`;
/**
 * Step L6.2H3B: the booking's listing category, for the single-booking read
 * only — deliberately not part of `BOOKING_SELECT`, which the row-locking
 * `FOR UPDATE` read shares.
 */
const BOOKING_CATEGORY_SLUG_SELECT = `
  (SELECT lc.slug FROM listing_category_listing lcl
     JOIN listing_categories lc ON lc.id = lcl.category_id
     WHERE lcl.listing_id = b.listing_id
     ORDER BY lcl.category_id ASC LIMIT 1) AS listing_category_slug
`;
const BOOKING_FROM = `
  FROM bookings b
  JOIN booking_types bt ON bt.id = b.booking_type_id
  JOIN booking_statuses bs ON bs.id = b.status_id
  JOIN currencies cur ON cur.id = b.currency_id
  LEFT JOIN currencies dispcur ON dispcur.id = b.display_currency_id
  JOIN payment_statuses ps ON ps.id = b.payment_status_id
`;

/** The booked place: joined, because every booking keeps its listing row. */
const LISTING_PREVIEW_SELECT = `
  l.slug AS listing_slug, ltype.code AS listing_type_code,
  (l.deleted_at IS NULL AND ${scopePubliclyVisibleListing()}) AS listing_is_public,
  (SELECT cover.url FROM media cover
     WHERE cover.mediable_type = 'listing' AND cover.mediable_id = l.id
       AND cover.is_cover = 1 AND cover.deleted_at IS NULL
     ORDER BY cover.id LIMIT 1) AS listing_cover_url
`;
const LISTING_PREVIEW_JOIN = `
  JOIN listings l ON l.id = b.listing_id
  JOIN listing_types ltype ON ltype.id = l.listing_type_id
  JOIN listing_statuses ls ON ls.id = l.status_id
`;

/**
 * The booked days, hours, places and people of one booking. `LATERAL`
 * reads the items of the customer's bookings only, not of the whole table.
 * With several items, `trip_unit_label` names the first.
 */
const TRIP_JOIN = `
  LEFT JOIN LATERAL (
    SELECT MIN(bi.date_from) AS date_from, MAX(bi.date_to) AS date_to,
           MIN(bi.start_time) AS start_time, MAX(bi.end_time) AS end_time,
           SUM(bi.guest_count) AS guest_count, SUM(bi.quantity) AS quantity,
           COUNT(*) AS item_count, MIN(bi.id) AS first_item_id
    FROM booking_items bi WHERE bi.booking_id = b.id
  ) trip ON TRUE
  LEFT JOIN booking_items first_item ON first_item.id = trip.first_item_id
  LEFT JOIN bookable_units bu ON bu.id = first_item.bookable_unit_id
  LEFT JOIN bookable_unit_types but ON but.id = bu.bookable_unit_type_id
`;

/** Is the last booked day over, by the marketplace's own calendar? */
const TRIP_IS_OVER = `trip.date_to < ${BUSINESS_TODAY}`;

/** `customerBookingGroups.js` in SQL. */
const GROUP_CONDITIONS = Object.freeze({
  [CUSTOMER_BOOKING_GROUPS.REQUESTS]: "bs.code IN ('DRAFT', 'PENDING_VENDOR')",
  [CUSTOMER_BOOKING_GROUPS.UPCOMING]: `(bs.code = 'CONFIRMED' AND NOT (${TRIP_IS_OVER}))`,
  [CUSTOMER_BOOKING_GROUPS.PAST]: `(bs.code IN ('COMPLETED', 'NO_SHOW') OR (bs.code = 'CONFIRMED' AND ${TRIP_IS_OVER}))`,
  [CUSTOMER_BOOKING_GROUPS.CLOSED]:
    "bs.code IN ('REJECTED', 'CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_VENDOR', 'EXPIRED')",
});

const CUSTOMER_NAME = "CONCAT(cu.first_name, ' ', cu.last_name)";

/** What finds a booking in the list of the whole platform. */
const PLATFORM_KEYWORD_FIELDS = Object.freeze([
  'b.booking_reference',
  'cu.email',
  CUSTOMER_NAME,
  'p.display_name',
]);

/** JSON text compares byte by byte; a search ignores case like the columns do. */
const guestContactField = (name) =>
  `CONVERT(JSON_UNQUOTE(JSON_EXTRACT(b.guest_contact_snapshot, '$.${name}')) USING utf8mb4)
     COLLATE utf8mb4_unicode_ci`;

/**
 * What finds a booking in one company's list: only what the company sees on
 * the booking itself. The contact is the one the guest left for it, never
 * the account's own address.
 */
const COMPANY_KEYWORD_FIELDS = Object.freeze([
  'b.booking_reference',
  CUSTOMER_NAME,
  guestContactField('fullName'),
  guestContactField('email'),
  guestContactField('phone'),
  `(SELECT GROUP_CONCAT(kw_lt.title) FROM listing_translations kw_lt
      WHERE kw_lt.listing_id = b.listing_id)`,
]);

export class MySqlBookingRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  // --- lookups ---

  async findBookingTypeIdByCode(code, connection = this.#pool) {
    const [rows] = await connection.query(
      'SELECT id FROM booking_types WHERE code = ? LIMIT 1',
      [code],
    );
    return rows[0]?.id ?? null;
  }

  async findStatusIdByCode(code, connection = this.#pool) {
    const [rows] = await connection.query(
      'SELECT id FROM booking_statuses WHERE code = ? LIMIT 1',
      [code],
    );
    return rows[0]?.id ?? null;
  }

  async findPaymentStatusIdByCode(code, connection = this.#pool) {
    const [rows] = await connection.query(
      'SELECT id FROM payment_statuses WHERE code = ? LIMIT 1',
      [code],
    );
    return rows[0]?.id ?? null;
  }

  // --- bookings ---

  async createBooking(
    {
      bookingReference,
      customerUserId,
      partnerId,
      listingId,
      bookingTypeId,
      statusId,
      customerNotes,
      guestContactSnapshot,
      currencyId,
      subtotalAmount,
      totalAmount,
      // Pass 8 — all four optional; `null` together means "no display
      // currency snapshot," never a partially-populated FX record (see
      // `BookingService#createBooking`, which only ever sets all four or
      // none).
      displayCurrencyId = null,
      fxAmdPerUnit = null,
      fxEffectiveAt = null,
      displaySubtotalAmount = null,
      displayTotalAmount = null,
      paymentStatusId,
      requestedAt,
      createdBy,
    },
    connection = this.#pool,
  ) {
    try {
      const [result] = await connection.query(
        `INSERT INTO bookings
          (booking_reference, customer_user_id, partner_id, listing_id, booking_type_id, status_id,
           customer_notes, guest_contact_snapshot, currency_id, subtotal_amount, fees_amount,
           discount_amount, total_amount, display_currency_id, fx_amd_per_unit, fx_effective_at,
           display_subtotal_amount, display_total_amount,
           payment_method, payment_status_id, requested_at,
           created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.00, 0.00, ?, ?, ?, ?, ?, ?, 'offline', ?, ?, ?, ?)`,
        [
          bookingReference,
          customerUserId,
          partnerId,
          listingId,
          bookingTypeId,
          statusId,
          customerNotes ?? null,
          JSON.stringify(guestContactSnapshot),
          currencyId,
          subtotalAmount,
          totalAmount,
          displayCurrencyId,
          fxAmdPerUnit,
          fxEffectiveAt,
          displaySubtotalAmount,
          displayTotalAmount,
          paymentStatusId,
          requestedAt,
          createdBy,
          createdBy,
        ],
      );
      return this.findById(result.insertId, connection);
    } catch (err) {
      throw mapMysqlError(err);
    }
  }

  async findById(id, connection = this.#pool) {
    const [rows] = await connection.query(
      `SELECT ${BOOKING_SELECT}, ${BOOKING_CATEGORY_SLUG_SELECT} ${BOOKING_FROM} WHERE b.id = ? AND b.deleted_at IS NULL LIMIT 1`,
      [id],
    );
    return toBookingDomain(rows[0]);
  }

  /**
   * What the people who handle a booking recognize it by: the customer,
   * the company and the listing.
   */
  async findRecordNames(id, { languageCode }, connection = this.#pool) {
    const [rows] = await connection.query(
      `SELECT cu.first_name AS customer_first_name, cu.last_name AS customer_last_name,
              p.display_name AS partner_display_name,
              ${listingTitleIn('b.listing_id')} AS listing_title
       FROM bookings b
       LEFT JOIN users cu ON cu.id = b.customer_user_id
       LEFT JOIN partners p ON p.id = b.partner_id
       WHERE b.id = ?`,
      [languageCode, id],
    );
    const [row] = rows;
    return {
      customerFirstName: row?.customer_first_name ?? null,
      customerLastName: row?.customer_last_name ?? null,
      partnerDisplayName: row?.partner_display_name ?? null,
      listingTitle: row?.listing_title ?? null,
    };
  }

  /** Row-locks the booking for a status transition — must run inside a transaction (no pool default: `FOR UPDATE` outside a transaction is meaningless). */
  async lockById(id, connection) {
    const [rows] = await connection.query(
      `SELECT ${BOOKING_SELECT} ${BOOKING_FROM} WHERE b.id = ? AND b.deleted_at IS NULL FOR UPDATE`,
      [id],
    );
    return toBookingDomain(rows[0]);
  }

  async updateStatus(
    id,
    {
      statusId,
      confirmedAt,
      rejectedAt,
      cancelledAt,
      completedAt,
      cancellationReason,
    },
    connection = this.#pool,
  ) {
    const assignments = ['status_id = ?'];
    const values = [statusId];
    if (confirmedAt !== undefined) {
      assignments.push('confirmed_at = ?');
      values.push(confirmedAt);
    }
    if (rejectedAt !== undefined) {
      assignments.push('rejected_at = ?');
      values.push(rejectedAt);
    }
    if (cancelledAt !== undefined) {
      assignments.push('cancelled_at = ?');
      values.push(cancelledAt);
    }
    if (completedAt !== undefined) {
      assignments.push('completed_at = ?');
      values.push(completedAt);
    }
    if (cancellationReason !== undefined) {
      assignments.push('cancellation_reason = ?');
      values.push(cancellationReason);
    }

    await connection.query(
      `UPDATE bookings SET ${assignments.join(', ')} WHERE id = ?`,
      [...values, id],
    );
  }

  /** Phase 16 — the sole write path for the booking-facing payment summary column, called only from `BookingService#recordPaymentOutcome`. */
  async updatePaymentStatus(id, paymentStatusId, connection = this.#pool) {
    await connection.query(
      'UPDATE bookings SET payment_status_id = ? WHERE id = ?',
      [paymentStatusId, id],
    );
  }

  /** P0.2 — the sole write path for the initial `refund_status` transition out of `NOT_APPLICABLE`, called only from `BookingService#cancelBooking` after resolving `cancellationRefundPolicy.js`'s outcome. Every later transition (a resolved manual review) goes through `transitionRefundStatus` below instead. */
  async updateRefundStatus(id, refundStatus, connection = this.#pool) {
    await connection.query(
      'UPDATE bookings SET refund_status = ? WHERE id = ?',
      [refundStatus, id],
    );
  }

  /**
   * Launch-blocker remediation (P0-B) — conditional transition: only
   * writes when the booking's *current* `refund_status` still matches
   * `fromStatus`, and reports whether it did via `affectedRows`. This is
   * the write path for resolving a `REQUIRES_MANUAL_REVIEW` booking (to
   * either `MANUALLY_REFUNDED` or `RESOLVED_NO_REFUND`) — the WHERE
   * clause is what makes a duplicate/concurrent resolution attempt, or a
   * refund against a booking that was never in manual review, a safe
   * no-op rather than a data-corrupting overwrite.
   */
  async transitionRefundStatus(
    id,
    { fromStatus, toStatus },
    connection = this.#pool,
  ) {
    const [result] = await connection.query(
      'UPDATE bookings SET refund_status = ? WHERE id = ? AND refund_status = ?',
      [toStatus, id, fromStatus],
    );
    return result.affectedRows > 0;
  }

  /** Owner/admin/customer visibility is the Service's job — this is a plain filtered list. */
  async list(
    filters = {},
    { cursor = null, sort, limit = 20 } = {},
    connection = this.#pool,
  ) {
    const conditions = ['b.deleted_at IS NULL'];
    const params = [];
    const { includeNames = false } = filters;

    if (filters.customerUserId !== undefined) {
      conditions.push('b.customer_user_id = ?');
      params.push(filters.customerUserId);
    }
    if (filters.partnerId !== undefined) {
      conditions.push('b.partner_id = ?');
      params.push(filters.partnerId);
    }
    if (filters.statusCode !== undefined) {
      conditions.push('bs.code = ?');
      params.push(filters.statusCode);
    }
    // Launch-blocker remediation (P0-B/4D) — admin discoverability for
    // REQUIRES_MANUAL_REVIEW bookings (previously findable nowhere).
    // `b.refund_status` is a plain, unconstrained column (migration
    // 0028), filtered the same direct-equality way as `bs.code` above.
    if (filters.refundStatus !== undefined) {
      conditions.push('b.refund_status = ?');
      params.push(filters.refundStatus);
    }
    // Sprint D-2 (Partner Calendar source-aware UX): narrows to bookings
    // with at least one `booking_items` row (for this unit, when one is
    // named) whose stay overlaps [dateFrom, dateTo] — an EXISTS subquery
    // rather than a JOIN so a booking with several matching items still
    // yields exactly one row, same "don't fan out the outer row set"
    // convention as the `trip` subquery below.
    const { unitId, dateFrom, dateTo } = filters;
    if ([unitId, dateFrom, dateTo].some((value) => value !== undefined)) {
      const itemConditions = ['bi.booking_id = b.id'];
      const itemParams = [];
      if (unitId !== undefined) {
        itemConditions.push('bi.bookable_unit_id = ?');
        itemParams.push(unitId);
      }
      if (dateFrom !== undefined) {
        itemConditions.push('bi.date_to >= ?');
        itemParams.push(dateFrom);
      }
      if (dateTo !== undefined) {
        itemConditions.push('bi.date_from <= ?');
        itemParams.push(dateTo);
      }
      conditions.push(
        `EXISTS (SELECT 1 FROM booking_items bi WHERE ${itemConditions.join(' AND ')})`,
      );
      params.push(...itemParams);
    }

    if (filters.listingId !== undefined) {
      conditions.push('b.listing_id = ?');
      params.push(filters.listingId);
    }

    // `keyword` needs the joined names, so it only comes with `includeNames`.
    if (filters.keyword !== undefined) {
      const fields =
        filters.partnerId === undefined
          ? PLATFORM_KEYWORD_FIELDS
          : COMPANY_KEYWORD_FIELDS;
      conditions.push(
        `(${fields.map((field) => `${field} LIKE ?`).join(' OR ')})`,
      );
      params.push(...fields.map(() => `%${filters.keyword}%`));
    }
    if (filters.createdFrom !== undefined) {
      conditions.push(fromBusinessDay('b.created_at'));
      params.push(filters.createdFrom);
    }
    if (filters.createdTo !== undefined) {
      conditions.push(throughBusinessDay('b.created_at'));
      params.push(filters.createdTo);
    }

    const keyset = idKeyset('b.id', { cursor, sort });
    if (keyset.condition) {
      conditions.push(keyset.condition);
      params.push(...keyset.params);
    }

    const [rows] = await connection.query(
      `SELECT ${BOOKING_SELECT}, trip.date_from AS trip_date_from, trip.date_to AS trip_date_to
       ${includeNames ? `, cu.first_name AS customer_first_name, cu.last_name AS customer_last_name, p.display_name AS partner_display_name, ${listingTitleIn('b.listing_id')} AS listing_title` : ''}
       ${BOOKING_FROM}
       LEFT JOIN (
         SELECT booking_id, MIN(date_from) AS date_from, MAX(date_to) AS date_to
         FROM booking_items
         GROUP BY booking_id
       ) trip ON trip.booking_id = b.id
       ${includeNames ? 'LEFT JOIN users cu ON cu.id = b.customer_user_id LEFT JOIN partners p ON p.id = b.partner_id' : ''}
       WHERE ${conditions.join(' AND ')}
       ORDER BY ${keyset.orderBy}
       LIMIT ?`,
      [
        ...(includeNames ? [filters.languageCode ?? null] : []),
        ...params,
        limit + 1,
      ],
    );

    const { rows: pageRows, meta } = buildPageMeta(rows, limit, (row) => ({
      id: row.id,
    }));
    return { rows: pageRows.map(toBookingDomain), meta };
  }

  /** The booked place of one booking, as its customer's list shows it. */
  async findListingPreview(id, connection = this.#pool) {
    const [[row]] = await connection.query(
      `SELECT ${LISTING_PREVIEW_SELECT}
       FROM bookings b ${LISTING_PREVIEW_JOIN}
       WHERE b.id = ?`,
      [id],
    );
    return row ? toListingPreviewDomain(row) : {};
  }

  /**
   * A customer's own bookings, each once, with the booked place in the
   * asked language and the days of the trip.
   */
  async listForCustomer(
    customerUserId,
    { group, statusCode, refundStatus, languageCode = null },
    { cursor = null, sort, limit = 20 } = {},
    connection = this.#pool,
  ) {
    const conditions = ['b.deleted_at IS NULL', 'b.customer_user_id = ?'];
    const params = [customerUserId];
    if (group !== undefined) conditions.push(GROUP_CONDITIONS[group]);
    if (statusCode !== undefined) {
      conditions.push('bs.code = ?');
      params.push(statusCode);
    }
    if (refundStatus !== undefined) {
      conditions.push('b.refund_status = ?');
      params.push(refundStatus);
    }

    const byTripDate = sort === 'soonest';
    const keyset = byTripDate
      ? dateKeyset('trip.date_from', 'b.id', { cursor })
      : idKeyset('b.id', { cursor, sort });
    if (keyset.condition) {
      conditions.push(keyset.condition);
      params.push(...keyset.params);
    }

    const [rows] = await connection.query(
      `SELECT ${BOOKING_SELECT}, ${BOOKING_CATEGORY_SLUG_SELECT}, ${LISTING_PREVIEW_SELECT},
              p.display_name AS partner_display_name,
              ${listingTitleIn('b.listing_id')} AS listing_title,
              trip.date_from AS trip_date_from, trip.date_to AS trip_date_to,
              trip.start_time AS trip_start_time, trip.end_time AS trip_end_time,
              trip.guest_count AS trip_guest_count, trip.quantity AS trip_quantity,
              trip.item_count AS trip_item_count,
              COALESCE(first_item.unit_label_snapshot, bu.unit_label) AS trip_unit_label,
              but.code AS trip_unit_type,
              EXISTS (SELECT 1 FROM booking_item_menu_selections ms
                        JOIN booking_items mi ON mi.id = ms.booking_item_id
                        WHERE mi.booking_id = b.id) AS has_menu_preorder,
              EXISTS (SELECT 1 FROM booking_item_catalog_selections cs
                        JOIN booking_items ci ON ci.id = cs.booking_item_id
                        WHERE ci.booking_id = b.id) AS has_extras
       ${BOOKING_FROM}
       ${LISTING_PREVIEW_JOIN}
       ${TRIP_JOIN}
       LEFT JOIN partners p ON p.id = b.partner_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY ${keyset.orderBy}
       LIMIT ?`,
      [languageCode, ...params, limit + 1],
    );

    const page = buildPageMeta(rows, limit, (row) =>
      byTripDate
        ? { id: row.id, date: toDateString(row.trip_date_from) }
        : { id: row.id },
    );
    return { ...page, rows: page.rows.map(toCustomerBookingDomain) };
  }

  // --- booking_items ---

  async createBookingItem(
    {
      bookingId,
      bookableUnitId,
      unitLabelSnapshot,
      dateFrom,
      dateTo,
      startTime,
      endTime,
      pickupLocationSnapshot,
      returnLocationSnapshot,
      quantity,
      guestCount,
      unitPriceAmount,
      bookingMode,
    },
    connection = this.#pool,
  ) {
    const [result] = await connection.query(
      `INSERT INTO booking_items
        (booking_id, bookable_unit_id, unit_label_snapshot, date_from, date_to, start_time, end_time,
         pickup_location_snapshot, return_location_snapshot, quantity, guest_count, unit_price_amount,
         booking_mode)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bookingId,
        bookableUnitId,
        unitLabelSnapshot ?? null,
        dateFrom,
        dateTo,
        startTime ?? null,
        endTime ?? null,
        pickupLocationSnapshot ?? null,
        returnLocationSnapshot ?? null,
        quantity,
        guestCount ?? null,
        unitPriceAmount,
        bookingMode ?? null,
      ],
    );
    return result.insertId;
  }

  /**
   * P2.2B: LEFT JOINs `bookable_units`/`bookable_unit_types` purely to
   * enrich the response with `unit_label`/`bookable_unit_type` (same
   * "join to enrich, never a second write-owner" convention this
   * repository already follows elsewhere) — read-only, no new capability,
   * no migration; `booking_items.bookable_unit_id` already carries the
   * live FK this joins through.
   *
   * P2.2E: the live-joined `bu.unit_label` is now only a FALLBACK for rows
   * created before `unit_label_snapshot` existed — `toItemDomain` prefers
   * the snapshot whenever it's non-null. The JOIN itself stays exactly as
   * it was (still needed for `bookable_unit_type_code` on every row, and
   * as the legacy-row fallback), it just no longer solely determines the
   * displayed label for a post-migration booking.
   */
  async findItemsForBooking(bookingId, connection = this.#pool) {
    const [rows] = await connection.query(
      `SELECT bi.*, bu.unit_label, but.code AS bookable_unit_type_code
       FROM booking_items bi
       LEFT JOIN bookable_units bu ON bu.id = bi.bookable_unit_id
       LEFT JOIN bookable_unit_types but ON but.id = bu.bookable_unit_type_id
       WHERE bi.booking_id = ?
       ORDER BY bi.id ASC`,
      [bookingId],
    );
    return rows.map(toItemDomain);
  }

  // --- booking_guests ---

  async createBookingGuest(
    { bookingItemId, fullName, documentNumber },
    connection = this.#pool,
  ) {
    const [result] = await connection.query(
      `INSERT INTO booking_guests (booking_item_id, full_name, document_number)
       VALUES (?, ?, ?)`,
      [bookingItemId, fullName, documentNumber ?? null],
    );
    return result.insertId;
  }

  async findGuestsForBookingItems(bookingItemIds, connection = this.#pool) {
    if (bookingItemIds.length === 0) return [];
    const placeholders = bookingItemIds.map(() => '?').join(', ');
    const [rows] = await connection.query(
      `SELECT * FROM booking_guests WHERE booking_item_id IN (${placeholders}) ORDER BY id ASC`,
      bookingItemIds,
    );
    return rows.map(toGuestDomain);
  }

  // --- booking_item_menu_selections (restaurant menu pre-order) ---

  /** One insert for the whole pre-order: immutable booking-time snapshots. */
  async createMenuSelections(
    bookingItemId,
    { lines, currencyId },
    connection = this.#pool,
  ) {
    if (lines.length === 0) return;
    await connection.query(
      `INSERT INTO booking_item_menu_selections
         (booking_item_id, menu_item_id, item_title_snapshot, section_title_snapshot,
          language_code_snapshot, quantity, unit_price_amount, currency_id, sort_order)
       VALUES ?`,
      [
        lines.map((line) => [
          bookingItemId,
          line.menuItemId,
          line.title,
          line.sectionTitle,
          line.languageCode,
          line.quantity,
          line.unitPrice.toDecimalString(),
          currencyId,
          line.sortOrder,
        ]),
      ],
    );
  }

  /** Every pre-order line of these booking items, in one query. */
  async findMenuSelectionsForBookingItems(
    bookingItemIds,
    connection = this.#pool,
  ) {
    if (bookingItemIds.length === 0) return [];
    const [rows] = await connection.query(
      `SELECT s.booking_item_id, s.menu_item_id, s.item_title_snapshot,
              s.section_title_snapshot, s.language_code_snapshot, s.quantity,
              s.unit_price_amount, cur.code AS currency_code
       FROM booking_item_menu_selections s
       JOIN currencies cur ON cur.id = s.currency_id
       WHERE s.booking_item_id IN (?)
       ORDER BY s.booking_item_id ASC, s.sort_order ASC, s.id ASC`,
      [bookingItemIds],
    );
    return rows.map((row) => ({
      bookingItemId: Number(row.booking_item_id),
      menuItemId: row.menu_item_id === null ? null : Number(row.menu_item_id),
      title: row.item_title_snapshot,
      sectionTitle: row.section_title_snapshot,
      languageCode: row.language_code_snapshot,
      quantity: Number(row.quantity),
      unitPriceAmount: String(row.unit_price_amount),
      currencyCode: row.currency_code,
    }));
  }

  // --- booking_item_catalog_selections (Phase B5 optional extras) ---

  /** One insert for the item's selections: immutable booking-time snapshots. */
  async createCatalogSelections(
    bookingItemId,
    { lines, currencyId },
    connection = this.#pool,
  ) {
    if (lines.length === 0) return;
    await connection.query(
      `INSERT INTO booking_item_catalog_selections
         (booking_item_id, catalog_item_id, offering_type_snapshot, item_title_snapshot,
          section_title_snapshot, language_code_snapshot, pricing_basis_snapshot,
          quantity, multiplier, unit_price_amount, line_total_amount, currency_id, sort_order)
       VALUES ?`,
      [
        lines.map((line) => [
          bookingItemId,
          line.catalogItemId,
          line.offeringType,
          line.title,
          line.sectionTitle,
          line.languageCode,
          line.pricingBasis,
          line.quantity,
          line.multiplier,
          line.unitPrice.toDecimalString(),
          line.lineTotal.toDecimalString(),
          currencyId,
          line.sortOrder,
        ]),
      ],
    );
  }

  /** Every extras line of these booking items, in one query. */
  async findCatalogSelectionsForBookingItems(
    bookingItemIds,
    connection = this.#pool,
  ) {
    if (bookingItemIds.length === 0) return [];
    const [rows] = await connection.query(
      `SELECT s.booking_item_id, s.catalog_item_id, s.offering_type_snapshot,
              s.item_title_snapshot, s.section_title_snapshot, s.language_code_snapshot,
              s.pricing_basis_snapshot, s.quantity, s.multiplier,
              s.unit_price_amount, s.line_total_amount, cur.code AS currency_code
       FROM booking_item_catalog_selections s
       JOIN currencies cur ON cur.id = s.currency_id
       WHERE s.booking_item_id IN (?)
       ORDER BY s.booking_item_id ASC, s.sort_order ASC, s.id ASC`,
      [bookingItemIds],
    );
    return rows.map((row) => ({
      bookingItemId: Number(row.booking_item_id),
      catalogItemId:
        row.catalog_item_id === null ? null : Number(row.catalog_item_id),
      offeringType: row.offering_type_snapshot,
      title: row.item_title_snapshot,
      sectionTitle: row.section_title_snapshot,
      languageCode: row.language_code_snapshot,
      pricingBasis: row.pricing_basis_snapshot,
      quantity: Number(row.quantity),
      multiplier: Number(row.multiplier),
      unitPriceAmount: String(row.unit_price_amount),
      lineTotalAmount: String(row.line_total_amount),
      currencyCode: row.currency_code,
    }));
  }

  // --- booking_status_history ---

  async createStatusHistory(
    { bookingId, fromStatusId, toStatusId, changedBy },
    connection = this.#pool,
  ) {
    await connection.query(
      `INSERT INTO booking_status_history (booking_id, from_status_id, to_status_id, changed_by)
       VALUES (?, ?, ?, ?)`,
      [bookingId, fromStatusId ?? null, toStatusId, changedBy ?? null],
    );
  }

  async findStatusHistoryForBooking(bookingId, connection = this.#pool) {
    const [rows] = await connection.query(
      `SELECT bh.id, bh.booking_id, fs.code AS from_status_code, ts.code AS to_status_code,
              bh.changed_by, bh.created_at
       FROM booking_status_history bh
       LEFT JOIN booking_statuses fs ON fs.id = bh.from_status_id
       JOIN booking_statuses ts ON ts.id = bh.to_status_id
       WHERE bh.booking_id = ?
       ORDER BY bh.id ASC`,
      [bookingId],
    );
    return rows;
  }

  /** Bookings still `PENDING_VENDOR` past their SLA window — the scheduled expiry sweep's read. */
  async findPendingVendorPastSla(slaHours, limit, connection = this.#pool) {
    const [rows] = await connection.query(
      `SELECT ${BOOKING_SELECT} ${BOOKING_FROM}
       WHERE bs.code = 'PENDING_VENDOR' AND b.deleted_at IS NULL
         AND b.requested_at <= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL ? HOUR)
       ORDER BY b.requested_at ASC
       LIMIT ?`,
      [slaHours, limit],
    );
    return rows.map(toBookingDomain);
  }

  /**
   * Locks one booking for the SLA sweep, if it still waits for the partner
   * and nobody else is working on it. `null` when it was answered or expired
   * since `findPendingVendorPastSla` read it, or is locked right now: the
   * next sweep looks at it again. Only the booking's own row is locked.
   */
  async lockIfPendingVendor(id, connection) {
    const [rows] = await connection.query(
      `SELECT ${BOOKING_SELECT} ${BOOKING_FROM}
       WHERE b.id = ? AND bs.code = 'PENDING_VENDOR' AND b.deleted_at IS NULL
       FOR UPDATE OF b SKIP LOCKED`,
      [id],
    );
    return rows.length > 0 ? toBookingDomain(rows[0]) : null;
  }
}

export default MySqlBookingRepository;
