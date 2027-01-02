/**
 * PartnerScheduleService — what the people who receive a company's guests
 * need through the day: who starts, stays and ends on a day, and what has
 * changed lately. Reading only, for whoever may view the company's bookings.
 */

import { PARTNER_CAPABILITIES } from '../../../core/domain/partnerCapabilities.js';
import { assertPartnerCapability } from '../authorization/partnerAuthorization.js';

/** A request may still become a visit; what was refused or cancelled will not. */
const STATUSES_ON_SCHEDULE = Object.freeze([
  'PENDING_VENDOR',
  'CONFIRMED',
  'COMPLETED',
  'NO_SHOW',
]);

/** Being sent is not a change: new requests have a list of their own. */
const STATUSES_BEFORE_A_CHANGE = Object.freeze(['DRAFT', 'PENDING_VENDOR']);

const DAY_LIMIT = 100;
const CHANGES_LIMIT = 6;
const CHANGES_SINCE_DAYS = 7;

/** Which part of a booking a day is. */
export function resolvePhase({ dateFrom, dateTo }, day) {
  if (dateFrom === day) return 'STARTS';
  return dateTo === day ? 'ENDS' : 'CONTINUES';
}

function resolveActor({ changedBy, customerUserId }, principal) {
  if (changedBy === null) return 'SYSTEM';
  if (changedBy === principal.userId) return 'SELF';
  return changedBy === customerUserId ? 'GUEST' : 'COMPANY';
}

export class PartnerScheduleService {
  #scheduleRepository;

  #dashboardRepository;

  /** @param {{scheduleRepository: object, dashboardRepository: object}} deps */
  constructor({ scheduleRepository, dashboardRepository }) {
    this.#scheduleRepository = scheduleRepository;
    this.#dashboardRepository = dashboardRepository;
  }

  /**
   * @param {object} principal
   * @param {number} partnerId
   * @param {{date?: string}} request - without a date, today
   * @param {string|null} languageCode - for the titles of listings
   */
  async getDay(principal, partnerId, { date }, languageCode) {
    await this.#assertCanViewBookings(principal, partnerId);
    const today = await this.#dashboardRepository.readToday();
    const day = date ?? today;
    const { total, rows } = await this.#scheduleRepository.getBookingsOnDay(
      partnerId,
      { day, statuses: STATUSES_ON_SCHEDULE, languageCode, limit: DAY_LIMIT },
    );
    const itemsByBooking = await this.#readItems(rows);
    return {
      today,
      day,
      total,
      bookings: rows.map((booking) => ({
        ...booking,
        phase: resolvePhase(booking, day),
        items: itemsByBooking.get(booking.id) ?? [],
      })),
    };
  }

  /** The latest changes of the company's bookings, the newest first. */
  async getChanges(principal, partnerId, languageCode) {
    await this.#assertCanViewBookings(principal, partnerId);
    const changes = await this.#scheduleRepository.getLatestChanges(partnerId, {
      sinceDays: CHANGES_SINCE_DAYS,
      except: STATUSES_BEFORE_A_CHANGE,
      languageCode,
      limit: CHANGES_LIMIT,
    });
    return changes.map((change) => ({
      ...change,
      actor: resolveActor(change, principal),
    }));
  }

  async #assertCanViewBookings(principal, partnerId) {
    await assertPartnerCapability(
      principal,
      partnerId,
      PARTNER_CAPABILITIES.VIEW_BOOKINGS,
    );
  }

  async #readItems(bookings) {
    const byBooking = new Map();
    if (bookings.length === 0) return byBooking;
    const items = await this.#scheduleRepository.getItemsOf(
      bookings.map(({ id }) => id),
    );
    items.forEach((item) => {
      const siblings = byBooking.get(item.bookingId) ?? [];
      byBooking.set(item.bookingId, [...siblings, item]);
    });
    return byBooking;
  }
}

export default PartnerScheduleService;
