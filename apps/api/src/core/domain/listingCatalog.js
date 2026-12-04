/**
 * Listing catalog rules — Phase B5 (docs/MENU_SERVICE_CATALOG_IMPLEMENTATION_PLAN.md).
 *
 * A listing that is not a restaurant may publish a catalog of offerings:
 * food and beverage items, optional services and equipment, and packages.
 * Every item is either display-only or display-with-optional-pre-order.
 * A restaurant's food stays in its own menu model (`restaurantPreorder.js`).
 *
 * Optional selections are requests: settled at the venue and subject to
 * partner confirmation, never part of a booking's charged total, never a
 * payment, never "confirmed" or "prepared" on their own.
 *
 * Pricing (server-authoritative; the client only sends ids and quantities):
 *
 *   line total = unit price × quantity × multiplier
 *
 *   basis                 quantity            multiplier
 *   PER_ITEM              1..max              1
 *   PER_BOOKING           1 (fixed)           1
 *   PER_PERSON            1 (fixed)           people on the booking item
 *   PER_NIGHT             1..max              nights of the stay
 *   PER_PERSON_PER_NIGHT  1 (fixed)           people × nights
 *   PER_DAY               1..max              rental days (inclusive calendar days)
 *
 * A basis that already counts people (or the whole booking) fixes the
 * quantity at 1, so people are never multiplied twice. Nights and days are
 * the booking's own charged dates (`resolveConsumedRange`): checkout-
 * exclusive nights for lodging, inclusive calendar days for a rental — the
 * same dates the base price is charged for.
 *
 * Domain layer (`core` may depend only on `core`) — no database access.
 */

import { Money } from './money.js';
import { resolveConsumedRange } from './accommodationDateSemantics.js';
import { enumerateDates } from './calendarExpansion.js';
import { isDepartureUnitType } from './departurePeopleCount.js';
import { BOOKING_MODES } from './hourlyStay.js';
import { isVehicleUnitType } from './rentalIntervalValidation.js';

export const OFFERING_TYPES = Object.freeze({
  FOOD_BEVERAGE: 'FOOD_BEVERAGE',
  SERVICE: 'SERVICE',
  PACKAGE: 'PACKAGE',
});

export const PRICING_BASES = Object.freeze({
  PER_ITEM: 'PER_ITEM',
  PER_BOOKING: 'PER_BOOKING',
  PER_PERSON: 'PER_PERSON',
  PER_NIGHT: 'PER_NIGHT',
  PER_PERSON_PER_NIGHT: 'PER_PERSON_PER_NIGHT',
  PER_DAY: 'PER_DAY',
});

/** Distinct items in one booking item's selection (technical request bound). */
export const MAX_CATALOG_SELECTION_LINES = 30;
/**
 * The TECHNICAL ceiling for the partner's own per-booking quantity limit
 * (`max_quantity_per_booking`, SMALLINT). The business limit is the
 * partner's configured value (default 1); this only bounds what may be
 * configured — large group bookings stay possible.
 */
export const MAX_CATALOG_QUANTITY = 500;
/** `booking_item_catalog_selections.multiplier` / `quantity` storage ceiling. */
export const MAX_SELECTION_FACTOR = 65535;

/** How optional selections are settled. Only one rule exists. */
export const CATALOG_SETTLEMENT = Object.freeze({
  PAY_AT_VENUE: 'PAY_AT_VENUE',
});

export const CATALOG_SELECTION_ISSUES = Object.freeze({
  UNAVAILABLE: 'EXTRA_UNAVAILABLE',
  QUANTITY_INVALID: 'EXTRA_QUANTITY_INVALID',
  NOT_APPLICABLE: 'EXTRA_NOT_APPLICABLE',
  GUEST_COUNT_REQUIRED: 'EXTRA_GUEST_COUNT_REQUIRED',
  CURRENCY_MISMATCH: 'EXTRA_CURRENCY_MISMATCH',
});

const STAY_BASES = [
  PRICING_BASES.PER_ITEM,
  PRICING_BASES.PER_BOOKING,
  PRICING_BASES.PER_PERSON,
  PRICING_BASES.PER_NIGHT,
  PRICING_BASES.PER_PERSON_PER_NIGHT,
];
const VISIT_BASES = [
  PRICING_BASES.PER_ITEM,
  PRICING_BASES.PER_BOOKING,
  PRICING_BASES.PER_PERSON,
];
const ALL_OFFERINGS = Object.values(OFFERING_TYPES);

/**
 * What each listing type may offer and how it may be priced. A restaurant
 * is absent on purpose: its offerings are its menu. A car rental offers no
 * food and has no guest count.
 */
export const CATALOG_APPLICABILITY = Object.freeze({
  HOTEL: { offeringTypes: ALL_OFFERINGS, pricingBases: STAY_BASES },
  PROPERTY: { offeringTypes: ALL_OFFERINGS, pricingBases: STAY_BASES },
  TOUR: { offeringTypes: ALL_OFFERINGS, pricingBases: VISIT_BASES },
  ATTRACTION: { offeringTypes: ALL_OFFERINGS, pricingBases: VISIT_BASES },
  CAR_RENTAL: {
    offeringTypes: [OFFERING_TYPES.SERVICE, OFFERING_TYPES.PACKAGE],
    pricingBases: [
      PRICING_BASES.PER_ITEM,
      PRICING_BASES.PER_BOOKING,
      PRICING_BASES.PER_DAY,
    ],
  },
});

export function getCatalogApplicability(listingTypeCode) {
  return CATALOG_APPLICABILITY[listingTypeCode] ?? null;
}

export function isOfferingTypeAllowed(listingTypeCode, offeringType) {
  return Boolean(
    getCatalogApplicability(listingTypeCode)?.offeringTypes.includes(
      offeringType,
    ),
  );
}

export function isPricingBasisAllowed(listingTypeCode, pricingBasis) {
  return Boolean(
    getCatalogApplicability(listingTypeCode)?.pricingBases.includes(
      pricingBasis,
    ),
  );
}

/** Food information (venue-declared markers) belongs to food only. */
export function acceptsDietaryMarkers(offeringType) {
  return offeringType === OFFERING_TYPES.FOOD_BEVERAGE;
}

/** Whether the basis fixes the quantity at one (it already counts people or the booking). */
export function isQuantityFixed(pricingBasis) {
  return (
    pricingBasis === PRICING_BASES.PER_BOOKING ||
    pricingBasis === PRICING_BASES.PER_PERSON ||
    pricingBasis === PRICING_BASES.PER_PERSON_PER_NIGHT
  );
}

/** The most one booking may request of an item. */
export function resolveMaxQuantity(item) {
  if (isQuantityFixed(item.pricingBasis)) return 1;
  return item.maxQuantityPerBooking ?? 1;
}

function chargedDateCount(bookableUnitTypeCode, dateFrom, dateTo) {
  const range = resolveConsumedRange(bookableUnitTypeCode, dateFrom, dateTo);
  return enumerateDates(range.dateFrom, range.dateTo).length;
}

/**
 * The people / nights / days factor a basis resolves to for one booking item.
 *
 * @param {string} pricingBasis
 * @param {{bookableUnitTypeCode: string, bookingMode: string, dateFrom: string, dateTo: string, heldQuantity: number, guestCount?: number|null}} context
 * @returns {{multiplier: number, issue: null} | {multiplier: null, issue: string}}
 */
export function resolveSelectionMultiplier(pricingBasis, context) {
  const isNightly =
    !isVehicleUnitType(context.bookableUnitTypeCode) &&
    !isDepartureUnitType(context.bookableUnitTypeCode) &&
    context.bookingMode !== BOOKING_MODES.HOURLY;
  const people = isDepartureUnitType(context.bookableUnitTypeCode)
    ? context.heldQuantity
    : (context.guestCount ?? null);
  const nights = isNightly
    ? chargedDateCount(
        context.bookableUnitTypeCode,
        context.dateFrom,
        context.dateTo,
      )
    : null;
  const notApplicable = {
    multiplier: null,
    issue: CATALOG_SELECTION_ISSUES.NOT_APPLICABLE,
  };
  const needsPeople = {
    multiplier: null,
    issue: CATALOG_SELECTION_ISSUES.GUEST_COUNT_REQUIRED,
  };

  switch (pricingBasis) {
    case PRICING_BASES.PER_ITEM:
    case PRICING_BASES.PER_BOOKING:
      return { multiplier: 1, issue: null };
    case PRICING_BASES.PER_PERSON:
      if (isVehicleUnitType(context.bookableUnitTypeCode)) return notApplicable;
      return people ? { multiplier: people, issue: null } : needsPeople;
    case PRICING_BASES.PER_NIGHT:
      return nights ? { multiplier: nights, issue: null } : notApplicable;
    case PRICING_BASES.PER_PERSON_PER_NIGHT:
      if (!nights) return notApplicable;
      return people
        ? { multiplier: people * nights, issue: null }
        : needsPeople;
    case PRICING_BASES.PER_DAY:
      return isVehicleUnitType(context.bookableUnitTypeCode)
        ? {
            multiplier: chargedDateCount(
              context.bookableUnitTypeCode,
              context.dateFrom,
              context.dateTo,
            ),
            issue: null,
          }
        : notApplicable;
    default:
      return notApplicable;
  }
}

/**
 * Prices the requested selections against the listing's current orderable
 * items (active, available, pre-orderable, priced, in an active section of
 * THIS listing). Every refusal names the item it concerns.
 *
 * @param {Array<{catalogItemId: number, quantity: number}>} selections
 * @param {Map<number, object>} orderableItems
 * @param {object} context `resolveSelectionMultiplier` context
 * @returns {{ issues: Array<{issue: string, catalogItemId?: number}>, lines: object[], subtotal: Money|null }}
 */
export function priceCatalogSelections(selections, orderableItems, context) {
  const issues = [];
  selections.forEach(({ catalogItemId, quantity }) => {
    const item = orderableItems.get(catalogItemId);
    if (!item) {
      issues.push({
        issue: CATALOG_SELECTION_ISSUES.UNAVAILABLE,
        catalogItemId,
      });
      return;
    }
    if (quantity < 1 || quantity > resolveMaxQuantity(item)) {
      issues.push({
        issue: CATALOG_SELECTION_ISSUES.QUANTITY_INVALID,
        catalogItemId,
      });
      return;
    }
    const { multiplier, issue } = resolveSelectionMultiplier(
      item.pricingBasis,
      context,
    );
    if (issue) issues.push({ issue, catalogItemId });
    else if (multiplier > MAX_SELECTION_FACTOR) {
      issues.push({
        issue: CATALOG_SELECTION_ISSUES.QUANTITY_INVALID,
        catalogItemId,
      });
    }
  });
  if (issues.length > 0) return { issues, lines: [], subtotal: null };

  const currencies = new Set(
    selections.map(
      ({ catalogItemId }) => orderableItems.get(catalogItemId).currencyCode,
    ),
  );
  if (currencies.size > 1) {
    return {
      issues: [{ issue: CATALOG_SELECTION_ISSUES.CURRENCY_MISMATCH }],
      lines: [],
      subtotal: null,
    };
  }
  const [currency] = currencies;
  const lines = selections.map(({ catalogItemId, quantity }, index) => {
    const item = orderableItems.get(catalogItemId);
    const { multiplier } = resolveSelectionMultiplier(
      item.pricingBasis,
      context,
    );
    const unitPrice = Money.fromDecimalString(item.priceAmount, currency);
    return {
      catalogItemId: item.id,
      offeringType: item.offeringType,
      title: item.title,
      sectionTitle: item.sectionTitle,
      languageCode: item.languageCode,
      pricingBasis: item.pricingBasis,
      quantity,
      multiplier,
      unitPrice,
      lineTotal: unitPrice.multiply(quantity * multiplier),
      sortOrder: index,
    };
  });
  const subtotal = lines.reduce(
    (sum, line) => sum.add(line.lineTotal),
    Money.zero(currency),
  );
  return { issues: [], lines, subtotal };
}

export default {
  OFFERING_TYPES,
  PRICING_BASES,
  MAX_CATALOG_SELECTION_LINES,
  MAX_CATALOG_QUANTITY,
  CATALOG_SETTLEMENT,
  CATALOG_SELECTION_ISSUES,
  CATALOG_APPLICABILITY,
  getCatalogApplicability,
  isOfferingTypeAllowed,
  isPricingBasisAllowed,
  acceptsDietaryMarkers,
  isQuantityFixed,
  resolveMaxQuantity,
  resolveSelectionMultiplier,
  priceCatalogSelections,
};
