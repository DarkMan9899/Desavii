/**
 * AvailabilityService — public Service for the Availability & Calendar
 * Foundation module (Sprint 9, redesigned twice: first to build on
 * `bookable_units`/`availability_calendar` instead of `blackout_dates`,
 * then to make unit *existence* an explicit, inventory-agnostic decision
 * instead of an automatic side effect of writing a calendar entry).
 *
 * The `AvailabilityCheckService` slice of `BACKEND_ARCHITECTURE.md`'s
 * Module Catalog entry #15: owns `availability_calendar` read/write
 * directly, composes `BookableUnitService` (unit CRUD) and
 * `BlackoutService` (the complementary veto layer) rather than owning
 * their tables itself. Depends on `ListingService`'s public interface for
 * listing existence and visibility, exactly like Auth depends on
 * `UserService` — never a second Listings repository.
 *
 * **Availability is inventory-agnostic**: it never decides that a listing
 * *should* have a bookable unit, of what type, or how many. `registerUnit`/
 * `retireUnit` expose that capability, but only ever act in response to an
 * explicit caller request — today, a host calling this module's own API;
 * later, a per-type inventory module (Hotels, Tours, ...) calling the same
 * methods once it creates real inventory rows. `setAvailability` (the
 * calendar write path) *consumes* an existing `unitId` — it never creates
 * one, so a request against a unit that doesn't exist fails plainly rather
 * than silently provisioning one. Which listing types get one unit,
 * several, or none is a business rule that intentionally lives nowhere in
 * this file.
 *
 * The public `/availability` write path may only ever persist
 * `AVAILABLE`/`BLOCKED` calendar rows — `BOOKED`/`HELD` are reserved for
 * the Booking Engine and are rejected outright (`UNWRITABLE_STATUS`).
 * This is unchanged by Sprint 10: `reserveCapacity`/`releaseHold`/
 * `consumeHold` (below) never write `status_id` at all — capacity for a
 * held or booked date is tracked entirely through `quantity_available`,
 * so the write-guard this file already enforced needed no relaxation.
 * No `availability.*` permission key exists yet (`seeds/
 * 004_roles_and_permissions.js`), so every mutation and management list
 * are gated on `listing.update` (owner fallback) or `listing.moderate`
 * (admin-wide), mirroring `ListingService`'s own reuse of
 * `listing.update` for media management.
 *
 * **Sprint 10 addition**: `reserveCapacity`/`releaseHold`/`consumeHold`
 * are new, additive capabilities over `reservation_holds` (owned here,
 * same as the other three tables) and `availability_calendar.
 * quantity_available` — called only by the `booking-holds`/`bookings`
 * modules as a Service-to-Service dependency, never exposed as new HTTP
 * routes on `/availability`. Availability still never decides, on its
 * own initiative, that a unit should be held or booked — it only ever
 * acts on an explicit caller request, the same inventory-agnostic rule
 * `registerUnit` already established.
 */

import { randomUUID } from 'node:crypto';
import {
  AuthenticationError,
  AuthorizationError,
  ConflictError,
  ValidationError,
  NotFoundError,
} from '../../../errors/AppError.js';
import { assertCompanyCapabilityOrPermission } from '../../partners/authorization/partnerAuthorization.js';
import { findCurrencyByCode } from '../../../infrastructure/database/repositories/currencyRepository.js';
import { withTransaction } from '../../../infrastructure/database/transaction.js';
import {
  enumerateDates,
  expandCalendarDays,
  isVetoedByBlackout,
  toDayRanges,
} from '../../../core/domain/calendarExpansion.js';
import { PARTNER_CAPABILITIES } from '../../../core/domain/partnerCapabilities.js';
import {
  resolveConsumedRange,
  isAccommodationUnitType,
} from '../../../core/domain/accommodationDateSemantics.js';
import {
  resolveBookingStart,
  isBookingStartInPast,
} from '../../../core/domain/bookingTimebase.js';
import { evaluateBookingRules } from '../../../core/domain/bookingRuleEvaluation.js';
import {
  RESTAURANT_RESERVATION_QUANTITY,
  restaurantReservationCharge,
} from '../../../core/domain/restaurantReservation.js';
import { resolvePriceForDate } from '../../../core/domain/accommodationPriceResolution.js';
import { sumUnitRangePrice } from '../../../core/domain/unitRangePrice.js';
import { quoteItemTotal } from '../../../core/domain/bookingQuote.js';
import {
  isVehicleUnitType,
  isRestaurantUnitType,
  validateRentalInterval,
} from '../../../core/domain/rentalIntervalValidation.js';
import { isWithinOpeningHours } from '../../../core/domain/openingHours.js';
import { createDomainEvent } from '../../../core/events/createDomainEvent.js';
import { EVENT_TYPES } from '../../../core/events/eventTypes.js';
import { createNoOpEventBus } from '../../../core/events/domainEventBus.js';
import { resolveLocaleIds } from '../../../infrastructure/database/repositories/languageRepository.js';
import {
  isAllowedMimeType,
  isWithinSizeLimit,
  classifyMimeType,
} from '../../media/validators/mediaConstraints.js';
import { validateAndProcessImage } from '../../media/validators/imageContentValidator.js';
import {
  isBookableUnitTypeAllowed,
  isSingleUnitListingType,
} from '../../../core/domain/listingTypeBookableUnitTypes.js';
import {
  findInapplicableUnitFields,
  supportsRoomDetails,
} from '../../../core/domain/bookableUnitFieldApplicability.js';
import {
  BOOKING_MODES,
  HOURLY_BOOKING_UNIT_TYPE,
  HOURS_PER_DAY,
  HOURLY_STAY_ISSUES,
  parseWholeHour,
  formatHour,
  peakOccupiedQuantity,
  validateHourlyConfig,
  validateHourlyStay,
  hasHourlyStayStarted,
  hourlyStayUnitPrice,
  resolveBookingMode,
} from '../../../core/domain/hourlyStay.js';
import { Money } from '../../../core/domain/money.js';

// Step L6.2B — a unit-type-specific field supplied for a unit type that
// doesn't use it is rejected field by field (never silently stored as
// hidden, unreachable state).
function assertUnitFieldsApplicable(unitTypeCode, input) {
  const inapplicable = findInapplicableUnitFields(unitTypeCode, input);
  if (inapplicable.length > 0) {
    throw new ValidationError(
      'One or more fields do not apply to this kind of unit.',
      inapplicable.map((field) => ({
        field,
        issue: 'NOT_APPLICABLE_FOR_UNIT_TYPE',
      })),
    );
  }
}

// Step L6.2B — room description/amenities/photos only exist for a
// HOTEL_ROOM (see `bookableUnitFieldApplicability.js`). Reads and removals
// stay open so a legacy unit is never stuck with unmanageable data.
function assertRoomDetailsSupported(unit) {
  if (!supportsRoomDetails(unit.bookableUnitTypeCode)) {
    throw new ValidationError('Room details apply only to hotel rooms.', [
      { field: 'bookableUnitType', issue: 'ROOM_DETAILS_NOT_APPLICABLE' },
    ]);
  }
}

// Step L6.3B — a room's effective hourly configuration: its stored values
// overlaid with whatever an update supplies (`undefined` keeps the stored
// value, `null` clears it).
function mergeHourlyConfig(stored, input) {
  const pick = (field, storedValue) =>
    input[field] !== undefined ? input[field] : storedValue;
  return {
    enabled: pick('hourlyEnabled', stored?.hourlyEnabled ?? false),
    priceAmount: pick('hourlyPriceAmount', stored?.hourlyPriceAmount ?? null),
    priceCurrency: pick(
      'hourlyPriceCurrency',
      stored?.hourlyPriceCurrencyCode ?? null,
    ),
    minHours: pick(
      'hourlyMinDurationHours',
      stored?.hourlyMinDurationHours ?? null,
    ),
    maxHours: pick(
      'hourlyMaxDurationHours',
      stored?.hourlyMaxDurationHours ?? null,
    ),
    availableFrom: pick(
      'hourlyAvailableFrom',
      stored?.hourlyAvailableFrom ?? null,
    ),
    availableUntil: pick(
      'hourlyAvailableUntil',
      stored?.hourlyAvailableUntil ?? null,
    ),
  };
}

function assertHourlyConfigValid(config) {
  const issues = validateHourlyConfig(config);
  if (issues.length > 0) {
    throw new ValidationError(
      'The hourly booking settings are incomplete or inconsistent.',
      issues,
    );
  }
}

/** The hourly fields a register/update payload writes (`undefined` = untouched). */
function toHourlyWriteFields(input, hourlyPriceCurrencyId) {
  return {
    hourlyEnabled: input.hourlyEnabled,
    hourlyPriceAmount: input.hourlyPriceAmount,
    hourlyPriceCurrencyId,
    hourlyMinDurationHours: input.hourlyMinDurationHours,
    hourlyMaxDurationHours: input.hourlyMaxDurationHours,
    hourlyAvailableFrom: input.hourlyAvailableFrom,
    hourlyAvailableUntil: input.hourlyAvailableUntil,
  };
}

function isHourlyUnit(unit) {
  return unit.bookableUnitTypeCode === HOURLY_BOOKING_UNIT_TYPE;
}

/** Peak hourly occupancy per date, from a range of timed reservations. */
function hourlyPeaksByDate(reservations) {
  const byDate = new Map();
  reservations.forEach((reservation) => {
    const list = byDate.get(reservation.date) ?? [];
    list.push(reservation);
    byDate.set(reservation.date, list);
  });
  return new Map(
    [...byDate].map(([date, list]) => [
      date,
      peakOccupiedQuantity(list, 0, HOURS_PER_DAY),
    ]),
  );
}

const MANAGE_PERMISSION = 'listing.update';
const ADMIN_PERMISSION = 'listing.moderate';
const WRITABLE_STATUSES = Object.freeze(['AVAILABLE', 'BLOCKED']);
const PUBLIC_RANGES_LIMIT = 100;
const EXPIRY_SWEEP_BATCH_SIZE = 200;
const BLOCK_NOT_FOUND = 'Inventory block not found.';
const EXTERNAL_RESERVATION_NOT_FOUND = 'External reservation not found.';

// Phase 17 §29 — the fixed vocabulary `inventory_ledger.source_type` uses.
export const LEDGER_SOURCE_TYPES = Object.freeze({
  TRAVELHUB_HOLD: 'TRAVELHUB_HOLD',
  TRAVELHUB_BOOKING: 'TRAVELHUB_BOOKING',
  MANUAL_BLOCK: 'MANUAL_BLOCK',
  EXTERNAL_RESERVATION: 'EXTERNAL_RESERVATION',
  CONNECTOR_SYNC: 'CONNECTOR_SYNC',
  ADJUSTMENT: 'ADJUSTMENT',
});

// Phase 17 §11 — closed vocabulary `inventory_blocks.reason_code` uses.
export const BLOCK_REASON_CODES = Object.freeze([
  'MAINTENANCE',
  'OWNER_USE',
  'OPERATIONAL',
  'PRIVATE_EVENT',
  'STAFF_UNAVAILABLE',
  'VEHICLE_UNAVAILABLE',
  'WEATHER',
  'OTHER',
]);

// Phase 17 §10 — closed vocabulary `external_reservations.source_code` uses.
export const EXTERNAL_RESERVATION_SOURCE_CODES = Object.freeze([
  'PHONE',
  'WALK_IN',
  'PARTNER_WEBSITE',
  'BOOKING_COM',
  'EXPEDIA',
  'AIRBNB',
  'TRAVEL_AGENCY',
  'CONNECTOR',
  'OTHER',
]);

function assertWritableStatus(status) {
  if (!WRITABLE_STATUSES.includes(status)) {
    throw new ValidationError(
      'Only AVAILABLE or BLOCKED may be set through this endpoint — BOOKED/HELD are reserved for the Booking Engine.',
      [{ field: 'status', issue: 'UNWRITABLE_STATUS' }],
    );
  }
}

/** Groups hold rows sharing one (unit, date range) so their capacity is restored in one update per date, not one per row. */
function groupHoldsByRange(holds) {
  const groups = new Map();
  holds.forEach((hold) => {
    const key = `${hold.bookableUnitId}:${hold.dateFrom}:${hold.dateTo}`;
    const existing = groups.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      groups.set(key, {
        bookableUnitId: hold.bookableUnitId,
        dateFrom: hold.dateFrom,
        dateTo: hold.dateTo,
        count: 1,
      });
    }
  });
  return [...groups.values()];
}

export class AvailabilityService {
  #availabilityCalendarRepository;

  #reservationHoldRepository;

  #bookableUnitService;

  #blackoutService;

  #listingService;

  #openingHoursService;

  #permissionResolver;

  #auditLogger;

  #inventoryLedgerRepository;

  #inventoryBlockRepository;

  #externalReservationRepository;

  #hourlyInventoryRepository;

  #eventBus;

  #storageProvider;

  constructor({
    availabilityCalendarRepository,
    reservationHoldRepository,
    bookableUnitService,
    blackoutService,
    listingService,
    openingHoursService = null,
    permissionResolver,
    auditLogger,
    inventoryLedgerRepository,
    inventoryBlockRepository,
    externalReservationRepository,
    hourlyInventoryRepository,
    eventBus = createNoOpEventBus(),
    storageProvider,
  }) {
    this.#availabilityCalendarRepository = availabilityCalendarRepository;
    this.#reservationHoldRepository = reservationHoldRepository;
    this.#bookableUnitService = bookableUnitService;
    this.#blackoutService = blackoutService;
    this.#listingService = listingService;
    this.#openingHoursService = openingHoursService;
    this.#permissionResolver = permissionResolver;
    this.#auditLogger = auditLogger;
    this.#inventoryLedgerRepository = inventoryLedgerRepository;
    this.#inventoryBlockRepository = inventoryBlockRepository;
    this.#externalReservationRepository = externalReservationRepository;
    this.#hourlyInventoryRepository = hourlyInventoryRepository;
    this.#eventBus = eventBus;
    this.#storageProvider = storageProvider;
  }

  /** Company capability (D24) or the global admin `permissionKey`. */
  async #assertCompanyAccess(principal, partnerId, capability, permissionKey) {
    await assertCompanyCapabilityOrPermission({
      principal,
      partnerId,
      capability,
      permissionKey,
      permissionResolver: this.#permissionResolver,
    });
  }

  /**
   * Loads the listing (`getListing`'s 404-masking applies) then asserts
   * `capability` — `MANAGE_LISTINGS` (rooms/units content) by default — or
   * the `listing.update` admin permission.
   */
  async #loadListingForManagement(
    principal,
    listingId,
    capability = PARTNER_CAPABILITIES.MANAGE_LISTINGS,
  ) {
    const listing = await this.#listingService.getListing(principal, listingId);
    await this.#assertCompanyAccess(
      principal,
      listing.partnerId,
      capability,
      MANAGE_PERMISSION,
    );
    return listing;
  }

  /**
   * Phase A1 — `#loadListingForManagement` plus the under-review content
   * lock (`ListingService#assertNotUnderReview`): a bookable unit's type,
   * capacity, price, description, amenities and photos are reviewed
   * content. Calendar, blackouts and blocks stay operational.
   */
  async #loadListingForContentEdit(principal, listingId) {
    const listing = await this.#loadListingForManagement(principal, listingId);
    this.#listingService.assertNotUnderReview(listing);
    return listing;
  }

  /**
   * A calendar write changes status/quantity (`MANAGE_AVAILABILITY`) and,
   * when it carries a price override, pricing (`MANAGE_PRICING`) — an
   * Employee may operate the calendar but never set prices (D24).
   */
  async #assertCalendarWrite(principal, listingId, fields) {
    const listing = await this.#loadListingForManagement(
      principal,
      listingId,
      PARTNER_CAPABILITIES.MANAGE_AVAILABILITY,
    );
    const changesPrice =
      fields.priceOverrideAmount !== undefined ||
      fields.priceOverrideCurrency !== undefined;
    if (changesPrice) {
      await this.#assertCompanyAccess(
        principal,
        listing.partnerId,
        PARTNER_CAPABILITIES.MANAGE_PRICING,
        MANAGE_PERMISSION,
      );
    }
  }

  /**
   * Phase 17 §14 capability gate, now resolved by the shared company
   * resolver (owner, staff membership or assigned platform Manager); a
   * global-RBAC `adminPermission` (e.g. `inventory.view_all`) is the
   * Admin/Support bypass — never rely on hiding a nav item alone.
   */
  async #assertPartnerCapability(
    principal,
    partnerId,
    capability,
    adminPermission,
  ) {
    await this.#assertCompanyAccess(
      principal,
      partnerId,
      capability,
      adminPermission,
    );
  }

  /** Loads the unit and its listing, and asserts `capability` (Phase 17). */
  async #loadUnitForCapability(principal, unitId, capability, adminPermission) {
    const unit = await this.#bookableUnitService.findById(unitId);
    if (!unit) throw new NotFoundError('Bookable unit not found.');
    const listing = await this.#listingService.getListing(
      principal,
      unit.listingId,
    );
    await this.#assertPartnerCapability(
      principal,
      listing.partnerId,
      capability,
      adminPermission,
    );
    return { unit, listing };
  }

  /** Records one `inventory_ledger` row for a single (unit, date) capacity change. Never throws on its own logging failure path — callers already run inside a transaction that would roll the write back anyway. */
  async #writeLedger(
    {
      bookableUnitId,
      date,
      sourceType,
      sourceId,
      delta,
      quantityBefore,
      quantityAfter,
      actorUserId,
      reason,
    },
    connection,
  ) {
    if (!this.#inventoryLedgerRepository) return;
    await this.#inventoryLedgerRepository.record(
      {
        bookableUnitId,
        date,
        sourceType,
        sourceId,
        delta,
        quantityBefore,
        quantityAfter,
        actorUserId,
        reason,
      },
      connection,
    );
  }

  async #assertListVisibility(principal, { listingId, partnerId }) {
    if (listingId !== undefined) {
      const listing = await this.#listingService.getListing(
        principal,
        listingId,
      );
      await this.#assertCompanyAccess(
        principal,
        listing.partnerId,
        PARTNER_CAPABILITIES.VIEW_AVAILABILITY,
        MANAGE_PERMISSION,
      );
      return;
    }
    if (partnerId !== undefined) {
      await this.#assertCompanyAccess(
        principal,
        partnerId,
        PARTNER_CAPABILITIES.VIEW_AVAILABILITY,
        ADMIN_PERMISSION,
      );
      return;
    }
    if (!principal) throw new AuthenticationError();
    const isAdmin = await this.#permissionResolver.hasPermission(
      principal.roles,
      ADMIN_PERMISSION,
    );
    if (!isAdmin) throw new AuthorizationError();
  }

  // --- bookable_units (inventory-agnostic capability: Availability owns the
  // table, but never decides on its own that a unit should exist — it is
  // only ever created in response to an explicit call, made today by the
  // host through this API, and in the future by a per-type inventory
  // module such as Hotels/Tours calling the exact same capability) ---

  async registerUnit(principal, input) {
    if (!principal) throw new AuthenticationError();
    const listing = await this.#loadListingForContentEdit(
      principal,
      input.listingId,
    );

    // Step L6.2B — the listing type decides the one unit type a Partner
    // may register (`listingTypeBookableUnitTypes.js`); the backend, not
    // the UI, is the authority. Validated before any write.
    if (
      !isBookableUnitTypeAllowed(
        listing.listingTypeCode,
        input.bookableUnitType,
      )
    ) {
      throw new ValidationError(
        'This kind of unit is not available for this listing type.',
        [{ field: 'bookableUnitType', issue: 'UNIT_TYPE_NOT_ALLOWED' }],
      );
    }
    assertUnitFieldsApplicable(input.bookableUnitType, input);
    // Step L6.3B: an hourly-enabled room must be fully configured.
    assertHourlyConfigValid(mergeHourlyConfig(null, input));

    const basePriceCurrencyId = await this.#resolveCurrencyId(
      input.basePriceCurrency,
    );
    const hourlyPriceCurrencyId = await this.#resolveCurrencyId(
      input.hourlyPriceCurrency,
      'hourlyPriceCurrency',
    );
    const unit = await withTransaction(async (connection) => {
      // A Car Rental listing is one vehicle model: its single VEHICLE unit
      // is that model's fleet (capacity), so a second unit is rejected.
      // Step L6.2C: the check and the insert run under the listing row's
      // lock, so concurrent registrations for the same listing serialize
      // and the later one sees the earlier one's committed unit. An
      // identical re-registration still resolves to the existing unit via
      // `BookableUnitService#registerUnit`'s idempotent find-or-create.
      // Retired (soft-deleted) units aren't active, so a replacement is
      // allowed once the previous vehicle is retired.
      if (isSingleUnitListingType(listing.listingTypeCode)) {
        await this.#listingService.lockListingRow(listing.id, connection);
        const existingUnits =
          await this.#bookableUnitService.listUnitsForListing(
            listing.id,
            connection,
          );
        const isSameUnit = (existing) =>
          existing.bookableUnitTypeCode === input.bookableUnitType &&
          (existing.unitLabel ?? null) === (input.unitLabel ?? null);
        if (existingUnits.some((existing) => !isSameUnit(existing))) {
          throw new ValidationError(
            'This listing already has its vehicle — edit it instead.',
            [{ field: 'bookableUnitType', issue: 'ONE_VEHICLE_PER_LISTING' }],
          );
        }
      }

      return this.#bookableUnitService.registerUnit(
        {
          listingId: listing.id,
          bookableUnitTypeCode: input.bookableUnitType,
          capacity: input.capacity,
          timeSlotStart: input.timeSlotStart,
          timeSlotEnd: input.timeSlotEnd,
          unitLabel: input.unitLabel,
          maxGuests: input.maxGuests,
          bedConfiguration: input.bedConfiguration,
          basePriceAmount: input.basePriceAmount,
          basePriceCurrencyId,
          roomSizeSqm: input.roomSizeSqm,
          bathroomType: input.bathroomType,
          viewType: input.viewType,
          smokingPolicy: input.smokingPolicy,
          mealPlan: input.mealPlan,
          ...toHourlyWriteFields(input, hourlyPriceCurrencyId),
          createdBy: principal.userId,
        },
        connection,
      );
    });
    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'bookable_unit.registered',
      targetType: 'bookable_unit',
      targetId: unit.id,
      afterSnapshot: { listingId: listing.id, capacity: input.capacity },
    });
    return this.#enrichUnit(unit);
  }

  /**
   * P2.2A: partner-facing edit of an already-registered unit's label,
   * capacity, occupancy/bed structure, or base price — the same
   * owner-or-permission authorization `retireUnit` already uses (never
   * this Service inventing a second ownership check).
   */
  async updateUnit(principal, id, fields) {
    if (!principal) throw new AuthenticationError();
    const unit = await this.#bookableUnitService.findById(id);
    if (!unit) throw new NotFoundError('Bookable unit not found.');
    await this.#loadListingForContentEdit(principal, unit.listingId);
    // Step L6.2B — judged by the unit's own (immutable) stored type, so a
    // legacy unit stays editable for every field its type uses.
    assertUnitFieldsApplicable(unit.bookableUnitTypeCode, fields);
    // Step L6.3B: judged on the EFFECTIVE configuration — stored values
    // merged with this update. Disabling keeps the stored settings (so the
    // Partner can switch hourly sales back on); existing hourly holds and
    // bookings are never touched by a configuration change.
    assertHourlyConfigValid(mergeHourlyConfig(unit, fields));

    const basePriceCurrencyId = await this.#resolveCurrencyId(
      fields.basePriceCurrency,
    );
    const hourlyPriceCurrencyId = await this.#resolveCurrencyId(
      fields.hourlyPriceCurrency,
      'hourlyPriceCurrency',
    );

    const updated = await this.#bookableUnitService.updateUnit(id, {
      unitLabel: fields.unitLabel,
      capacity: fields.capacity,
      maxGuests: fields.maxGuests,
      bedConfiguration: fields.bedConfiguration,
      basePriceAmount: fields.basePriceAmount,
      basePriceCurrencyId,
      roomSizeSqm: fields.roomSizeSqm,
      bathroomType: fields.bathroomType,
      viewType: fields.viewType,
      smokingPolicy: fields.smokingPolicy,
      mealPlan: fields.mealPlan,
      ...toHourlyWriteFields(fields, hourlyPriceCurrencyId),
      updatedBy: principal.userId,
    });
    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'bookable_unit.updated',
      targetType: 'bookable_unit',
      targetId: id,
      afterSnapshot: fields,
    });
    return this.#enrichUnit(updated);
  }

  async retireUnit(principal, id) {
    if (!principal) throw new AuthenticationError();
    const unit = await this.#bookableUnitService.findById(id);
    if (!unit) throw new NotFoundError('Bookable unit not found.');
    await this.#loadListingForContentEdit(principal, unit.listingId);
    await this.#bookableUnitService.retireUnit(id, principal.userId);
    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'bookable_unit.retired',
      targetType: 'bookable_unit',
      targetId: id,
    });
  }

  /**
   * Internal, unauthorized read of a unit's own attributes (listingId,
   * bookableUnitTypeCode, capacity) — Sprint 10's `BookingService` uses
   * this to resolve which listing/partner/unit-type a hold's unit belongs
   * to, then performs its own ownership/visibility checks via
   * `ListingService`. Not exposed as an HTTP route; a cross-module Service
   * call only, same as `BookableUnitService` itself has no ownership
   * check (its caller is responsible for authorizing first).
   */
  async getUnitById(id) {
    const unit = await this.#bookableUnitService.findById(id);
    if (!unit) throw new NotFoundError('Bookable unit not found.');
    return unit;
  }

  async listUnits(principal, listingId) {
    await this.#loadListingForManagement(
      principal,
      listingId,
      PARTNER_CAPABILITIES.VIEW_AVAILABILITY,
    );
    const units =
      await this.#bookableUnitService.listUnitsForListing(listingId);
    return Promise.all(units.map((unit) => this.#enrichUnit(unit)));
  }

  /**
   * Sprint C-1: attaches the three new owner-facing room sub-resources
   * (multi-locale description, selected amenity ids, photo gallery) onto
   * an already-resolved unit — a small N extra reads (N = one hotel's
   * room-type count, never large) rather than a join fan-out, matching
   * this file's existing "compose smaller reads" style over `#writeLedger`
   * and the Phase 17 breakdown methods below.
   */
  async #enrichUnit(unit) {
    const [translations, amenityIds, media] = await Promise.all([
      this.#bookableUnitService.listTranslations(unit.id),
      this.#bookableUnitService.listAmenityIds(unit.id),
      this.#bookableUnitService.listMedia(unit.id),
    ]);
    return { ...unit, translations, amenityIds, media };
  }

  /**
   * Internal, unauthorized read — same precedent as `getUnitById` above.
   * `ListingService`'s publication-readiness evaluator calls this (via a
   * late-bound reader set in `routes/v1.js`, never a direct import:
   * `AvailabilityService` already depends on `ListingService`, and
   * BACKEND_ARCHITECTURE.md §4 forbids the reverse import) for the unit
   * rule (>=1 active unit) and, Phase A1, the standing-price rule. Only the
   * fields those rules read are returned.
   */
  async listUnitsForReadiness(listingId, connection = undefined) {
    const units = await this.#bookableUnitService.listUnitsForListing(
      listingId,
      connection,
    );
    return units.map((unit) => ({
      id: unit.id,
      unitLabel: unit.unitLabel ?? null,
      bookableUnitTypeCode: unit.bookableUnitTypeCode,
      basePriceAmount: unit.basePriceAmount ?? null,
      basePriceCurrencyCode: unit.basePriceCurrencyCode ?? null,
    }));
  }

  // --- Sprint C-1: room description, amenities, media — same
  // owner-or-`listing.update` ownership check every other unit mutation
  // above already uses, resolved via the unit's own listing. ---

  async setUnitDescription(principal, id, { languageCode, description }) {
    if (!principal) throw new AuthenticationError();
    const unit = await this.#bookableUnitService.findById(id);
    if (!unit) throw new NotFoundError('Bookable unit not found.');
    await this.#loadListingForContentEdit(principal, unit.listingId);
    // Clearing a description stays possible for any unit (legacy cleanup).
    if (description?.trim()) assertRoomDetailsSupported(unit);

    const { localeId } = await resolveLocaleIds(languageCode);
    const translations = await this.#bookableUnitService.setDescription(
      id,
      localeId,
      description,
    );
    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'bookable_unit.description_updated',
      targetType: 'bookable_unit',
      targetId: id,
    });
    return this.#enrichUnit({ ...unit, translations });
  }

  async replaceUnitAmenities(principal, id, amenityIds) {
    if (!principal) throw new AuthenticationError();
    const unit = await this.#bookableUnitService.findById(id);
    if (!unit) throw new NotFoundError('Bookable unit not found.');
    const listing = await this.#loadListingForContentEdit(
      principal,
      unit.listingId,
    );
    // Step L6.2B: clearing every amenity stays possible for any unit
    // (legacy cleanup); setting any is room-only.
    if (amenityIds.length > 0) assertRoomDetailsSupported(unit);
    // Step L6.1: a room may only gain amenities its parent listing's
    // category offers (the set `RoomAmenitiesEditor` lists); the room's
    // already-stored amenities are the legacy baseline that may
    // round-trip unchanged.
    const storedAmenityIds = await this.#bookableUnitService.listAmenityIds(id);
    await this.#listingService.assertUnitAmenityWrite(
      listing,
      amenityIds,
      storedAmenityIds,
    );

    const resolvedAmenityIds = await this.#bookableUnitService.replaceAmenities(
      id,
      amenityIds,
    );
    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'bookable_unit.amenities_replaced',
      targetType: 'bookable_unit',
      targetId: id,
      afterSnapshot: { amenityIds: resolvedAmenityIds },
    });
    return this.#enrichUnit({ ...unit, amenityIds: resolvedAmenityIds });
  }

  async listUnitMedia(principal, id) {
    if (!principal) throw new AuthenticationError();
    const unit = await this.#bookableUnitService.findById(id);
    if (!unit) throw new NotFoundError('Bookable unit not found.');
    await this.#loadListingForManagement(
      principal,
      unit.listingId,
      PARTNER_CAPABILITIES.VIEW_AVAILABILITY,
    );
    return this.#bookableUnitService.listMedia(id);
  }

  /**
   * Room photo upload — mirrors `ListingService.attachMedia` exactly
   * (same MIME/size validation, same real-content validation via
   * `validateAndProcessImage`, same StorageProvider abstraction, same
   * "first photo becomes the cover" rule, same UUID storage key, same
   * transactional row-locked position/cover computation, same
   * storage-cleanup-on-DB-failure), scoped to
   * `mediable_type = 'bookable_unit'` instead of `'listing'`. Never trusts
   * a client-supplied unit id without resolving its listing and checking
   * ownership first — the same rule every other unit mutation here
   * already follows, load-bearing here specifically because a media
   * attach/remove is exactly the "attach to a resource I don't own" attack
   * this sprint's own security requirement calls out.
   *
   * Step L3.1: this used to diverge from `ListingService.attachMedia` in
   * exactly the ways L3 hardened there — a `Date.now()` key, a racy
   * `existingMedia.length` position/cover read, no real content
   * validation, and a 20 MiB pre-check body buffer against the same
   * 10 MiB real image limit. All four are closed here by reusing the
   * same L3 primitives rather than a second parallel implementation.
   */
  async attachUnitMedia(principal, id, buffer, mimeType) {
    if (!principal) throw new AuthenticationError();
    const unit = await this.#bookableUnitService.findById(id);
    if (!unit) throw new NotFoundError('Bookable unit not found.');
    await this.#loadListingForContentEdit(principal, unit.listingId);
    // Step L6.2B: room photos are room-only; removal stays open for any
    // unit (`removeUnitMedia`) so legacy photos can always be cleaned up.
    assertRoomDetailsSupported(unit);

    if (!isAllowedMimeType(mimeType)) {
      throw new ValidationError('Unsupported media type.');
    }
    if (!isWithinSizeLimit(mimeType, buffer.length)) {
      throw new ValidationError('Media file exceeds the maximum allowed size.');
    }

    const category = classifyMimeType(mimeType);
    const storedBuffer =
      category === 'image'
        ? (await validateAndProcessImage(buffer, mimeType)).buffer
        : buffer;

    const extension = mimeType.split('/')[1];
    const key = `bookable-units/${id}/${randomUUID()}.${extension}`;
    const { url } = await this.#storageProvider.put(key, storedBuffer, {
      contentType: mimeType,
    });

    let media;
    try {
      media = await withTransaction(async (connection) => {
        const locked = await this.#bookableUnitService.lockById(id, connection);
        if (!locked) throw new NotFoundError('Bookable unit not found.');
        return this.#bookableUnitService.attachMedia(
          {
            bookableUnitId: id,
            mediaTypeCode: category.toUpperCase(),
            url,
            mimeType,
            fileSizeBytes: storedBuffer.length,
            ownerUserId: principal.userId,
          },
          connection,
        );
      });
    } catch (err) {
      await this.#storageProvider.delete(key).catch(() => {});
      throw err;
    }

    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'bookable_unit.media_attached',
      targetType: 'bookable_unit',
      targetId: id,
      afterSnapshot: { mediaId: media.id },
    });
    return media;
  }

  async removeUnitMedia(principal, id, mediaId) {
    if (!principal) throw new AuthenticationError();
    const unit = await this.#bookableUnitService.findById(id);
    if (!unit) throw new NotFoundError('Bookable unit not found.');
    await this.#loadListingForContentEdit(principal, unit.listingId);

    const media = await this.#bookableUnitService.findMediaById(mediaId);
    if (!media || media.mediableId !== id) {
      // Generic across every bookable-unit type (hotel rooms, restaurant
      // tables, tour departures, rental vehicles, etc.) — "room" was
      // hotel-specific terminology leaking into a shared code path.
      throw new NotFoundError('Media not found for this bookable unit.');
    }

    await this.#bookableUnitService.removeMedia(mediaId, principal.userId);

    // Step L3.1 (brief §10) — the DB row is already soft-deleted (and so
    // excluded from every `scopeActive` read) before this runs, so a
    // storage-delete failure here can only ever leave an orphaned
    // object, never a live/public DB record pointing at a file that's
    // already gone. Best-effort: `StorageProvider.delete` already logs
    // its own failure (S3) or is a safe no-op on a missing file (local).
    const key = this.#storageProvider.getKeyFromUrl(media.url);
    if (key) {
      await this.#storageProvider.delete(key).catch(() => {});
    }

    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'bookable_unit.media_removed',
      targetType: 'bookable_unit',
      targetId: id,
      afterSnapshot: { mediaId },
    });
  }

  // --- availability_calendar (the primary engine) ---

  /**
   * Consumes an existing `unitId` — it never creates one. If the unit
   * doesn't exist (or was never explicitly registered via `registerUnit`),
   * this fails plainly rather than provisioning one to make the request
   * succeed, keeping Availability inventory-agnostic.
   */
  async setAvailability(principal, input) {
    if (!principal) throw new AuthenticationError();
    const {
      unitId,
      dateFrom,
      dateTo,
      status,
      quantityAvailable,
      priceOverrideAmount,
      priceOverrideCurrency,
    } = input;
    if (status !== undefined) assertWritableStatus(status);

    const unit = await this.#bookableUnitService.findById(unitId);
    if (!unit) throw new NotFoundError('Bookable unit not found.');
    await this.#assertCalendarWrite(principal, unit.listingId, input);

    // Step L6.2H4: a write changes only the fields it carries. An omitted
    // status, quantity or price keeps the date's current value (a new date
    // starts AVAILABLE at full capacity with no override); a price is
    // removed only by an explicit `null` pair. A status-only save can never
    // silently wipe a date's price, nor a price-only save its status.
    const statusId =
      status === undefined
        ? undefined
        : await this.#availabilityCalendarRepository.findStatusIdByCode(status);
    const dates = enumerateDates(dateFrom, dateTo);
    const priceOverrideCurrencyId = await this.#resolveCurrencyId(
      priceOverrideCurrency,
    );

    // Sprint D-1 (P0-1): each date goes through the same locked,
    // ledger-aware path as every other capacity consumer — see
    // `#writeCalendarRow` — instead of the old single bulk `upsertRange`
    // INSERT, which blindly overwrote `quantity_available` (to `null`,
    // i.e. full capacity) for every date whenever the caller omitted it,
    // silently erasing real consumption from holds/bookings/blocks/
    // external reservations on a routine price/status-only edit.
    const result = await withTransaction(async (connection) => {
      const rows = [];
      for (const date of dates) {
        // eslint-disable-next-line no-await-in-loop -- sequential lock+write per date, within one transaction (mirrors #consumeCapacityForRange).
        const row = await this.#writeCalendarRow(
          {
            unit,
            date,
            statusId,
            quantityAvailable,
            priceOverrideAmount,
            priceOverrideCurrencyId,
            actorUserId: principal.userId,
          },
          connection,
        );
        rows.push(row);
      }
      return rows;
    });
    // Targets the unit, not any single calendar row — this write spans a
    // whole date range, so there is no one row id to attribute it to.
    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'availability_calendar.set',
      targetType: 'bookable_unit',
      targetId: unit.id,
      afterSnapshot: {
        dateFrom,
        dateTo,
        status,
        quantityAvailable,
        priceOverrideAmount,
        priceOverrideCurrency,
      },
    });
    return result;
  }

  /**
   * Resolves a client-supplied currency code to its id — `undefined` when
   * none was supplied (keep the current value), `null` for an explicit
   * clear.
   */
  async #resolveCurrencyId(currencyCode, field = 'priceOverrideCurrency') {
    if (currencyCode === undefined || currencyCode === null) {
      return currencyCode;
    }
    const currency = await findCurrencyByCode(currencyCode);
    if (!currency) {
      throw new ValidationError('Unknown currency code.', [
        { field, issue: 'UNKNOWN_CURRENCY' },
      ]);
    }
    return currency.id;
  }

  /**
   * Sprint D-1 (P0-1): the one locked, ledger-aware path `setAvailability`/
   * `updateCalendarEntry` use to touch a single unit/date calendar row.
   * Locks the row first (materializing it if it doesn't exist yet, exactly
   * like every other capacity consumer). When `quantityAvailable` is
   * explicitly supplied, it is reinterpreted as the desired TOTAL capacity
   * for that date — mirroring `unit.capacity`'s own meaning — and the safe
   * remaining count is computed under the lock as
   * `quantityAvailable - alreadyConsumed`, rejecting the write if that
   * would go negative (i.e. below what a hold/booking/manual block/
   * external reservation has already consumed). When `quantityAvailable`
   * is left `undefined`, the column is never touched at all. Must run
   * inside the caller's transaction.
   */
  async #writeCalendarRow(
    {
      unit,
      date,
      statusId,
      quantityAvailable,
      priceOverrideAmount,
      priceOverrideCurrencyId,
      actorUserId,
    },
    connection,
  ) {
    const availableStatusId =
      await this.#availabilityCalendarRepository.findStatusIdByCode(
        'AVAILABLE',
        connection,
      );
    const row = await this.#availabilityCalendarRepository.lockForCapacity(
      {
        bookableUnitId: unit.id,
        date,
        availableStatusId,
        defaultCapacity: unit.capacity,
      },
      connection,
    );

    let quantityToWrite;
    if (quantityAvailable !== undefined) {
      const consumedSoFar = unit.capacity - row.quantityAvailable;
      const newRemaining = quantityAvailable - consumedSoFar;
      // Step L6.3B: rooms committed to hourly stays that day are consumed too.
      const hourlyPeak = await this.#lockHourlyPeakForDate(
        unit,
        date,
        connection,
      );
      if (newRemaining - hourlyPeak < 0) {
        throw new ConflictError(
          'The requested capacity is below the amount already consumed for one or more requested dates.',
          'CAPACITY_BELOW_CONSUMED',
        );
      }
      quantityToWrite = newRemaining;
    }

    const updated = await this.#availabilityCalendarRepository.update(
      row.id,
      {
        statusId,
        quantityAvailable: quantityToWrite,
        priceOverrideAmount,
        priceOverrideCurrencyId,
      },
      connection,
    );

    if (
      quantityToWrite !== undefined &&
      quantityToWrite !== row.quantityAvailable
    ) {
      await this.#writeLedger(
        {
          bookableUnitId: unit.id,
          date,
          sourceType: LEDGER_SOURCE_TYPES.ADJUSTMENT,
          sourceId: null,
          delta: quantityToWrite - row.quantityAvailable,
          quantityBefore: row.quantityAvailable,
          quantityAfter: quantityToWrite,
          actorUserId,
          reason: null,
        },
        connection,
      );
    }

    return updated;
  }

  async updateCalendarEntry(principal, id, fields) {
    if (!principal) throw new AuthenticationError();
    const existing = await this.#availabilityCalendarRepository.findById(id);
    if (!existing) throw new NotFoundError('Calendar entry not found.');
    const unit = await this.#bookableUnitService.findById(
      existing.bookableUnitId,
    );
    if (!unit) throw new NotFoundError('Calendar entry not found.');
    await this.#assertCalendarWrite(principal, unit.listingId, fields);

    let statusId;
    if (fields.status !== undefined) {
      assertWritableStatus(fields.status);
      statusId = await this.#availabilityCalendarRepository.findStatusIdByCode(
        fields.status,
      );
    }
    const priceOverrideCurrencyId = await this.#resolveCurrencyId(
      fields.priceOverrideCurrency,
    );

    // Sprint D-1 (P0-1): routed through the same locked path as
    // `setAvailability` — see `#writeCalendarRow` — so an explicit
    // `quantityAvailable` can no longer be written raw, unlocked, and
    // unvalidated against already-consumed capacity.
    const result = await withTransaction((connection) =>
      this.#writeCalendarRow(
        {
          unit,
          date: existing.date,
          statusId,
          quantityAvailable: fields.quantityAvailable,
          priceOverrideAmount: fields.priceOverrideAmount,
          priceOverrideCurrencyId,
          actorUserId: principal.userId,
        },
        connection,
      ),
    );
    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'availability_calendar.updated',
      targetType: 'availability_calendar',
      targetId: id,
    });
    return result;
  }

  async removeCalendarEntry(principal, id) {
    if (!principal) throw new AuthenticationError();
    const existing = await this.#availabilityCalendarRepository.findById(id);
    if (!existing) throw new NotFoundError('Calendar entry not found.');
    const unit = await this.#bookableUnitService.findById(
      existing.bookableUnitId,
    );
    if (!unit) throw new NotFoundError('Calendar entry not found.');
    await this.#loadListingForManagement(
      principal,
      unit.listingId,
      PARTNER_CAPABILITIES.MANAGE_AVAILABILITY,
    );

    // Step L6.2H4: removing a date's row resets it to the unit's default
    // capacity — safe only while nothing consumes that date. Decided under
    // the same row lock every hold/booking/block/reservation takes, from the
    // inventory ledger (not the raw remaining count, which a Partner
    // capacity override also lowers).
    await withTransaction(async (connection) => {
      const locked = await this.#availabilityCalendarRepository.lockByUnitDate(
        existing.bookableUnitId,
        existing.date,
        connection,
      );
      if (locked?.id !== id) {
        throw new NotFoundError('Calendar entry not found.');
      }
      const consumed = await this.#inventoryLedgerRepository.sumConsumedForDate(
        existing.bookableUnitId,
        existing.date,
        LEDGER_SOURCE_TYPES.ADJUSTMENT,
        connection,
      );
      if (consumed > 0) {
        throw new ConflictError(
          'This date has active holds, bookings, blocks or reservations, so its capacity cannot be reset. Change its status or price instead.',
          'CALENDAR_ENTRY_IN_USE',
        );
      }
      await this.#availabilityCalendarRepository.remove(id, connection);
    });
    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'availability_calendar.removed',
      targetType: 'availability_calendar',
      targetId: id,
    });
  }

  async listCalendarEntries(principal, filters = {}, paginationOpts = {}) {
    await this.#assertListVisibility(principal, filters);
    return this.#availabilityCalendarRepository.list(filters, paginationOpts);
  }

  // --- blackout_dates (the complementary veto layer) ---

  async createBlackout(principal, input) {
    if (!principal) throw new AuthenticationError();
    const listing = await this.#loadListingForManagement(
      principal,
      input.listingId,
      PARTNER_CAPABILITIES.MANAGE_AVAILABILITY,
    );
    const blackout = await this.#blackoutService.createRange({
      listingId: listing.id,
      dateFrom: input.dateFrom,
      dateTo: input.dateTo,
      reason: input.reason,
      createdBy: principal.userId,
    });
    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'blackout.created',
      targetType: 'blackout_date',
      targetId: blackout.id,
      afterSnapshot: { dateFrom: input.dateFrom, dateTo: input.dateTo },
    });
    return blackout;
  }

  async updateBlackout(principal, id, fields) {
    if (!principal) throw new AuthenticationError();
    const existing = await this.#blackoutService.findById(id);
    if (!existing) throw new NotFoundError('Blocked date range not found.');
    await this.#loadListingForManagement(
      principal,
      existing.listingId,
      PARTNER_CAPABILITIES.MANAGE_AVAILABILITY,
    );
    const result = await this.#blackoutService.updateRange(
      id,
      fields,
      principal.userId,
    );
    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'blackout.updated',
      targetType: 'blackout_date',
      targetId: id,
    });
    return result;
  }

  async deleteBlackout(principal, id) {
    if (!principal) throw new AuthenticationError();
    const existing = await this.#blackoutService.findById(id);
    if (!existing) throw new NotFoundError('Blocked date range not found.');
    await this.#loadListingForManagement(
      principal,
      existing.listingId,
      PARTNER_CAPABILITIES.MANAGE_AVAILABILITY,
    );
    await this.#blackoutService.deleteRange(id);
    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'blackout.deleted',
      targetType: 'blackout_date',
      targetId: id,
    });
  }

  async listBlackouts(principal, filters = {}, paginationOpts = {}) {
    await this.#assertListVisibility(principal, filters);
    return this.#blackoutService.listRanges(filters, paginationOpts);
  }

  // --- public views ---

  /** Public: a listing's blocked ranges, no `reason`/`id` (DTO strips them). */
  async getPublicRanges(principal, listingId) {
    await this.#listingService.getListing(principal, listingId);
    return this.#blackoutService.getRangesForListing(
      listingId,
      PUBLIC_RANGES_LIMIT,
    );
  }

  /**
   * Public: a listing's bookable units (id/type/capacity only — no
   * ownership check, same precedent as `getPublicRanges` above). Phase 7's
   * Booking Flow uses this to resolve which unit(s) a customer can select
   * before requesting a hold; `toPublicBookableUnitResponse` (the DTO,
   * not this method) is what strips owner-facing fields.
   *
   * Sprint A (Time-Aware Booking Foundation) addition: an optional `date`
   * augments each unit with a per-date availability/price snapshot —
   * exactly what the customer-facing time-slot picker needs to know which
   * of a listing's several `TOUR_DEPARTURE`-style units (each one real
   * departure/session, see `accommodationDateSemantics.js`) actually has
   * capacity on the one date the customer already picked, before they
   * commit to a specific time. Deliberately reuses
   * `getPublicDailyAvailabilityStatus`'s own remaining-quantity/blackout
   * logic (one call per unit — the same small-N reuse this file's other
   * per-unit fan-outs already use, e.g. `getPublicAvailabilitySummary`)
   * and `resolvePriceForDate`'s own date-override -> unit-base ->
   * listing-fallback precedence (the exact same one `getCalendar`/
   * `bookingService.js#resolveItem` use) rather than duplicating either
   * calculation. Omitting `date` returns the exact same shape this method
   * always has — fully backward compatible with every existing caller
   * (Admin Inventory, the Partner listing-detail Bookable Units panel,
   * and this widget's own initial, date-less unit list).
   *
   * Sprint C-2 (Public Rooms / Choose Your Room): every unit is now run
   * through the same `#enrichUnit` every owner-facing path already uses,
   * attaching a HOTEL_ROOM's translations/amenityIds/media — small-N
   * reads (a hotel's own room-type count), same precedent as `listUnits`
   * above. `toPublicBookableUnitResponse` is still what decides which of
   * these fields actually leave the server.
   *
   * Sprint C-3 (Date-Range Room Availability + Stay Pricing) addition: an
   * optional `checkIn`/`checkOut` pair (mutually exclusive with `date` at
   * the validator layer) augments each unit with real, stay-spanning
   * availability + server-authoritative pricing — the single-date `date`
   * pathway above exists for a TOUR_DEPARTURE-style session and is
   * unaffected; this is the accommodation equivalent for a HOTEL_ROOM/
   * PROPERTY_UNIT multi-night stay. Never a second availability engine:
   * `#getStayAvailabilityForUnit` reuses exactly the same ingredients
   * `getPublicDailyAvailabilityStatus` (per-day remaining) and
   * `bookingService.js#resolveItem` (per-day price resolution, summed)
   * already establish — `resolveConsumedRange` for the checkout-exclusive
   * night span, `resolvePriceForDate`'s 3-rung precedence, and the same
   * `availability_calendar`/blackout reads. `reserveCapacity`'s own
   * row-locked, transactional revalidation at actual hold-creation time
   * is untouched and remains the sole source of truth for whether a hold
   * actually succeeds — this is a read-only preview.
   */
  async getPublicUnits(principal, listingId, { date, checkIn, checkOut } = {}) {
    const listing = await this.#listingService.getListingForContentRead(
      principal,
      listingId,
    );
    const rawUnits =
      await this.#bookableUnitService.listUnitsForListing(listingId);
    const units = await Promise.all(
      rawUnits.map((unit) => this.#enrichUnit(unit)),
    );

    if (checkIn !== undefined && checkOut !== undefined) {
      const stayInfoByUnit = await Promise.all(
        units.map((unit) =>
          this.#getStayAvailabilityForUnit(unit, listing, checkIn, checkOut),
        ),
      );
      return units.map((unit, index) => ({
        ...unit,
        ...stayInfoByUnit[index],
      }));
    }

    if (date === undefined) return units;

    const [dayStatusesByUnit, priceRowsByUnit] = await Promise.all([
      Promise.all(
        units.map((unit) =>
          this.getPublicDailyAvailabilityStatus(principal, listingId, {
            from: date,
            to: date,
            unitId: unit.id,
          }),
        ),
      ),
      Promise.all(
        units.map((unit) =>
          this.#availabilityCalendarRepository.listPricesForUnit(unit.id, {
            from: date,
            to: date,
          }),
        ),
      ),
    ]);

    return units.map((unit, index) => {
      const [dayStatus] = dayStatusesByUnit[index];
      const [override] = priceRowsByUnit[index];
      const resolvedPrice = resolvePriceForDate({
        overrideAmount: override?.amount,
        overrideCurrencyCode: override?.currencyCode,
        unitBaseAmount: unit.basePriceAmount,
        unitBaseCurrencyCode: unit.basePriceCurrencyCode,
        listingBaseAmount: listing.pricing?.amount,
        listingBaseCurrencyCode: listing.pricing?.currencyCode,
      });
      return {
        ...unit,
        remainingForDate: dayStatus?.remaining ?? 0,
        priceForDateAmount: resolvedPrice?.amount ?? null,
        priceForDateCurrencyCode: resolvedPrice?.currencyCode ?? null,
      };
    });
  }

  /**
   * Sprint C-3 — one unit's real availability + price for an entire
   * `[checkIn, checkOut)` stay (checkout-exclusive for HOTEL_ROOM/
   * PROPERTY_UNIT, see `resolveConsumedRange`). Returns RAW numbers only
   * (`remainingForStay`, `nightCountForStay`, `stayTotalAmount`/
   * `stayTotalCurrency`) — `toPublicBookableUnitResponse` is what buckets
   * `remainingForStay` into the same customer-safe AVAILABLE/LOW/SOLD_OUT
   * status (and above-threshold count suppression) every other public
   * availability field already uses, matching `remainingForDate`'s own
   * split between this Service (raw number) and the DTO (bucketing).
   *
   * Availability: the TRUE minimum remaining across every occupied night
   * — never the min of only the non-zero nights (that would hide a
   * genuinely sold-out night inside an otherwise-open stay). A room
   * available 5/5/0/5 across 4 nights is unavailable for that stay,
   * full stop.
   *
   * Pricing: Step L6.2H4 — the one per-range price (`priceUnitRange`)
   * booking conversion charges and a hold quotes, for ONE room. An
   * incomplete/mismatched-currency price returns a null stay total rather
   * than failing every OTHER room type's availability in the same
   * listing-wide query.
   */
  async #getStayAvailabilityForUnit(unit, listing, checkIn, checkOut) {
    const consumedRange = resolveConsumedRange(
      unit.bookableUnitTypeCode,
      checkIn,
      checkOut,
    );
    const dates = enumerateDates(consumedRange.dateFrom, consumedRange.dateTo);
    const nightCountForStay = dates.length;

    const [calendarRows, blockedRanges, stayPrice, hourlyPeaks] =
      await Promise.all([
        this.#availabilityCalendarRepository.listForUnit(unit.id, {
          from: consumedRange.dateFrom,
          to: consumedRange.dateTo,
        }),
        this.#blackoutService.getActiveRangesForListing(unit.listingId, {
          from: consumedRange.dateFrom,
          to: consumedRange.dateTo,
        }),
        this.priceUnitRange({
          unit,
          listingPricing: listing.pricing,
          dateFrom: checkIn,
          dateTo: checkOut,
        }),
        this.#hourlyPeaksForRange(unit, {
          from: consumedRange.dateFrom,
          to: consumedRange.dateTo,
        }),
      ]);

    const availableByDate = Object.fromEntries(
      calendarRows.map((row) => [row.date, row.quantityAvailable]),
    );
    // Step L6.3B: rooms committed to hourly stays that night are not free.
    const perNightRemaining = dates.map((date) =>
      isVetoedByBlackout(date, blockedRanges)
        ? 0
        : Math.max(
            0,
            (availableByDate[date] ?? unit.capacity) -
              (hourlyPeaks.get(date) ?? 0),
          ),
    );
    const remainingForStay =
      perNightRemaining.length === 0 ? 0 : Math.min(...perNightRemaining);

    return {
      remainingForStay,
      nightCountForStay,
      stayTotalAmount: stayPrice.unitPrice?.toDecimalString() ?? null,
      stayTotalCurrency: stayPrice.unitPrice?.currency ?? null,
    };
  }

  /**
   * Public day-by-day calendar merging `availability_calendar` (default
   * `AVAILABLE` where no row exists) with the `blackout_dates` veto.
   *
   * Unit resolution never guesses: zero units registered -> the whole
   * span is blackout-only (every day defaults to `AVAILABLE` unless
   * vetoed); exactly one unit -> used unambiguously; more than one ->
   * the caller must pass `unitId` explicitly, since "which calendar do
   * you mean" is a real question once multiple units exist and
   * Availability has no inventory-type knowledge to answer it on its own.
   *
   * P2.2B fix: every day's price now resolves through the same
   * `resolvePriceForDate` precedence `bookingService.js#resolveItem` uses
   * to charge a booking (date override -> unit base price -> listing
   * fallback) — previously this only ever returned an explicit calendar
   * override, so a day resolvable purely via a unit's own base price or
   * the listing's fallback (i.e. any day without its own override, which
   * is the common case) silently came back with `price_amount: null`,
   * making `ListingReservationWidget`'s customer-facing estimate go blank
   * rather than merely differ from what booking creation would actually
   * charge. Reuses the listing object this method already fetches above
   * (previously discarded) and the unit object already resolved below
   * (previously narrowed to just its id) — no new query added.
   */
  async getCalendar(principal, listingId, from, to, unitId) {
    const listing = await this.#listingService.getListing(principal, listingId);

    let resolvedUnit;
    if (unitId === undefined) {
      const units =
        await this.#bookableUnitService.listUnitsForListing(listingId);
      if (units.length > 1) {
        throw new ValidationError(
          'This listing has more than one bookable unit; specify unitId.',
          [{ field: 'unitId', issue: 'AMBIGUOUS_UNIT' }],
        );
      }
      [resolvedUnit] = units;
    } else {
      resolvedUnit = await this.#bookableUnitService.findById(unitId);
      if (!resolvedUnit || resolvedUnit.listingId !== listingId) {
        throw new NotFoundError('Bookable unit not found for this listing.');
      }
    }
    const resolvedUnitId = resolvedUnit?.id;

    let calendarByDate = {};
    let overrideByDate = {};
    if (resolvedUnitId !== undefined) {
      const [rows, priceRows] = await Promise.all([
        this.#availabilityCalendarRepository.listForUnit(resolvedUnitId, {
          from,
          to,
        }),
        this.#availabilityCalendarRepository.listPricesForUnit(resolvedUnitId, {
          from,
          to,
        }),
      ]);
      calendarByDate = Object.fromEntries(
        rows.map((row) => [row.date, row.statusCode]),
      );
      overrideByDate = Object.fromEntries(
        priceRows.map((row) => [
          row.date,
          { amount: row.amount, currencyCode: row.currencyCode },
        ]),
      );
    }

    const blockedRanges = await this.#blackoutService.getActiveRangesForListing(
      listingId,
      {
        from,
        to,
      },
    );

    return expandCalendarDays(from, to, { calendarByDate, blockedRanges }).map(
      (day) => {
        const override = overrideByDate[day.date];
        const resolved = resolvedUnit
          ? resolvePriceForDate({
              overrideAmount: override?.amount,
              overrideCurrencyCode: override?.currencyCode,
              unitBaseAmount: resolvedUnit.basePriceAmount,
              unitBaseCurrencyCode: resolvedUnit.basePriceCurrencyCode,
              listingBaseAmount: listing.pricing?.amount,
              listingBaseCurrencyCode: listing.pricing?.currencyCode,
            })
          : null;
        return {
          ...day,
          priceAmount: resolved?.amount ?? null,
          priceCurrencyCode: resolved?.currencyCode ?? null,
        };
      },
    );
  }

  /**
   * Phase 17 §Listing Detail — a customer-safe availability summary, one
   * entry per bookable unit (or a single entry when `unitId` narrows to
   * one), never exposing raw internal numbers beyond the bounded
   * `LOW_STOCK_THRESHOLD` (applied downstream by
   * `toPublicAvailabilitySummaryResponse`). Reuses exactly the same
   * `quantity_available` COALESCE convention `getAvailabilityBreakdown`
   * already established (`availableByDate[date] ?? unit.capacity` — a
   * missing row means the unit's full static capacity, per
   * `availability_calendar`'s documented semantics) plus the blackout veto
   * `getCalendar` already applies, so this can never disagree with what
   * the authoritative engine would actually decide at hold-creation time.
   *
   * Phase 18 (availability-state-contradiction fix): `remaining` used to be
   * the MIN across *every* day in the window, including fully sold-out
   * ones — so a unit open for 28 of the next 30 days, with just 2 days
   * completely booked, collapsed to `remaining = 0` and reported itself as
   * flatly SOLD_OUT, directly contradicting the correct, same-pipeline
   * day-status count (`getPublicDailyAvailabilityStatus`) shown right next
   * to it on the page. The fix: `remaining` is now the MIN across only the
   * days that actually have stock (`> 0`); a unit is SOLD_OUT strictly
   * when *no* day in the window has any stock at all, not when merely one
   * does. This still lets a genuinely constrained unit (open every day,
   * but down to a handful of units per day) correctly bucket to LOW via
   * the existing `LOW_STOCK_THRESHOLD` rule — only the "one bad day
   * poisons the whole month" bug is fixed, not the real scarcity signal.
   */
  async getPublicAvailabilitySummary(
    principal,
    listingId,
    { from, to, unitId },
  ) {
    await this.#listingService.getListing(principal, listingId);

    let units;
    if (unitId !== undefined) {
      const unit = await this.#bookableUnitService.findById(unitId);
      if (!unit || unit.listingId !== listingId) {
        throw new NotFoundError('Bookable unit not found for this listing.');
      }
      units = [unit];
    } else {
      units = await this.#bookableUnitService.listUnitsForListing(listingId);
    }

    const blockedRanges = await this.#blackoutService.getActiveRangesForListing(
      listingId,
      { from, to },
    );
    const dates = enumerateDates(from, to);

    const summaries = await Promise.all(
      units.map(async (unit) => {
        const [calendarRows, hourlyPeaks] = await Promise.all([
          this.#availabilityCalendarRepository.listForUnit(unit.id, {
            from,
            to,
          }),
          // Step L6.3B: rooms held by hourly stays that day aren't free.
          this.#hourlyPeaksForRange(unit, { from, to }),
        ]);
        const availableByDate = Object.fromEntries(
          calendarRows.map((row) => [row.date, row.quantityAvailable]),
        );
        const perDayRemaining = dates.map((date) =>
          isVetoedByBlackout(date, blockedRanges)
            ? 0
            : Math.max(
                0,
                (availableByDate[date] ?? unit.capacity) -
                  (hourlyPeaks.get(date) ?? 0),
              ),
        );
        const bookableDays = perDayRemaining.filter(
          (dayRemaining) => dayRemaining > 0,
        );
        const remaining =
          bookableDays.length === 0 ? 0 : Math.min(...bookableDays);

        return {
          unitId: unit.id,
          bookableUnitTypeCode: unit.bookableUnitTypeCode,
          remaining,
        };
      }),
    );

    return summaries;
  }

  /**
   * Phase 18 (Premium Listing Detail — Availability UX fix). Phase 17's
   * `getPublicAvailabilitySummary` above collapses a whole date range to
   * ONE min-based status, which is right for a scarcity badge but wrong
   * for a date picker — the customer-facing `DatePicker` needs to know
   * WHICH individual days are sold out, not just "the worst day in this
   * range is sold out." This closes the exact gap Phase 17 documented:
   * the calendar's `disabledDates` were derived only from
   * `availability_calendar.statusCode`, structurally blind to manual
   * blocks/external reservations tracked purely through
   * `quantity_available`. Reuses the identical per-day remaining-quantity
   * computation `getPublicAvailabilitySummary` already established
   * (`availableByDate[date] ?? unit.capacity`, blackout veto) — just
   * returns one bucketed status per day instead of collapsing the range.
   * Same single-unit resolution convention `getCalendar` uses (unitId
   * required only when the listing has more than one unit).
   */
  async getPublicDailyAvailabilityStatus(
    principal,
    listingId,
    { from, to, unitId },
  ) {
    await this.#listingService.getListing(principal, listingId);

    let resolvedUnit;
    if (unitId === undefined) {
      const units =
        await this.#bookableUnitService.listUnitsForListing(listingId);
      if (units.length > 1) {
        throw new ValidationError(
          'This listing has more than one bookable unit; specify unitId.',
          [{ field: 'unitId', issue: 'AMBIGUOUS_UNIT' }],
        );
      }
      [resolvedUnit] = units;
    } else {
      resolvedUnit = await this.#bookableUnitService.findById(unitId);
      if (!resolvedUnit || resolvedUnit.listingId !== listingId) {
        throw new NotFoundError('Bookable unit not found for this listing.');
      }
    }
    const resolvedUnitId = resolvedUnit?.id;
    const capacity = resolvedUnit?.capacity ?? 1;

    const dates = enumerateDates(from, to);
    if (resolvedUnitId === undefined) {
      return dates.map((date) => ({ date, remaining: 1 }));
    }

    const [calendarRows, blockedRanges, hourlyPeaks] = await Promise.all([
      this.#availabilityCalendarRepository.listForUnit(resolvedUnitId, {
        from,
        to,
      }),
      this.#blackoutService.getActiveRangesForListing(listingId, {
        from,
        to,
      }),
      this.#hourlyPeaksForRange(resolvedUnit, { from, to }),
    ]);
    const availableByDate = Object.fromEntries(
      calendarRows.map((row) => [row.date, row.quantityAvailable]),
    );

    // Step L6.3B: a nightly stay needs a room free all day — rooms committed
    // to hourly stays that date are subtracted.
    return dates.map((date) => {
      const remaining = isVetoedByBlackout(date, blockedRanges)
        ? 0
        : (availableByDate[date] ?? capacity) - (hourlyPeaks.get(date) ?? 0);
      return { date, remaining: Math.max(0, remaining) };
    });
  }

  /**
   * The runs of days on which none of the units has anything left to book —
   * booked, held, blocked or closed alike. System-level, without a
   * principal: only the token-gated calendar feed reads it.
   *
   * @param {object} input
   * @param {number|null} input.listingId - whose units, when no unit is named
   * @param {number|null} input.unitId
   * @param {string} input.from
   * @param {string} input.to
   * @param {number} input.ignoredConnectionId - whose imports don't count
   * @returns {Promise<Array<{dateFrom:string, dateTo:string}>>} first and last day
   */
  async listSoldOutRanges({
    listingId,
    unitId,
    from,
    to,
    ignoredConnectionId,
  }) {
    const units = unitId
      ? [await this.#bookableUnitService.findById(unitId)].filter(Boolean)
      : await this.#bookableUnitService.listUnitsForListing(listingId);
    if (units.length === 0) return [];

    const range = { from, to };
    const blockedRanges = await this.#blackoutService.getActiveRangesForListing(
      units[0].listingId,
      range,
    );
    const isFreeByUnit = await Promise.all(
      units.map((unit) =>
        this.#createFreeDayCheck(unit, range, {
          blockedRanges,
          ignoredConnectionId,
        }),
      ),
    );
    const soldOutDays = enumerateDates(from, to).filter(
      (date) => !isFreeByUnit.some((isFree) => isFree(date)),
    );
    return toDayRanges(soldOutDays);
  }

  async #createFreeDayCheck(
    unit,
    { from, to },
    { blockedRanges, ignoredConnectionId },
  ) {
    const [calendarRows, hourlyPeaks, externalRows] = await Promise.all([
      this.#availabilityCalendarRepository.listForUnit(unit.id, { from, to }),
      this.#hourlyPeaksForRange(unit, { from, to }),
      this.#externalReservationRepository.listActiveForUnit(unit.id, {
        from,
        to,
      }),
    ]);
    const rowByDate = new Map(calendarRows.map((row) => [row.date, row]));
    const ignoredStays = externalRows
      .filter((row) => row.connectionId === ignoredConnectionId)
      .map((row) => ({
        ...resolveConsumedRange(
          unit.bookableUnitTypeCode,
          row.dateFrom,
          row.dateTo,
        ),
        quantity: row.quantity,
      }));

    return (date) => {
      const row = rowByDate.get(date);
      if (
        row?.statusCode === 'BLOCKED' ||
        isVetoedByBlackout(date, blockedRanges)
      ) {
        return false;
      }
      const ignoredQuantity = ignoredStays
        .filter((stay) => stay.dateFrom <= date && date <= stay.dateTo)
        .reduce((sum, stay) => sum + stay.quantity, 0);
      const remaining =
        (row?.quantityAvailable ?? unit.capacity) -
        (hourlyPeaks.get(date) ?? 0) +
        ignoredQuantity;
      return remaining > 0;
    };
  }

  /**
   * Step L6.3B — public: one hourly-enabled room's free rooms per whole-hour
   * slot of its window on one business date. Each slot's remaining count is
   * the date's free rooms (nightly stays, blocks, external reservations
   * already subtracted) minus the timed reservations overlapping that hour;
   * a blocked/blacked-out date has none. A preview only — the hold itself
   * re-checks everything under lock.
   */
  async getPublicHourlyAvailability(principal, listingId, { unitId, date }) {
    await this.#listingService.getListing(principal, listingId);
    const unit = await this.#bookableUnitService.findById(unitId);
    if (!unit || unit.listingId !== listingId) {
      throw new NotFoundError('Bookable unit not found for this listing.');
    }
    if (!isHourlyUnit(unit) || !unit.hourlyEnabled) {
      throw new ValidationError(
        'Hourly booking is not available for this room.',
        [{ field: 'unitId', issue: HOURLY_STAY_ISSUES.NOT_SUPPORTED }],
      );
    }
    const [calendarRows, blockedRanges, reservations, now] = await Promise.all([
      this.#availabilityCalendarRepository.listForUnit(unit.id, {
        from: date,
        to: date,
      }),
      this.#blackoutService.getActiveRangesForListing(listingId, {
        from: date,
        to: date,
      }),
      this.#hourlyInventoryRepository.listActiveForUnitRange(unit.id, {
        from: date,
        to: date,
      }),
      this.readCurrentInstant(),
    ]);
    const [row] = calendarRows;
    const isDayClosed =
      isVetoedByBlackout(date, blockedRanges) || row?.statusCode === 'BLOCKED';
    const freeForDay = row?.quantityAvailable ?? unit.capacity;
    const fromHour = parseWholeHour(unit.hourlyAvailableFrom);
    const untilHour = parseWholeHour(unit.hourlyAvailableUntil);
    const slots = [];
    for (let hour = fromHour; hour < untilHour; hour += 1) {
      slots.push({
        startTime: formatHour(hour),
        endTime: formatHour(hour + 1),
        hasStarted: hasHourlyStayStarted({ date, startHour: hour }, now),
        remaining: isDayClosed
          ? 0
          : Math.max(
              0,
              freeForDay - peakOccupiedQuantity(reservations, hour, hour + 1),
            ),
      });
    }
    return { unitId: unit.id, date, slots };
  }

  // --- Sprint 10: capacity reservation (reservation_holds +
  // availability_calendar.quantity_available). Called only by the
  // booking-holds/bookings modules as a Service-to-Service dependency —
  // never exposed as new HTTP routes on /availability. These methods
  // never write availability_calendar.status_id: the public write-guard
  // above (AVAILABLE/BLOCKED only) is untouched. ---

  async #restoreCapacityForRange(
    {
      bookableUnitId,
      dateFrom,
      dateTo,
      restoreAmount,
      sourceType = LEDGER_SOURCE_TYPES.ADJUSTMENT,
      sourceId = null,
      actorUserId = null,
      reason = null,
    },
    connection,
  ) {
    const unit = await this.#bookableUnitService.findById(bookableUnitId);
    const availableStatusId =
      await this.#availabilityCalendarRepository.findStatusIdByCode(
        'AVAILABLE',
        connection,
      );
    const consumedRange = resolveConsumedRange(
      unit?.bookableUnitTypeCode,
      dateFrom,
      dateTo,
    );
    const dates = enumerateDates(consumedRange.dateFrom, consumedRange.dateTo);
    for (const date of dates) {
      // eslint-disable-next-line no-await-in-loop -- each date's lock+write must be sequential within one transaction.
      const row = await this.#availabilityCalendarRepository.lockForCapacity(
        {
          bookableUnitId,
          date,
          availableStatusId,
          defaultCapacity: unit?.capacity ?? 1,
        },
        connection,
      );
      const quantityAfter = row.quantityAvailable + restoreAmount;
      // eslint-disable-next-line no-await-in-loop
      await this.#availabilityCalendarRepository.update(
        row.id,
        { quantityAvailable: quantityAfter },
        connection,
      );
      // eslint-disable-next-line no-await-in-loop
      await this.#writeLedger(
        {
          bookableUnitId,
          date,
          sourceType,
          sourceId,
          delta: restoreAmount,
          quantityBefore: row.quantityAvailable,
          quantityAfter,
          actorUserId,
          reason,
        },
        connection,
      );
    }
  }

  /**
   * Grants a hold of `quantity` units of capacity for `[dateFrom, dateTo]`
   * on `unitId`: checks the blackout veto once for the whole range, then
   * locks and decrements `quantity_available` one date at a time (in
   * ascending date order, so concurrent requests acquire locks in a
   * consistent order and don't deadlock each other), all-or-nothing.
   * Must run inside the caller's transaction (`connection` is required).
   *
   * Sprint B (Car Rental Pickup/Return Interval); Pass 6 (Restaurant
   * vertical) widened this the same way: `startTime`/`endTime` are
   * accepted from a client for exactly two bookable unit types that have
   * no unit-level time to derive from — VEHICLE (pickup/return, a real
   * interval, chronology-validated below) and RESTAURANT_TABLE (a single
   * reservation time; only `startTime` is ever persisted for it, there
   * is no "return" leg to validate). Every other bookable unit type
   * either has no time concept or derives it from the unit itself
   * (a Tour departure's fixed `bookable_units.time_slot_start/end`) —
   * passing a time for any other unit type is silently ignored (never
   * persisted), so this can never become a second, parallel way to set
   * a Tour's departure time. The capacity/blackout check below is
   * deliberately unchanged:
   * it still locks whole calendar DAYS (`resolveConsumedRange` already
   * treats VEHICLE as inclusive-of-the-return-day) — this sprint adds a
   * real, validated pickup/return time for persistence, display, and
   * chronology correctness, but does not change the day-granularity
   * capacity engine itself (see the approved Sprint B scope boundary:
   * that is the larger multi-source-calendar work, explicitly deferred).
   *
   * Step L6.2E: `now`/`expiresAtUtc` come from `readReservationClock`
   * (one DB-sourced instant per reservation request).
   *
   * @returns {Promise<{holdIds: number[], quote: {unitPrice: Money, total: Money}|null, unitId: number, dateFrom: string, dateTo: string, startTime: string|null, endTime: string|null, quantity: number}>}
   */
  async reserveCapacity(
    {
      unitId,
      dateFrom,
      dateTo,
      startTime,
      endTime,
      quantity,
      expiresAtUtc,
      now,
      userId,
      bookingMode: requestedBookingMode,
    },
    connection,
  ) {
    const unit = await this.#bookableUnitService.findById(unitId);
    if (!unit) throw new NotFoundError('Bookable unit not found.');
    // Listing Lifetime / Renewal, Step B4: this is the real choke point
    // for booking safety — a booking can never be created without first
    // holding capacity here (`BookingService#createBooking` requires
    // `holdIds` for every item), so gating expired listings out at hold
    // creation blocks the vast majority of new bookings against them.
    // `BookingService#createBooking` re-checks this again at booking-
    // confirmation time for the narrow race window where a listing
    // freezes after a hold was already granted.
    //
    // Step A2 (Engagement Analytics): `assertBookable` already fetches
    // the full listing row (for the lifecycle check above) — captured
    // here so `listingId`/`partnerId` can ride on this method's own
    // return value below, rather than `BookingHoldsService` issuing a
    // second, purely analytics-motivated listing lookup.
    const listing = await this.#listingService.assertBookable(
      unit.listingId,
      connection,
    );

    // Step L6.3B: an hourly stay is its own contract — never a nightly stay
    // with times attached, and never silently converted into one.
    if (requestedBookingMode === BOOKING_MODES.HOURLY) {
      return this.#reserveHourlyCapacity(
        {
          unit,
          listing,
          dateFrom,
          dateTo,
          startTime,
          endTime,
          quantity,
          expiresAtUtc,
          now,
          userId,
        },
        connection,
      );
    }
    const bookingMode = resolveBookingMode(unit.bookableUnitTypeCode, null);

    const isVehicle = isVehicleUnitType(unit.bookableUnitTypeCode);
    const isRestaurant = isRestaurantUnitType(unit.bookableUnitTypeCode);
    const resolvedStartTime =
      isVehicle || isRestaurant ? (startTime ?? null) : null;
    const resolvedEndTime = isVehicle ? (endTime ?? null) : null;

    // Step L6.2E — the base customer-booking contract, checked before any
    // capacity is touched (a failure reserves nothing). Customer holds only:
    // Partner inventory paths (blocks, external reservations, CSV, connector
    // sync) never come through here.
    if (
      isAccommodationUnitType(unit.bookableUnitTypeCode) &&
      dateFrom === dateTo
    ) {
      // A lodging stay is `dateTo > dateFrom` nights; same-day is zero
      // nights, never a stay.
      throw new ValidationError('A stay needs at least one night.', [
        { field: 'items', issue: 'ZERO_NIGHT_STAY' },
      ]);
    }
    if (isVehicle) {
      const interval = validateRentalInterval({
        dateFrom,
        dateTo,
        startTime: resolvedStartTime,
        endTime: resolvedEndTime,
      });
      if (!interval.valid) {
        throw new ValidationError(
          'A rental needs a pickup time and a later return time.',
          [{ field: 'items', issue: interval.reason }],
        );
      }
    }
    if (isRestaurant && !resolvedStartTime) {
      throw new ValidationError('A reservation needs a reservation time.', [
        { field: 'items', issue: 'RESERVATION_TIME_REQUIRED' },
      ]);
    }
    // A reservation must fall inside the restaurant's published hours,
    // overnight windows included (`openingHours.js`). A restaurant that has
    // published no hours at all is not restricted.
    if (isRestaurant && this.#openingHoursService) {
      const weeklyHours =
        await this.#openingHoursService.findWeeklyHoursSystemInternal(
          unit.listingId,
          connection,
        );
      if (
        weeklyHours.length > 0 &&
        !isWithinOpeningHours(weeklyHours, dateFrom, resolvedStartTime)
      ) {
        throw new ValidationError(
          'The restaurant is not open at this reservation time.',
          [{ field: 'items', issue: 'RESERVATION_OUTSIDE_OPENING_HOURS' }],
        );
      }
    }
    // Step L6.2H2B: a restaurant booking item is exactly one reservation —
    // capacity counts concurrent reservations, never diners, and the party
    // size is given when booking. Several slots can't be taken at once.
    if (isRestaurant && quantity !== RESTAURANT_RESERVATION_QUANTITY) {
      throw new ValidationError(
        'A reservation always takes exactly one reservation slot.',
        [{ field: 'items', issue: 'RESERVATION_QUANTITY_NOT_SUPPORTED' }],
      );
    }
    const bookingStart = resolveBookingStart({
      unitTypeCode: unit.bookableUnitTypeCode,
      dateFrom,
      usesRequestedTime: isVehicle || isRestaurant,
      requestedStartTime: resolvedStartTime,
      unitTimeSlotStart: unit.timeSlotStart,
    });
    if (isBookingStartInPast(bookingStart, now)) {
      throw new ValidationError('This booking would start in the past.', [
        { field: 'items', issue: 'BOOKING_IN_PAST' },
      ]);
    }
    // Step L6.2F — the listing's own booking rules (min/max stay or rental
    // days, advance window), same DB clock, still before any capacity is
    // touched. `assertBookable`'s listing already carries `bookingRules`.
    const ruleViolations = evaluateBookingRules({
      listingTypeCode: listing.listingTypeCode,
      dateFrom,
      dateTo,
      start: bookingStart,
      rules: listing.bookingRules,
      now,
    });
    if (ruleViolations.length > 0) {
      throw new ValidationError(
        "This booking doesn't meet the listing's booking rules.",
        ruleViolations.map((violation) => ({ field: 'items', ...violation })),
      );
    }

    const consumedRange = resolveConsumedRange(
      unit.bookableUnitTypeCode,
      dateFrom,
      dateTo,
    );
    const dates = enumerateDates(consumedRange.dateFrom, consumedRange.dateTo);
    const blockedRanges = await this.#blackoutService.getActiveRangesForListing(
      unit.listingId,
      { from: dateFrom, to: dateTo },
      connection,
    );
    if (dates.some((date) => isVetoedByBlackout(date, blockedRanges))) {
      throw new ConflictError(
        'One or more requested dates are blocked for this listing.',
        'BLACKOUT_DATE',
      );
    }

    const availableStatusId =
      await this.#availabilityCalendarRepository.findStatusIdByCode(
        'AVAILABLE',
        connection,
      );

    for (const date of dates) {
      // eslint-disable-next-line no-await-in-loop -- sequential lock+check+write per date, within one transaction.
      const row = await this.#availabilityCalendarRepository.lockForCapacity(
        {
          bookableUnitId: unit.id,
          date,
          availableStatusId,
          defaultCapacity: unit.capacity,
        },
        connection,
      );
      if (row.statusCode === 'BLOCKED') {
        throw new ConflictError(
          'One or more requested dates are blocked for this listing.',
          'BLACKOUT_DATE',
        );
      }
      // Step L6.3B: rooms committed to hourly stays that date are taken.
      // eslint-disable-next-line no-await-in-loop -- within the same per-date lock
      const hourlyPeak = await this.#lockHourlyPeakForDate(
        unit,
        date,
        connection,
      );
      if (row.quantityAvailable - hourlyPeak < quantity) {
        throw new ConflictError(
          'The requested quantity is not available for one or more requested dates.',
          'AVAILABILITY_CONFLICT',
        );
      }
      const quantityAfter = row.quantityAvailable - quantity;
      // eslint-disable-next-line no-await-in-loop
      await this.#availabilityCalendarRepository.update(
        row.id,
        { quantityAvailable: quantityAfter },
        connection,
      );
      // eslint-disable-next-line no-await-in-loop
      await this.#writeLedger(
        {
          bookableUnitId: unit.id,
          date,
          sourceType: LEDGER_SOURCE_TYPES.TRAVELHUB_HOLD,
          sourceId: null,
          delta: -quantity,
          quantityBefore: row.quantityAvailable,
          quantityAfter,
          actorUserId: userId,
          reason: 'Reservation hold created',
        },
        connection,
      );
    }

    const holdIds = await this.#reservationHoldRepository.createMany(
      {
        bookableUnitId: unit.id,
        userId,
        dateFrom,
        dateTo,
        startTime: resolvedStartTime,
        endTime: resolvedEndTime,
        bookingMode,
        expiresAtUtc,
        count: quantity,
      },
      connection,
    );
    // Step L6.2H4: the server quote for exactly what was just held — the
    // same calculation booking conversion charges and re-checks against.
    // `null` when the unit has no complete single-currency price (the hold
    // is still granted, as before; booking it fails PRICING_INCOMPLETE /
    // PRICING_CURRENCY_MISMATCH until the Partner prices it).
    const quote = await this.quoteUnitRange(
      {
        unit,
        listingPricing: listing.pricing,
        dateFrom,
        dateTo,
        quantity,
      },
      connection,
    );
    return {
      holdIds,
      quote: quote.issue
        ? null
        : { unitPrice: quote.unitPrice, total: quote.total },
      unitId: unit.id,
      // Step A2: server-resolved context for the BOOKING_HOLD_CREATED
      // analytics event — never client-supplied.
      listingId: unit.listingId,
      partnerId: listing.partnerId,
      dateFrom,
      dateTo,
      startTime: resolvedStartTime,
      endTime: resolvedEndTime,
      quantity,
      bookingMode,
    };
  }

  /**
   * Step L6.3B — grants an hourly hold on an hourly-enabled HOTEL_ROOM:
   * validates the stay against the room's own hourly contract, then, under
   * the date's `availability_calendar` row lock (the same lock every nightly
   * write for that unit/date takes), checks the half-open interval against
   * the rooms still free that date (nightly stays, blocks and external
   * reservations already subtracted from `quantity_available`) minus the
   * busiest overlapping hour of existing timed reservations. The date's
   * `quantity_available` itself is never touched — so back-to-back hourly
   * stays reuse the same room — and one timed row is written per held room.
   */
  async #reserveHourlyCapacity(
    {
      unit,
      listing,
      dateFrom,
      dateTo,
      startTime,
      endTime,
      quantity,
      expiresAtUtc,
      now,
      userId,
    },
    connection,
  ) {
    if (!isHourlyUnit(unit) || !unit.hourlyEnabled) {
      throw new ValidationError(
        'Hourly booking is not available for this room.',
        [{ field: 'items', issue: HOURLY_STAY_ISSUES.NOT_SUPPORTED }],
      );
    }
    const stay = validateHourlyStay(
      { dateFrom, dateTo, startTime, endTime },
      {
        minHours: unit.hourlyMinDurationHours,
        maxHours: unit.hourlyMaxDurationHours,
        availableFrom: unit.hourlyAvailableFrom,
        availableUntil: unit.hourlyAvailableUntil,
      },
    );
    if (!stay.valid) {
      throw new ValidationError(
        'This hourly stay is not available as requested.',
        [
          {
            field: 'items',
            issue: stay.issue,
            minimum: unit.hourlyMinDurationHours,
            maximum: unit.hourlyMaxDurationHours,
            availableFrom: unit.hourlyAvailableFrom,
            availableUntil: unit.hourlyAvailableUntil,
          },
        ],
      );
    }
    if (
      hasHourlyStayStarted({ date: dateFrom, startHour: stay.startHour }, now)
    ) {
      throw new ValidationError('This booking would start in the past.', [
        { field: 'items', issue: 'BOOKING_IN_PAST' },
      ]);
    }
    const resolvedStartTime = formatHour(stay.startHour);
    const resolvedEndTime = formatHour(stay.endHour);
    const ruleViolations = evaluateBookingRules({
      listingTypeCode: listing.listingTypeCode,
      dateFrom,
      dateTo,
      start: { date: dateFrom, time: resolvedStartTime },
      rules: listing.bookingRules,
      now,
      isHourlyStay: true,
    });
    if (ruleViolations.length > 0) {
      throw new ValidationError(
        "This booking doesn't meet the listing's booking rules.",
        ruleViolations.map((violation) => ({ field: 'items', ...violation })),
      );
    }

    const blockedRanges = await this.#blackoutService.getActiveRangesForListing(
      unit.listingId,
      { from: dateFrom, to: dateFrom },
      connection,
    );
    if (isVetoedByBlackout(dateFrom, blockedRanges)) {
      throw new ConflictError(
        'One or more requested dates are blocked for this listing.',
        'BLACKOUT_DATE',
      );
    }
    const availableStatusId =
      await this.#availabilityCalendarRepository.findStatusIdByCode(
        'AVAILABLE',
        connection,
      );
    const row = await this.#availabilityCalendarRepository.lockForCapacity(
      {
        bookableUnitId: unit.id,
        date: dateFrom,
        availableStatusId,
        defaultCapacity: unit.capacity,
      },
      connection,
    );
    if (row.statusCode === 'BLOCKED') {
      throw new ConflictError(
        'One or more requested dates are blocked for this listing.',
        'BLACKOUT_DATE',
      );
    }
    const reservations =
      await this.#hourlyInventoryRepository.lockActiveForUnitDate(
        unit.id,
        dateFrom,
        connection,
      );
    const peak = peakOccupiedQuantity(
      reservations,
      stay.startHour,
      stay.endHour,
    );
    if (row.quantityAvailable - peak < quantity) {
      throw new ConflictError(
        'The requested quantity is not available for the requested time.',
        'AVAILABILITY_CONFLICT',
      );
    }

    const holdIds = await this.#reservationHoldRepository.createMany(
      {
        bookableUnitId: unit.id,
        userId,
        dateFrom,
        dateTo,
        startTime: resolvedStartTime,
        endTime: resolvedEndTime,
        bookingMode: BOOKING_MODES.HOURLY,
        expiresAtUtc,
        count: quantity,
      },
      connection,
    );
    await this.#hourlyInventoryRepository.reserveForHolds(
      {
        bookableUnitId: unit.id,
        date: dateFrom,
        startTime: resolvedStartTime,
        endTime: resolvedEndTime,
        holdIds,
        actorUserId: userId,
      },
      connection,
    );
    const quote = this.quoteHourlyStay({ unit, hours: stay.hours, quantity });
    return {
      holdIds,
      quote: quote.issue
        ? null
        : { unitPrice: quote.unitPrice, total: quote.total },
      unitId: unit.id,
      listingId: unit.listingId,
      partnerId: listing.partnerId,
      dateFrom,
      dateTo,
      startTime: resolvedStartTime,
      endTime: resolvedEndTime,
      quantity,
      bookingMode: BOOKING_MODES.HOURLY,
    };
  }

  /**
   * Step L6.3B — the rooms committed to hourly stays on one date (its
   * busiest hour), read under the caller's locks. Every date-level capacity
   * write for a HOTEL_ROOM subtracts it, so a nightly stay, block or
   * external reservation can never take rooms an hourly stay already holds.
   * Zero for every other unit type (they never have timed reservations).
   */
  async #lockHourlyPeakForDate(unit, date, connection) {
    if (!isHourlyUnit(unit)) return 0;
    const reservations =
      await this.#hourlyInventoryRepository.lockActiveForUnitDate(
        unit.id,
        date,
        connection,
      );
    return peakOccupiedQuantity(reservations, 0, HOURS_PER_DAY);
  }

  /** Step L6.3B — read-only per-date hourly peaks for availability displays. */
  async #hourlyPeaksForRange(unit, { from, to }) {
    if (!isHourlyUnit(unit)) return new Map();
    const reservations =
      await this.#hourlyInventoryRepository.listActiveForUnitRange(unit.id, {
        from,
        to,
      });
    return hourlyPeaksByDate(reservations);
  }

  /**
   * Step L6.3B — releases the timed rows of hourly holds being released or
   * expired. Their date-level capacity was never taken, so nothing else is
   * restored.
   */
  async #releaseHourlyHolds(holds, reason, connection) {
    const hourlyHoldIds = holds
      .filter((hold) => hold.bookingMode === BOOKING_MODES.HOURLY)
      .map((hold) => hold.id);
    await this.#hourlyInventoryRepository.releaseForHolds(
      hourlyHoldIds,
      reason,
      connection,
    );
  }

  /**
   * Step L6.3B — moves the timed rows of consumed hourly holds onto the
   * booking item they became, inside the booking transaction. Every held
   * room must still be reserved; anything less rolls the booking back.
   */
  async transferHourlyHoldsToBookingItem(
    { holdIds, bookingItemId },
    connection,
  ) {
    const transferred =
      await this.#hourlyInventoryRepository.transferHoldsToBookingItem(
        { holdIds, bookingItemId },
        connection,
      );
    if (transferred !== holdIds.length) {
      throw new ConflictError(
        'One or more holds are already expired, consumed, or do not belong to you.',
        'HOLD_EXPIRED',
      );
    }
  }

  /**
   * Step L6.3B — one room's hourly price for `hours` × `quantity` rooms: the
   * room's own hourly rate (never its nightly price). Hold quote and booking
   * conversion both price through here.
   */
  quoteHourlyStay({ unit, hours, quantity }) {
    if (
      unit.hourlyPriceAmount === null ||
      unit.hourlyPriceAmount === undefined ||
      !unit.hourlyPriceCurrencyCode
    ) {
      return { unitPrice: null, total: null, issue: 'PRICING_INCOMPLETE' };
    }
    const rate = Money.fromDecimalString(
      String(unit.hourlyPriceAmount),
      unit.hourlyPriceCurrencyCode,
    );
    const unitPrice = hourlyStayUnitPrice(rate, hours);
    return {
      unitPrice,
      total: quoteItemTotal(unitPrice, quantity),
      issue: null,
    };
  }

  /**
   * Step L6.3B — the canonical quote of one held item, whatever its mode:
   * an hourly stay prices by the hour, everything else by the date range.
   */
  async quoteItem(
    {
      unit,
      listingPricing,
      dateFrom,
      dateTo,
      startTime,
      endTime,
      bookingMode,
      quantity,
    },
    connection,
  ) {
    if (bookingMode === BOOKING_MODES.HOURLY) {
      const stay = validateHourlyStay(
        { dateFrom, dateTo, startTime, endTime },
        {
          minHours: 1,
          maxHours: HOURS_PER_DAY,
          availableFrom: '00:00',
          availableUntil: '24:00',
        },
      );
      if (!stay.valid) {
        return { unitPrice: null, total: null, issue: 'PRICING_INCOMPLETE' };
      }
      return this.quoteHourlyStay({ unit, hours: stay.hours, quantity });
    }
    return this.quoteUnitRange(
      { unit, listingPricing, dateFrom, dateTo, quantity },
      connection,
    );
  }

  /**
   * Step L6.2E — the one DB-sourced clock for a reservation request: the
   * current UTC instant and the new holds' UTC expiry, read together (see
   * `MySqlReservationHoldRepository#readHoldClock`). Call once, first, inside
   * the reservation transaction, and pass both into every `reserveCapacity`.
   */
  async readReservationClock(holdDurationMinutes, connection) {
    return this.#reservationHoldRepository.readHoldClock(
      holdDurationMinutes,
      connection,
    );
  }

  /** Step L6.2F — the current DB UTC instant (same source as `readReservationClock`). */
  async readCurrentInstant(connection) {
    return this.#reservationHoldRepository.readUtcNow(connection);
  }

  /**
   * Step L6.2H4 — the one entry point for acting on a caller's holds:
   * row-locks every requested hold (`FOR UPDATE`, on the caller's
   * transaction connection) BEFORE anything is decided, so a concurrent
   * consume/release/expiry of the same hold waits for this transaction and
   * then finds the rows gone. Exactly one operation can ever win a hold.
   */
  async #lockOwnedActiveHolds(holdIds, userId, connection) {
    const holds = await this.#reservationHoldRepository.lockActiveByIds(
      holdIds,
      userId,
      connection,
    );
    if (holds.length !== holdIds.length) {
      throw new ConflictError(
        'One or more holds are already expired, consumed, or do not belong to you.',
        'HOLD_EXPIRED',
      );
    }
    return holds;
  }

  /** Deletes already-locked holds; anything short of every row is a lost race, never a partial success. */
  async #deleteLockedHolds(holdIds, connection) {
    const deleted = await this.#reservationHoldRepository.deleteByIds(
      holdIds,
      connection,
    );
    if (deleted !== holdIds.length) {
      throw new ConflictError(
        'One or more holds are already expired, consumed, or do not belong to you.',
        'HOLD_EXPIRED',
      );
    }
  }

  /**
   * Releases holds the caller owns, restoring the capacity they consumed.
   * Must run inside the caller's transaction (`connection` is required).
   */
  async releaseHold({ holdIds, userId }, connection) {
    const holds = await this.#lockOwnedActiveHolds(holdIds, userId, connection);
    const groups = groupHoldsByRange(
      holds.filter((hold) => hold.bookingMode !== BOOKING_MODES.HOURLY),
    );
    for (const group of groups) {
      // eslint-disable-next-line no-await-in-loop
      await this.#restoreCapacityForRange(
        {
          ...group,
          restoreAmount: group.count,
          sourceType: LEDGER_SOURCE_TYPES.TRAVELHUB_HOLD,
          actorUserId: userId,
          reason: 'Reservation hold released by customer',
        },
        connection,
      );
    }
    // Step L6.3B: timed rows after calendar rows — the lock order every
    // capacity write uses — so a concurrent hold can never deadlock this.
    await this.#releaseHourlyHolds(
      holds,
      'Reservation hold released by customer',
      connection,
    );
    await this.#deleteLockedHolds(holdIds, connection);
  }

  /**
   * Consumes holds the caller owns — deletes them WITHOUT restoring
   * capacity, since it has now transferred to the booking the caller
   * (`BookingService`) is creating in the same transaction. Returns the
   * consumed hold rows so the caller can group them into `booking_items`
   * (quantity = how many rows shared one unit + date range).
   */
  async consumeHold({ holdIds, userId }, connection) {
    const holds = await this.#lockOwnedActiveHolds(holdIds, userId, connection);
    await this.#deleteLockedHolds(holdIds, connection);
    return holds;
  }

  /** Self-service: the caller's own active (non-expired) holds. */
  async listActiveHoldsForUser(userId) {
    return this.#reservationHoldRepository.listActiveForUser(userId);
  }

  /**
   * Restores capacity a now-cancelled/rejected booking item had consumed
   * — called by `BookingService` when a `booking_item`'s date range is
   * still in the future (a past date range's capacity is moot; that
   * Service decides which items qualify, this method just performs the
   * restoration it's told to). Must run inside the caller's transaction.
   */
  async releaseBookedCapacity(
    {
      unitId,
      dateFrom,
      dateTo,
      quantity,
      bookingId = null,
      actorUserId = null,
      bookingMode = null,
      bookingItemId = null,
    },
    connection,
  ) {
    // Step L6.3B: an hourly stay held timed rows, never the date's quantity.
    if (bookingMode === BOOKING_MODES.HOURLY) {
      await this.#hourlyInventoryRepository.releaseForBookingItem(
        bookingItemId,
        'Booking cancelled/rejected — capacity released',
        connection,
      );
      return;
    }
    await this.#restoreCapacityForRange(
      {
        bookableUnitId: unitId,
        dateFrom,
        dateTo,
        restoreAmount: quantity,
        sourceType: LEDGER_SOURCE_TYPES.TRAVELHUB_BOOKING,
        sourceId: bookingId,
        actorUserId,
        reason: 'Booking cancelled/rejected — capacity released',
      },
      connection,
    );
  }

  /**
   * The scheduled hold-expiry sweep's entry point (called by
   * `modules/booking-holds/jobs/holdExpirySweep.js`, never by an HTTP
   * route). Opens its own transaction per batch — this is a top-level
   * system operation, not a sub-call within a larger caller transaction.
   *
   * @returns {Promise<number>} how many expired hold rows were released
   */
  async releaseExpiredHoldsBatch(limit = EXPIRY_SWEEP_BATCH_SIZE) {
    return withTransaction(async (connection) => {
      const candidates = await this.#reservationHoldRepository.findExpired(
        limit,
        connection,
      );
      // Step L6.2H4: lock before restoring — a hold a booking conversion or
      // release is acting on right now is skipped (that transaction deletes
      // it), so its capacity is never restored twice nor restored under a
      // booking.
      const expired = await this.#reservationHoldRepository.lockExpiredByIds(
        candidates.map((hold) => hold.id),
        connection,
      );
      if (expired.length === 0) return 0;

      const groups = groupHoldsByRange(
        expired.filter((hold) => hold.bookingMode !== BOOKING_MODES.HOURLY),
      );
      for (const group of groups) {
        // eslint-disable-next-line no-await-in-loop
        await this.#restoreCapacityForRange(
          {
            ...group,
            restoreAmount: group.count,
            sourceType: LEDGER_SOURCE_TYPES.TRAVELHUB_HOLD,
            reason: 'Reservation hold expired',
          },
          connection,
        );
      }
      // Step L6.3B: timed rows after calendar rows (see `releaseHold`).
      await this.#releaseHourlyHolds(
        expired,
        'Reservation hold expired',
        connection,
      );
      await this.#deleteLockedHolds(
        expired.map((hold) => hold.id),
        connection,
      );
      return expired.length;
    });
  }

  /**
   * Step L6.2H4 — the ONE canonical price of one unit of capacity across a
   * requested range (see `core/domain/unitRangePrice.js`): the charged dates
   * come from `resolveConsumedRange` (checkout-exclusive nights for lodging,
   * inclusive days otherwise), each priced calendar override -> unit base
   * price -> listing base price. Booking conversion, the hold quote and the
   * public stay total all price through here.
   *
   * @param {{unit: object, listingPricing: ?{amount, currencyCode}, dateFrom: string, dateTo: string}} input
   * @param {import('mysql2/promise').PoolConnection} [connection]
   * @returns {Promise<{unitPrice: Money, issue: null}|{unitPrice: null, issue: string}>}
   */
  async priceUnitRange({ unit, listingPricing, dateFrom, dateTo }, connection) {
    const consumedRange = resolveConsumedRange(
      unit.bookableUnitTypeCode,
      dateFrom,
      dateTo,
    );
    const overrides =
      await this.#availabilityCalendarRepository.listPricesForUnit(
        unit.id,
        { from: consumedRange.dateFrom, to: consumedRange.dateTo },
        connection,
      );
    return sumUnitRangePrice({
      dates: enumerateDates(consumedRange.dateFrom, consumedRange.dateTo),
      overrideByDate: new Map(overrides.map((row) => [row.date, row])),
      unitBase: {
        amount: unit.basePriceAmount,
        currencyCode: unit.basePriceCurrencyCode,
      },
      listingBase: {
        amount: listingPricing?.amount,
        currencyCode: listingPricing?.currencyCode,
      },
    });
  }

  /**
   * Step L6.2H4 — the canonical quote for `quantity` units of one unit over
   * a range: what a hold quotes and what booking conversion re-checks and
   * charges. A restaurant reservation is free (`restaurantReservationCharge`)
   * — its listing price is average-spend metadata and is never read here.
   *
   * @returns {Promise<{unitPrice: Money, total: Money, issue: null}|{unitPrice: null, total: null, issue: string}>}
   */
  async quoteUnitRange(
    { unit, listingPricing, dateFrom, dateTo, quantity },
    connection,
  ) {
    const { unitPrice, issue } = isRestaurantUnitType(unit.bookableUnitTypeCode)
      ? { unitPrice: restaurantReservationCharge(), issue: null }
      : await this.priceUnitRange(
          { unit, listingPricing, dateFrom, dateTo },
          connection,
        );
    if (issue) return { unitPrice: null, total: null, issue };
    return { unitPrice, total: quoteItemTotal(unitPrice, quantity), issue };
  }

  // --- Phase 17: manual blocks + external reservations. Both are a
  // "quantity-aware" consumption layer distinct from the coarse,
  // whole-day `blackout_dates` veto and from the simple AVAILABLE/
  // BLOCKED `setAvailability` write path — neither checks the blackout
  // veto nor the calendar row's own status (a manual block is itself a
  // reason capacity might be reduced; requiring it to also respect an
  // unrelated coarse veto would only make the two layers fight each
  // other). Both share this one all-or-nothing decrement loop, the same
  // ascending-date-order/single-lock-per-date shape `reserveCapacity`
  // already established, just without the blackout pre-check. ---

  async #consumeCapacityForRange(
    {
      bookableUnitId,
      dateFrom,
      dateTo,
      quantity,
      sourceType,
      sourceId,
      actorUserId,
      reason,
    },
    connection,
  ) {
    const unit = await this.#bookableUnitService.findById(bookableUnitId);
    if (!unit) throw new NotFoundError('Bookable unit not found.');
    const consumedRange = resolveConsumedRange(
      unit.bookableUnitTypeCode,
      dateFrom,
      dateTo,
    );
    const dates = enumerateDates(consumedRange.dateFrom, consumedRange.dateTo);
    const availableStatusId =
      await this.#availabilityCalendarRepository.findStatusIdByCode(
        'AVAILABLE',
        connection,
      );
    for (const date of dates) {
      // eslint-disable-next-line no-await-in-loop -- sequential lock+check+write per date, within one transaction (mirrors reserveCapacity).
      const row = await this.#availabilityCalendarRepository.lockForCapacity(
        {
          bookableUnitId,
          date,
          availableStatusId,
          defaultCapacity: unit.capacity,
        },
        connection,
      );
      // Step L6.3B: rooms committed to hourly stays that date are taken.
      // eslint-disable-next-line no-await-in-loop -- within the same per-date lock
      const hourlyPeak = await this.#lockHourlyPeakForDate(
        unit,
        date,
        connection,
      );
      if (row.quantityAvailable - hourlyPeak < quantity) {
        throw new ConflictError(
          'The requested quantity is not available for one or more requested dates.',
          'AVAILABILITY_CONFLICT',
        );
      }
      const quantityAfter = row.quantityAvailable - quantity;
      // eslint-disable-next-line no-await-in-loop
      await this.#availabilityCalendarRepository.update(
        row.id,
        { quantityAvailable: quantityAfter },
        connection,
      );
      // eslint-disable-next-line no-await-in-loop
      await this.#writeLedger(
        {
          bookableUnitId,
          date,
          sourceType,
          sourceId,
          delta: -quantity,
          quantityBefore: row.quantityAvailable,
          quantityAfter,
          actorUserId,
          reason,
        },
        connection,
      );
    }
    return unit;
  }

  /** Manual, quantity-aware capacity block — NOT a booking (Phase 17 §11). */
  async createManualBlock(principal, input) {
    const { unitId, dateFrom, dateTo, quantity, reasonCode, notes } = input;
    if (!BLOCK_REASON_CODES.includes(reasonCode)) {
      throw new ValidationError('Unknown block reason code.', [
        { field: 'reasonCode', issue: 'UNKNOWN_REASON_CODE' },
      ]);
    }
    const { unit, listing } = await this.#loadUnitForCapability(
      principal,
      unitId,
      PARTNER_CAPABILITIES.MANAGE_MANUAL_BLOCKS,
      'inventory.manage_all',
    );

    const block = await withTransaction(async (connection) => {
      const created = await this.#inventoryBlockRepository.create(
        {
          bookableUnitId: unit.id,
          dateFrom,
          dateTo,
          quantity,
          reasonCode,
          notes,
          createdBy: principal.userId,
        },
        connection,
      );
      await this.#consumeCapacityForRange(
        {
          bookableUnitId: unit.id,
          dateFrom,
          dateTo,
          quantity,
          sourceType: LEDGER_SOURCE_TYPES.MANUAL_BLOCK,
          sourceId: created.id,
          actorUserId: principal.userId,
          reason: `Manual block: ${reasonCode}`,
        },
        connection,
      );
      await this.#auditLogger.record(
        {
          actorId: principal.userId,
          action: 'inventory_block.created',
          targetType: 'inventory_block',
          targetId: created.id,
          afterSnapshot: {
            unitId: unit.id,
            dateFrom,
            dateTo,
            quantity,
            reasonCode,
          },
        },
        connection,
      );
      return created;
    });

    await this.#eventBus.publish(
      createDomainEvent({
        eventType: EVENT_TYPES.INVENTORY_BLOCKED,
        actorId: principal.userId,
        resourceType: 'inventory_block',
        resourceId: block.id,
        payload: {
          bookableUnitId: unit.id,
          listingId: listing.id,
          partnerId: listing.partnerId,
          dateFrom,
          dateTo,
          quantity,
          reasonCode,
        },
      }),
    );
    return block;
  }

  /**
   * Calendar Excellence — edits an active block's dates, quantity, reason
   * and notes in one transaction: the old consumption is given back and the
   * new one taken, so a change that no longer fits (a booking now holds those
   * rooms) is refused and the block stays exactly as it was. The block's
   * unit never changes — moving a block to another unit is remove + create.
   *
   * Locks: the block row first (like a release), then every date of the old
   * AND new ranges in one ascending pass — the order every other capacity
   * path takes — so an edit cannot deadlock against a booking on the same
   * dates.
   */
  async updateManualBlock(principal, id, input) {
    const { dateFrom, dateTo, quantity, reasonCode, notes } = input;
    if (!BLOCK_REASON_CODES.includes(reasonCode)) {
      throw new ValidationError('Unknown block reason code.', [
        { field: 'reasonCode', issue: 'UNKNOWN_REASON_CODE' },
      ]);
    }
    const existing = await this.#inventoryBlockRepository.findById(id);
    if (!existing) throw new NotFoundError(BLOCK_NOT_FOUND);
    const { unit, listing } = await this.#loadUnitForCapability(
      principal,
      existing.bookableUnitId,
      PARTNER_CAPABILITIES.MANAGE_MANUAL_BLOCKS,
      'inventory.manage_all',
    );

    const updated = await withTransaction(async (connection) => {
      const block = await this.#inventoryBlockRepository.findByIdForUpdate(
        id,
        connection,
      );
      if (block.releasedAt) {
        throw new ConflictError(
          'This block has already been released.',
          'ALREADY_RELEASED',
        );
      }
      await this.#lockCapacityDates(
        unit,
        [
          resolveConsumedRange(
            unit.bookableUnitTypeCode,
            block.dateFrom,
            block.dateTo,
          ),
          resolveConsumedRange(unit.bookableUnitTypeCode, dateFrom, dateTo),
        ],
        connection,
      );
      await this.#restoreCapacityForRange(
        {
          bookableUnitId: unit.id,
          dateFrom: block.dateFrom,
          dateTo: block.dateTo,
          restoreAmount: block.quantity,
          sourceType: LEDGER_SOURCE_TYPES.MANUAL_BLOCK,
          sourceId: block.id,
          actorUserId: principal.userId,
          reason: 'Manual block edited (previous dates)',
        },
        connection,
      );
      await this.#consumeCapacityForRange(
        {
          bookableUnitId: unit.id,
          dateFrom,
          dateTo,
          quantity,
          sourceType: LEDGER_SOURCE_TYPES.MANUAL_BLOCK,
          sourceId: block.id,
          actorUserId: principal.userId,
          reason: `Manual block edited: ${reasonCode}`,
        },
        connection,
      );
      const saved = await this.#inventoryBlockRepository.update(
        id,
        { dateFrom, dateTo, quantity, reasonCode, notes },
        connection,
      );
      await this.#auditLogger.record(
        {
          actorId: principal.userId,
          action: 'inventory_block.updated',
          targetType: 'inventory_block',
          targetId: id,
          beforeSnapshot: {
            dateFrom: block.dateFrom,
            dateTo: block.dateTo,
            quantity: block.quantity,
            reasonCode: block.reasonCode,
          },
          afterSnapshot: { dateFrom, dateTo, quantity, reasonCode },
        },
        connection,
      );
      return saved;
    });

    await this.#eventBus.publish(
      createDomainEvent({
        eventType: EVENT_TYPES.INVENTORY_BLOCKED,
        actorId: principal.userId,
        resourceType: 'inventory_block',
        resourceId: id,
        payload: {
          bookableUnitId: unit.id,
          listingId: listing.id,
          partnerId: listing.partnerId,
          dateFrom,
          dateTo,
          quantity,
          reasonCode,
        },
      }),
    );
    return updated;
  }

  /**
   * Locks every date of `ranges` (each `{dateFrom, dateTo}`) on `unit` in
   * one ascending pass, creating missing rows at the unit's capacity.
   */
  async #lockCapacityDates(unit, ranges, connection) {
    const dates = [
      ...new Set(
        ranges.flatMap((range) => enumerateDates(range.dateFrom, range.dateTo)),
      ),
    ].sort();
    const availableStatusId =
      await this.#availabilityCalendarRepository.findStatusIdByCode(
        'AVAILABLE',
        connection,
      );
    // eslint-disable-next-line no-restricted-syntax -- ascending lock order is the point
    for (const date of dates) {
      // eslint-disable-next-line no-await-in-loop -- sequential locks, within one transaction
      await this.#availabilityCalendarRepository.lockForCapacity(
        {
          bookableUnitId: unit.id,
          date,
          availableStatusId,
          defaultCapacity: unit.capacity,
        },
        connection,
      );
    }
  }

  async releaseManualBlock(principal, id) {
    const block = await this.#inventoryBlockRepository.findById(id);
    if (!block) throw new NotFoundError(BLOCK_NOT_FOUND);
    // Authorize before saying anything about the block's state: an
    // outsider must not learn that it exists, let alone that it was
    // released.
    const { unit, listing } = await this.#loadUnitForCapability(
      principal,
      block.bookableUnitId,
      PARTNER_CAPABILITIES.MANAGE_MANUAL_BLOCKS,
      'inventory.manage_all',
    );
    if (block.releasedAt) {
      throw new ConflictError(
        'This block has already been released.',
        'ALREADY_RELEASED',
      );
    }

    await withTransaction(async (connection) => {
      // Claim the release first: a simultaneous release of the same block
      // waits on this row lock, then finds it released and restores nothing.
      const released = await this.#inventoryBlockRepository.release(
        id,
        principal.userId,
        connection,
      );
      if (!released) {
        throw new ConflictError(
          'This block has already been released.',
          'ALREADY_RELEASED',
        );
      }
      // Re-read under the lock: an edit that committed while this release
      // waited changed what the block actually holds.
      const current = await this.#inventoryBlockRepository.findById(
        id,
        connection,
      );
      await this.#restoreCapacityForRange(
        {
          bookableUnitId: unit.id,
          dateFrom: current.dateFrom,
          dateTo: current.dateTo,
          restoreAmount: current.quantity,
          sourceType: LEDGER_SOURCE_TYPES.MANUAL_BLOCK,
          sourceId: block.id,
          actorUserId: principal.userId,
          reason: 'Manual block released',
        },
        connection,
      );
      await this.#auditLogger.record(
        {
          actorId: principal.userId,
          action: 'inventory_block.released',
          targetType: 'inventory_block',
          targetId: id,
        },
        connection,
      );
    });

    await this.#eventBus.publish(
      createDomainEvent({
        eventType: EVENT_TYPES.INVENTORY_UNBLOCKED,
        actorId: principal.userId,
        resourceType: 'inventory_block',
        resourceId: id,
        payload: {
          bookableUnitId: unit.id,
          listingId: listing.id,
          partnerId: listing.partnerId,
        },
      }),
    );
  }

  async listManualBlocks(principal, listingId) {
    const listing = await this.#listingService.getListing(principal, listingId);
    await this.#assertPartnerCapability(
      principal,
      listing.partnerId,
      PARTNER_CAPABILITIES.VIEW_AVAILABILITY,
      'inventory.view_all',
    );
    const units =
      await this.#bookableUnitService.listUnitsForListing(listingId);
    return this.#inventoryBlockRepository.listForUnits(units.map((u) => u.id));
  }

  /**
   * A phone/walk-in/OTA reservation recorded by a human (spec §10). Keeps
   * required fields to the minimum that actually protects inventory —
   * unit + date range/slot + quantity — everything else (guest details,
   * external reference, notes) is optional, so a manager can secure the
   * inventory first and fill in details later or not at all.
   */
  async createExternalReservation(principal, input) {
    const {
      unitId,
      dateFrom,
      dateTo,
      quantity = 1,
      sourceCode,
      externalReference,
      guestName,
      guestPhone,
      guestEmail,
      notes,
    } = input;
    if (!EXTERNAL_RESERVATION_SOURCE_CODES.includes(sourceCode)) {
      throw new ValidationError('Unknown external reservation source code.', [
        { field: 'sourceCode', issue: 'UNKNOWN_SOURCE_CODE' },
      ]);
    }
    const { unit, listing } = await this.#loadUnitForCapability(
      principal,
      unitId,
      PARTNER_CAPABILITIES.MANAGE_EXTERNAL_RESERVATIONS,
      'inventory.manage_all',
    );

    const reservation = await withTransaction(async (connection) => {
      const created = await this.#externalReservationRepository.create(
        {
          bookableUnitId: unit.id,
          dateFrom,
          dateTo,
          quantity,
          sourceCode,
          externalReference,
          guestName,
          guestPhone,
          guestEmail,
          notes,
          createdBy: principal.userId,
        },
        connection,
      );
      await this.#consumeCapacityForRange(
        {
          bookableUnitId: unit.id,
          dateFrom,
          dateTo,
          quantity,
          sourceType: LEDGER_SOURCE_TYPES.EXTERNAL_RESERVATION,
          sourceId: created.id,
          actorUserId: principal.userId,
          reason: `External reservation: ${sourceCode}`,
        },
        connection,
      );
      await this.#auditLogger.record(
        {
          actorId: principal.userId,
          action: 'external_reservation.created',
          targetType: 'external_reservation',
          targetId: created.id,
          afterSnapshot: {
            unitId: unit.id,
            dateFrom,
            dateTo,
            quantity,
            sourceCode,
          },
        },
        connection,
      );
      return created;
    });

    await this.#eventBus.publish(
      createDomainEvent({
        eventType: EVENT_TYPES.EXTERNAL_RESERVATION_CREATED,
        actorId: principal.userId,
        resourceType: 'external_reservation',
        resourceId: reservation.id,
        payload: {
          bookableUnitId: unit.id,
          listingId: listing.id,
          partnerId: listing.partnerId,
          dateFrom,
          dateTo,
          quantity,
          sourceCode,
        },
      }),
    );
    return reservation;
  }

  /**
   * CSV import's confirm step (Phase 17 §21) — the frontend has already
   * parsed/previewed/validated rows client-side; this is the one point
   * where they're actually written, each row re-validated and applied
   * through the exact same capacity path `createExternalReservation`
   * uses (never a shortcut around `#consumeCapacityForRange`). Rows are
   * independent — one row's `AVAILABILITY_CONFLICT` doesn't roll back
   * the others, since a partner importing 50 historical bookings wants
   * to know exactly which ones failed, not lose the whole batch.
   * Idempotent within a batch and across re-uploads via `externalReference`
   * (a CSV-supplied stable id): a row whose `(unitId, externalReference)`
   * already exists as an active reservation is skipped, not duplicated.
   */
  async bulkCreateExternalReservations(
    principal,
    { unitId, sourceCode, rows },
  ) {
    if (!EXTERNAL_RESERVATION_SOURCE_CODES.includes(sourceCode)) {
      throw new ValidationError('Unknown external reservation source code.', [
        { field: 'sourceCode', issue: 'UNKNOWN_SOURCE_CODE' },
      ]);
    }
    const { unit, listing } = await this.#loadUnitForCapability(
      principal,
      unitId,
      PARTNER_CAPABILITIES.MANAGE_EXTERNAL_RESERVATIONS,
      'inventory.manage_all',
    );

    const results = [];
    for (const [index, row] of rows.entries()) {
      // eslint-disable-next-line no-await-in-loop -- rows are applied one at a time so a later row's failure never rolls back an earlier row's real capacity write.
      const result = await withTransaction(async (connection) => {
        if (row.externalReference) {
          const existing = await this.#externalReservationRepository
            .listActiveForUnit(
              unit.id,
              { from: row.dateFrom, to: row.dateTo },
              connection,
            )
            .then((rows_) =>
              rows_.find((r) => r.externalReference === row.externalReference),
            );
          if (existing) {
            return {
              index,
              status: 'SKIPPED_DUPLICATE',
              reservationId: existing.id,
            };
          }
        }
        const created = await this.#externalReservationRepository.create(
          {
            bookableUnitId: unit.id,
            dateFrom: row.dateFrom,
            dateTo: row.dateTo,
            quantity: row.quantity ?? 1,
            sourceCode,
            externalReference: row.externalReference,
            guestName: row.guestName,
            guestPhone: row.guestPhone,
            guestEmail: row.guestEmail,
            notes: row.notes,
            createdBy: principal.userId,
          },
          connection,
        );
        await this.#consumeCapacityForRange(
          {
            bookableUnitId: unit.id,
            dateFrom: row.dateFrom,
            dateTo: row.dateTo,
            quantity: row.quantity ?? 1,
            sourceType: LEDGER_SOURCE_TYPES.EXTERNAL_RESERVATION,
            sourceId: created.id,
            actorUserId: principal.userId,
            reason: `CSV import: ${sourceCode}`,
          },
          connection,
        );
        return { index, status: 'CREATED', reservationId: created.id };
      }).catch((err) => {
        // Outside the transaction: a row that does not fit is rolled back
        // whole, so it leaves neither a reservation nor part of its dates.
        if (!(err instanceof ConflictError)) throw err;
        return { index, status: 'FAILED', code: err.code, error: err.message };
      });
      results.push(result);
    }

    const createdCount = results.filter((r) => r.status === 'CREATED').length;
    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'external_reservation.bulk_imported',
      targetType: 'bookable_unit',
      targetId: unit.id,
      afterSnapshot: { rowCount: rows.length, createdCount },
    });
    if (createdCount > 0) {
      await this.#eventBus.publish(
        createDomainEvent({
          eventType: EVENT_TYPES.EXTERNAL_RESERVATION_CREATED,
          actorId: principal.userId,
          resourceType: 'bookable_unit',
          resourceId: unit.id,
          payload: {
            listingId: listing.id,
            partnerId: listing.partnerId,
            bulkImport: true,
            createdCount,
            rowCount: rows.length,
          },
        }),
      );
    }
    return results;
  }

  async cancelExternalReservation(principal, id) {
    const reservation = await this.#externalReservationRepository.findById(id);
    if (!reservation) throw new NotFoundError(EXTERNAL_RESERVATION_NOT_FOUND);
    // Authorize first — see `releaseManualBlock`.
    const { unit, listing } = await this.#loadUnitForCapability(
      principal,
      reservation.bookableUnitId,
      PARTNER_CAPABILITIES.MANAGE_EXTERNAL_RESERVATIONS,
      'inventory.manage_all',
    );
    if (reservation.cancelledAt) {
      throw new ConflictError(
        'This reservation is already cancelled.',
        'ALREADY_CANCELLED',
      );
    }

    await withTransaction(async (connection) => {
      // Claim the cancellation first (see `releaseManualBlock`).
      const cancelled = await this.#externalReservationRepository.cancel(
        id,
        connection,
      );
      if (!cancelled) {
        throw new ConflictError(
          'This reservation is already cancelled.',
          'ALREADY_CANCELLED',
        );
      }
      // Re-read under the lock (see `releaseManualBlock`): an in-place
      // update may have changed its dates or quantity meanwhile.
      const current = await this.#externalReservationRepository.findById(
        id,
        connection,
      );
      await this.#restoreCapacityForRange(
        {
          bookableUnitId: unit.id,
          dateFrom: current.dateFrom,
          dateTo: current.dateTo,
          restoreAmount: current.quantity,
          sourceType: LEDGER_SOURCE_TYPES.EXTERNAL_RESERVATION,
          sourceId: reservation.id,
          actorUserId: principal.userId,
          reason: 'External reservation cancelled',
        },
        connection,
      );
      await this.#auditLogger.record(
        {
          actorId: principal.userId,
          action: 'external_reservation.cancelled',
          targetType: 'external_reservation',
          targetId: id,
        },
        connection,
      );
    });

    await this.#eventBus.publish(
      createDomainEvent({
        eventType: EVENT_TYPES.EXTERNAL_RESERVATION_CANCELLED,
        actorId: principal.userId,
        resourceType: 'external_reservation',
        resourceId: id,
        payload: {
          bookableUnitId: unit.id,
          listingId: listing.id,
          partnerId: listing.partnerId,
        },
      }),
    );
  }

  async listExternalReservations(principal, listingId) {
    const listing = await this.#listingService.getListing(principal, listingId);
    await this.#assertPartnerCapability(
      principal,
      listing.partnerId,
      PARTNER_CAPABILITIES.VIEW_AVAILABILITY,
      'inventory.view_all',
    );
    const units =
      await this.#bookableUnitService.listUnitsForListing(listingId);
    return this.#externalReservationRepository.listForUnits(
      units.map((u) => u.id),
    );
  }

  // --- Phase 17: system-level (no `principal`) capacity application for
  // connector syncs. Trusted-caller-only (`InventoryConnectionService`),
  // never exposed as an HTTP route — the connection itself is what was
  // already authenticated/authorized when a partner created/configured
  // it; each individual synced event is not a fresh user request. ---

  /**
   * Applies one connector-synced external event as occupancy, idempotent
   * via `(connectionId, externalEventUid)` — returns the existing row
   * unchanged (`created: false`) if this exact event was already
   * imported, so a re-run of the same feed never double-consumes
   * capacity (Phase 17 §25).
   */
  async applySystemExternalReservation(
    {
      unitId,
      dateFrom,
      dateTo,
      quantity = 1,
      connectionId,
      externalEventUid,
      externalReference,
      notes,
    },
    connection,
  ) {
    const existing =
      await this.#externalReservationRepository.findByConnectionAndUid(
        connectionId,
        externalEventUid,
        connection,
      );
    if (existing) {
      const unchanged =
        existing.bookableUnitId === unitId &&
        existing.dateFrom === dateFrom &&
        existing.dateTo === dateTo &&
        existing.quantity === quantity;
      if (unchanged) return { reservation: existing, created: false };

      // Sprint D-1 (P0-4): the upstream event kept its UID but moved —
      // different dates, mapped unit, and/or quantity. Previously this
      // branch never ran at all (`if (existing) return ...` short-
      // circuited unconditionally), so a re-synced, moved/extended
      // upstream reservation left its OLD interval's nights consumed
      // forever while the NEW interval sold as if untouched. Restoring
      // the old interval before consuming the new one — both under the
      // same lock/ledger path every other capacity mutation uses, in the
      // caller's own transaction — means an unsafe new interval (e.g. it
      // now conflicts with a real Desavii booking) rolls the restore back
      // too, never leaving the reservation partially released.
      await this.#restoreCapacityForRange(
        {
          bookableUnitId: existing.bookableUnitId,
          dateFrom: existing.dateFrom,
          dateTo: existing.dateTo,
          restoreAmount: existing.quantity,
          sourceType: LEDGER_SOURCE_TYPES.CONNECTOR_SYNC,
          sourceId: existing.id,
          reason: `Connector sync: ${externalEventUid} (superseded by an updated sync)`,
        },
        connection,
      );
      await this.#consumeCapacityForRange(
        {
          bookableUnitId: unitId,
          dateFrom,
          dateTo,
          quantity,
          sourceType: LEDGER_SOURCE_TYPES.CONNECTOR_SYNC,
          sourceId: existing.id,
          reason: `Connector sync: ${externalEventUid} (updated)`,
        },
        connection,
      );
      const updated = await this.#externalReservationRepository.update(
        existing.id,
        { bookableUnitId: unitId, dateFrom, dateTo, quantity },
        connection,
      );
      return { reservation: updated, created: false, updated: true };
    }

    const created = await this.#externalReservationRepository.create(
      {
        bookableUnitId: unitId,
        dateFrom,
        dateTo,
        quantity,
        sourceCode: 'CONNECTOR',
        externalReference,
        notes,
        connectionId,
        externalEventUid,
        createdBy: null,
      },
      connection,
    );
    await this.#consumeCapacityForRange(
      {
        bookableUnitId: unitId,
        dateFrom,
        dateTo,
        quantity,
        sourceType: LEDGER_SOURCE_TYPES.CONNECTOR_SYNC,
        sourceId: created.id,
        reason: `Connector sync: ${externalEventUid}`,
      },
      connection,
    );
    return { reservation: created, created: true };
  }

  /** The connector-sync counterpart to `cancelExternalReservation` — releases capacity for an external event the source feed no longer reports. */
  async cancelSystemExternalReservation(reservationId, connection) {
    const reservation =
      await this.#externalReservationRepository.findById(reservationId);
    if (!reservation || reservation.cancelledAt) return;
    // Claim it first, so a Partner's cancel racing the sync restores once.
    const cancelled = await this.#externalReservationRepository.cancel(
      reservationId,
      connection,
    );
    if (!cancelled) return;
    const current = await this.#externalReservationRepository.findById(
      reservationId,
      connection,
    );
    await this.#restoreCapacityForRange(
      {
        bookableUnitId: current.bookableUnitId,
        dateFrom: current.dateFrom,
        dateTo: current.dateTo,
        restoreAmount: current.quantity,
        sourceType: LEDGER_SOURCE_TYPES.CONNECTOR_SYNC,
        sourceId: reservation.id,
        reason: 'Connector sync — event removed from source feed',
      },
      connection,
    );
  }

  /** The append-only "why is this unavailable" trail for one unit (Phase 17 §29). */
  /**
   * Phase 17 §Admin Inventory — the raw active-hold rows for one unit
   * overlapping a date span (id/dateFrom/dateTo/expiresAt/userId), the
   * same source `getAvailabilityBreakdown`'s `held` column already
   * counts but never lists individually. Same owner-or-`inventory.view_all`
   * gate as every other diagnostic read on this unit.
   */
  async listActiveHoldsForUnit(principal, unitId, { from, to }) {
    const { unit } = await this.#loadUnitForCapability(
      principal,
      unitId,
      PARTNER_CAPABILITIES.VIEW_AVAILABILITY,
      'inventory.view_all',
    );
    return this.#reservationHoldRepository.listActiveForUnit(unit.id, {
      from,
      to,
    });
  }

  async getInventoryLedger(principal, unitId, { from, to }) {
    const { unit } = await this.#loadUnitForCapability(
      principal,
      unitId,
      PARTNER_CAPABILITIES.VIEW_AVAILABILITY,
      'inventory.view_all',
    );
    return this.#inventoryLedgerRepository.listForUnit(unit.id, { from, to });
  }

  /**
   * Per-day capacity breakdown for one unit (Phase 17 §13's grid-cell
   * detail: total/confirmed/holds/external/manual/available). "Confirmed
   * TravelHub bookings" is deliberately computed as the REMAINDER
   * (`total - available - held - external - manual`) rather than by
   * querying `bookings`/`booking_items` directly — Availability may not
   * own a second Repository over another module's tables
   * (BACKEND_ARCHITECTURE.md §4), and `quantity_available` already nets
   * out every source exactly, so the remainder is exact by construction,
   * not an approximation.
   */
  async getAvailabilityBreakdown(principal, unitId, { from, to }) {
    const { unit } = await this.#loadUnitForCapability(
      principal,
      unitId,
      PARTNER_CAPABILITIES.VIEW_AVAILABILITY,
      'inventory.view_all',
    );
    const dates = enumerateDates(from, to);
    const [calendarRows, blockRows, externalRows, holds] = await Promise.all([
      this.#availabilityCalendarRepository.listForUnit(unit.id, { from, to }),
      this.#inventoryBlockRepository.listActiveForUnit(unit.id, { from, to }),
      this.#externalReservationRepository.listActiveForUnit(unit.id, {
        from,
        to,
      }),
      this.#reservationHoldRepository.listActiveForUnit(unit.id, { from, to }),
    ]);
    const availableByDate = Object.fromEntries(
      calendarRows.map((row) => [row.date, row.quantityAvailable]),
    );

    // A hold/block/external-reservation row's `dateFrom`/`dateTo` is the
    // guest-facing request range (e.g. "check-in Aug 10, check-out Aug
    // 12") — display-only. Which days actually had capacity decremented
    // is the checkout-exclusive-adjusted range for accommodation units
    // (see `accommodationDateSemantics.js`), the SAME range
    // `reserveCapacity`/`#consumeCapacityForRange` actually locked and
    // wrote to `availability_calendar`. Re-deriving it here keeps this
    // breakdown honest against `available` (read straight off that same
    // table) instead of re-counting the raw stored range.
    const overlapsConsumedRange = (row, date) => {
      const consumed = resolveConsumedRange(
        unit.bookableUnitTypeCode,
        row.dateFrom,
        row.dateTo,
      );
      return consumed.dateFrom <= date && consumed.dateTo >= date;
    };
    const sumOverlapping = (rows, date, quantityField = 'quantity') =>
      rows
        .filter((row) => overlapsConsumedRange(row, date))
        .reduce((sum, row) => sum + row[quantityField], 0);

    return dates.map((date) => {
      const total = unit.capacity;
      const available = availableByDate[date] ?? total;
      const manual = sumOverlapping(blockRows, date);
      const external = sumOverlapping(externalRows, date);
      const held = holds.filter((hold) =>
        overlapsConsumedRange(hold, date),
      ).length;
      const confirmed = Math.max(
        0,
        total - available - manual - external - held,
      );
      return { date, total, available, confirmed, held, external, manual };
    });
  }
}

export default AvailabilityService;
