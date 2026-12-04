/**
 * Phase B5 — the listing catalog's client-side rules, mirroring the API's
 * `core/domain/listingCatalog.js` (the server stays authoritative and
 * re-prices everything at booking).
 *
 *   line total = unit price × quantity × multiplier
 *
 *   PER_ITEM              quantity 1..max   × 1
 *   PER_BOOKING           quantity 1        × 1
 *   PER_PERSON            quantity 1        × people
 *   PER_NIGHT             quantity 1..max   × nights
 *   PER_PERSON_PER_NIGHT  quantity 1        × people × nights
 *   PER_DAY               quantity 1..max   × rental days (inclusive)
 */

import { MAX_PREORDER_LINES, toDecimal, toMinor } from './menuPreorder.js';
import { computeStayLength } from './bookingRuleWindow.js';
import { BOOKING_FLOWS } from './bookingFlows.js';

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

/** The Listing Detail page section each offering type is shown in. */
export const OFFERING_PAGE_SECTIONS = Object.freeze({
  [OFFERING_TYPES.FOOD_BEVERAGE]: 'dining',
  [OFFERING_TYPES.SERVICE]: 'services',
  [OFFERING_TYPES.PACKAGE]: 'packages',
});

/** Distinct selections in one booking item (mirrors the API's bound). */
export const MAX_EXTRA_LINES = MAX_PREORDER_LINES;

export function isQuantityFixed(pricingBasis) {
  return (
    pricingBasis === PRICING_BASES.PER_BOOKING ||
    pricingBasis === PRICING_BASES.PER_PERSON ||
    pricingBasis === PRICING_BASES.PER_PERSON_PER_NIGHT
  );
}

/** Catalog sections grouped by the page section that shows them. */
export function groupCatalogSections(sections = []) {
  const groups = { dining: [], services: [], packages: [] };
  (sections ?? []).forEach((section) => {
    const pageSection = OFFERING_PAGE_SECTIONS[section.offering_type];
    if (pageSection && section.items.length > 0) {
      groups[pageSection].push(section);
    }
  });
  return groups;
}

/**
 * The people / nights / days factor of a basis for the booking being
 * prepared — `null` when it cannot be known yet or does not apply.
 *
 * @param {string} basis
 * @param {{ people: number|null, nights: number|null, days: number|null }} context
 */
export function resolveMultiplier(basis, { people, nights, days }) {
  switch (basis) {
    case PRICING_BASES.PER_ITEM:
    case PRICING_BASES.PER_BOOKING:
      return 1;
    case PRICING_BASES.PER_PERSON:
      return people || null;
    case PRICING_BASES.PER_NIGHT:
      return nights || null;
    case PRICING_BASES.PER_PERSON_PER_NIGHT:
      return people && nights ? people * nights : null;
    case PRICING_BASES.PER_DAY:
      return days || null;
    default:
      return null;
  }
}

/** A catalog section (`GET /listings/:id/catalog`) as the shared presentation shape. */
export function toOfferingSection(section) {
  return {
    id: section.id,
    title: section.title,
    titleLanguage: section.title_language_code ?? undefined,
    items: section.items.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      contentLanguage: item.content_language_code ?? undefined,
      priceAmount: item.price_amount,
      currency: item.price_currency_code,
      pricingBasis: item.pricing_basis,
      mediaUrl: item.media_url ?? undefined,
      thumbnailUrl: item.media_thumbnail_url ?? undefined,
      dietaryMarkers: item.dietary_markers ?? [],
      isAvailable: item.is_available,
      isPreorderable: item.is_preorderable,
    })),
  };
}

/** A restaurant menu section (`GET /listings/:id/menu`) as the same shape. */
export function toMenuOfferingSection(section) {
  return {
    id: section.id,
    title: section.title,
    items: section.items.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      priceAmount: item.price_amount,
      currency: item.price_currency_code,
      mediaUrl: item.media_url ?? undefined,
      thumbnailUrl: item.media_thumbnail_url ?? undefined,
      dietaryMarkers: item.dietary_markers ?? [],
    })),
  };
}

/**
 * The people / nights / days of the booking being prepared, with the
 * server's exact semantics (`computeStayLength`): checkout-exclusive nights
 * for a stay, inclusive calendar days for a rental, the held places for a
 * departure. A value that does not apply (or is not chosen yet) is null.
 */
export function resolveExtrasContext({
  flow,
  isHourly,
  dateRange,
  quantity,
  guestCount,
}) {
  const hasRange = Boolean(dateRange?.start && dateRange?.end);
  const isStay = flow === BOOKING_FLOWS.STAY && !isHourly;
  return {
    people: flow === BOOKING_FLOWS.DEPARTURE ? quantity : (guestCount ?? null),
    nights:
      isStay && hasRange
        ? computeStayLength('nights', dateRange.start, dateRange.end) || null
        : null,
    days:
      flow === BOOKING_FLOWS.VEHICLE && hasRange
        ? computeStayLength('days', dateRange.start, dateRange.end)
        : null,
  };
}

/** The highest quantity of one item a guest may request. */
export function maxExtraQuantity(item) {
  if (isQuantityFixed(item.pricing_basis)) return 1;
  return item.max_quantity_per_booking ?? 1;
}

/** An item's quantity after a change, kept within 0..max and the line cap. */
export function clampExtraQuantity(item, quantities, nextQuantity) {
  const wanted = Math.max(
    0,
    Math.min(maxExtraQuantity(item), Math.trunc(Number(nextQuantity) || 0)),
  );
  const isNewLine = !(quantities[item.id] > 0) && wanted > 0;
  const lineCount = Object.values(quantities).filter((q) => q > 0).length;
  if (isNewLine && lineCount >= MAX_EXTRA_LINES)
    return quantities[item.id] ?? 0;
  return wanted;
}

/**
 * The guest's chosen extras as priced lines and one subtotal — the estimate
 * the guest accepts; the server re-prices everything. A mix of currencies
 * has no single subtotal (`subtotalAmount: null`), like the server.
 */
export function buildExtrasSelection(sections, quantities, context) {
  const lines = [];
  sections.forEach((section) => {
    section.items.forEach((item) => {
      const quantity = quantities[item.id] ?? 0;
      const multiplier = resolveMultiplier(item.pricing_basis, context);
      if (quantity <= 0 || multiplier === null) return;
      const unitMinor = toMinor(item.price_amount);
      lines.push({
        catalogItemId: item.id,
        title: item.title,
        sectionTitle: section.title,
        pricingBasis: item.pricing_basis,
        quantity,
        multiplier,
        unitPriceAmount: toDecimal(unitMinor),
        lineTotalAmount: toDecimal(unitMinor * quantity * multiplier),
        currency: item.price_currency_code,
        minor: unitMinor * quantity * multiplier,
      });
    });
  });
  const priced = lines.map(({ minor, ...line }) => line);
  const currency = lines[0]?.currency ?? null;
  if (lines.length === 0 || lines.some((line) => line.currency !== currency)) {
    return { lines: priced, subtotalAmount: null, currency: null };
  }
  return {
    lines: priced,
    subtotalAmount: toDecimal(lines.reduce((sum, line) => sum + line.minor, 0)),
    currency,
  };
}

/**
 * How a line's amount was counted, for every summary of extras (panel,
 * checkout, booking details): "per night × 3", or nothing for a plain item.
 */
export function formatExtraLineDetail(t, { pricingBasis, multiplier }) {
  if (!pricingBasis || pricingBasis === PRICING_BASES.PER_ITEM)
    return undefined;
  return t('pages.listingDetail.reservation.extras.lineDetail', {
    basis: t(`pages.listingDetail.catalog.basis.${pricingBasis}`),
    multiplier,
  });
}

/** The request body's extras fields for one booking item. */
export function toExtrasPayload(selection) {
  if (!selection?.subtotalAmount || selection.lines.length === 0) return {};
  return {
    extraSelections: selection.lines.map((line) => ({
      catalogItemId: line.catalogItemId,
      quantity: line.quantity,
    })),
    expectedExtrasSubtotalAmount: selection.subtotalAmount,
    expectedExtrasCurrency: selection.currency,
  };
}

/** Every item a guest may request with this booking, by section. */
export function resolveRequestableSections(sections, context) {
  return (sections ?? [])
    .map((section) => ({
      id: section.id,
      title: section.title,
      offeringType: section.offering_type,
      items: section.items.filter(
        (item) =>
          item.is_preorderable &&
          item.is_available &&
          item.price_amount !== null &&
          resolveMultiplier(item.pricing_basis, context) !== null,
      ),
    }))
    .filter((section) => section.items.length > 0);
}
