/**
 * Phase B5 — listing catalog pricing rules (core/domain/listingCatalog.js).
 * Every pricing basis's exact multiplier, the fixed-quantity rule that
 * prevents double multiplication, the partner limit, the storage ceiling,
 * and every refusal.
 */

import { describe, test, expect } from '@jest/globals';
import {
  CATALOG_APPLICABILITY,
  CATALOG_SELECTION_ISSUES,
  MAX_CATALOG_QUANTITY,
  MAX_SELECTION_FACTOR,
  OFFERING_TYPES,
  PRICING_BASES,
  isOfferingTypeAllowed,
  isPricingBasisAllowed,
  isQuantityFixed,
  priceCatalogSelections,
  resolveMaxQuantity,
  resolveSelectionMultiplier,
} from '../../../../src/core/domain/listingCatalog.js';

const STAY = {
  bookableUnitTypeCode: 'HOTEL_ROOM',
  bookingMode: 'NIGHTLY',
  dateFrom: '2027-03-10',
  dateTo: '2027-03-13', // checkout-exclusive: 3 nights
  heldQuantity: 1,
  guestCount: 2,
};
const RENTAL = {
  bookableUnitTypeCode: 'VEHICLE',
  bookingMode: null,
  dateFrom: '2027-03-10',
  dateTo: '2027-03-13', // inclusive calendar days: 4
  heldQuantity: 1,
  guestCount: null,
};
const DEPARTURE = {
  bookableUnitTypeCode: 'TOUR_DEPARTURE',
  bookingMode: null,
  dateFrom: '2027-03-10',
  dateTo: '2027-03-10',
  heldQuantity: 6, // the seats ARE the people
  guestCount: 6,
};

function item(overrides = {}) {
  return {
    id: 1,
    offeringType: OFFERING_TYPES.SERVICE,
    title: 'Airport transfer',
    sectionTitle: 'Services',
    languageCode: 'en',
    pricingBasis: PRICING_BASES.PER_ITEM,
    maxQuantityPerBooking: 3,
    priceAmount: '5000.00',
    currencyCode: 'AMD',
    ...overrides,
  };
}

describe('applicability matrix', () => {
  test('a restaurant has no catalog (its menu is its catalog)', () => {
    expect(CATALOG_APPLICABILITY.RESTAURANT).toBeUndefined();
    expect(isOfferingTypeAllowed('RESTAURANT', OFFERING_TYPES.SERVICE)).toBe(
      false,
    );
  });

  test('food and drinks apply to stays, tours and attractions, never to a car rental', () => {
    ['HOTEL', 'PROPERTY', 'TOUR', 'ATTRACTION'].forEach((type) =>
      expect(isOfferingTypeAllowed(type, OFFERING_TYPES.FOOD_BEVERAGE)).toBe(
        true,
      ),
    );
    expect(
      isOfferingTypeAllowed('CAR_RENTAL', OFFERING_TYPES.FOOD_BEVERAGE),
    ).toBe(false);
  });

  test('per-night bases belong to stays; per-day to rentals; per-person never to rentals', () => {
    expect(isPricingBasisAllowed('HOTEL', PRICING_BASES.PER_NIGHT)).toBe(true);
    expect(isPricingBasisAllowed('TOUR', PRICING_BASES.PER_NIGHT)).toBe(false);
    expect(isPricingBasisAllowed('CAR_RENTAL', PRICING_BASES.PER_DAY)).toBe(
      true,
    );
    expect(isPricingBasisAllowed('HOTEL', PRICING_BASES.PER_DAY)).toBe(false);
    expect(isPricingBasisAllowed('CAR_RENTAL', PRICING_BASES.PER_PERSON)).toBe(
      false,
    );
  });
});

describe('resolveSelectionMultiplier — the exact factor per basis', () => {
  test.each([
    [PRICING_BASES.PER_ITEM, STAY, 1],
    [PRICING_BASES.PER_BOOKING, STAY, 1],
    [PRICING_BASES.PER_PERSON, STAY, 2],
    [PRICING_BASES.PER_NIGHT, STAY, 3],
    [PRICING_BASES.PER_PERSON_PER_NIGHT, STAY, 6],
    [PRICING_BASES.PER_DAY, RENTAL, 4],
    [PRICING_BASES.PER_PERSON, DEPARTURE, 6],
  ])('%s → %i', (basis, context, expected) => {
    expect(resolveSelectionMultiplier(basis, context)).toEqual({
      multiplier: expected,
      issue: null,
    });
  });

  test('a one-day rental is one calendar day (inclusive rule)', () => {
    expect(
      resolveSelectionMultiplier(PRICING_BASES.PER_DAY, {
        ...RENTAL,
        dateTo: RENTAL.dateFrom,
      }).multiplier,
    ).toBe(1);
  });

  test('per-night does not apply to an hourly stay, a departure or a rental', () => {
    const notApplicable = CATALOG_SELECTION_ISSUES.NOT_APPLICABLE;
    expect(
      resolveSelectionMultiplier(PRICING_BASES.PER_NIGHT, {
        ...STAY,
        bookingMode: 'HOURLY',
        dateTo: STAY.dateFrom,
      }).issue,
    ).toBe(notApplicable);
    expect(
      resolveSelectionMultiplier(PRICING_BASES.PER_NIGHT, DEPARTURE).issue,
    ).toBe(notApplicable);
    expect(
      resolveSelectionMultiplier(PRICING_BASES.PER_NIGHT, RENTAL).issue,
    ).toBe(notApplicable);
  });

  test('per-day applies only to a rental', () => {
    expect(resolveSelectionMultiplier(PRICING_BASES.PER_DAY, STAY).issue).toBe(
      CATALOG_SELECTION_ISSUES.NOT_APPLICABLE,
    );
  });

  test('a per-person basis on a stay without a guest count is refused, never assumed', () => {
    const noGuests = { ...STAY, guestCount: null };
    expect(
      resolveSelectionMultiplier(PRICING_BASES.PER_PERSON, noGuests).issue,
    ).toBe(CATALOG_SELECTION_ISSUES.GUEST_COUNT_REQUIRED);
    expect(
      resolveSelectionMultiplier(PRICING_BASES.PER_PERSON_PER_NIGHT, noGuests)
        .issue,
    ).toBe(CATALOG_SELECTION_ISSUES.GUEST_COUNT_REQUIRED);
  });
});

describe('quantity rules', () => {
  test('bases that already count people or the booking fix the quantity at 1', () => {
    [
      PRICING_BASES.PER_BOOKING,
      PRICING_BASES.PER_PERSON,
      PRICING_BASES.PER_PERSON_PER_NIGHT,
    ].forEach((basis) => {
      expect(isQuantityFixed(basis)).toBe(true);
      expect(
        resolveMaxQuantity({ pricingBasis: basis, maxQuantityPerBooking: 9 }),
      ).toBe(1);
    });
  });

  test('countable bases use the partner limit (default 1)', () => {
    expect(
      resolveMaxQuantity({
        pricingBasis: PRICING_BASES.PER_ITEM,
        maxQuantityPerBooking: 40,
      }),
    ).toBe(40);
    expect(
      resolveMaxQuantity({
        pricingBasis: PRICING_BASES.PER_DAY,
        maxQuantityPerBooking: null,
      }),
    ).toBe(1);
  });

  test('the technical ceiling leaves room for large groups', () => {
    expect(MAX_CATALOG_QUANTITY).toBeGreaterThanOrEqual(100);
  });
});

describe('priceCatalogSelections', () => {
  test('prices every basis exactly: unit × quantity × multiplier, one subtotal', () => {
    const items = new Map([
      [1, item({ id: 1, maxQuantityPerBooking: 3 })],
      [
        2,
        item({
          id: 2,
          pricingBasis: PRICING_BASES.PER_PERSON_PER_NIGHT,
          priceAmount: '4000.00',
          maxQuantityPerBooking: null,
        }),
      ],
      [
        3,
        item({
          id: 3,
          pricingBasis: PRICING_BASES.PER_NIGHT,
          priceAmount: '1500.50',
          maxQuantityPerBooking: 2,
        }),
      ],
    ]);
    const priced = priceCatalogSelections(
      [
        { catalogItemId: 1, quantity: 2 },
        { catalogItemId: 2, quantity: 1 },
        { catalogItemId: 3, quantity: 2 },
      ],
      items,
      STAY,
    );
    expect(priced.issues).toEqual([]);
    expect(
      priced.lines.map((line) => line.lineTotal.toDecimalString()),
    ).toEqual(['10000.00', '24000.00', '9003.00']);
    expect(priced.lines.map((line) => line.multiplier)).toEqual([1, 6, 3]);
    expect(priced.subtotal.toDecimalString()).toBe('43003.00');
    expect(priced.subtotal.currency).toBe('AMD');
  });

  test('an explicit 0 price is free and still a real line', () => {
    const priced = priceCatalogSelections(
      [{ catalogItemId: 1, quantity: 1 }],
      new Map([[1, item({ priceAmount: '0.00' })]]),
      STAY,
    );
    expect(priced.subtotal.toDecimalString()).toBe('0.00');
    expect(priced.lines).toHaveLength(1);
  });

  test('names every item that is not orderable (display-only, hidden, foreign)', () => {
    const priced = priceCatalogSelections(
      [
        { catalogItemId: 1, quantity: 1 },
        { catalogItemId: 99, quantity: 1 },
      ],
      new Map([[1, item()]]),
      STAY,
    );
    expect(priced.issues).toEqual([
      { issue: CATALOG_SELECTION_ISSUES.UNAVAILABLE, catalogItemId: 99 },
    ]);
    expect(priced.subtotal).toBeNull();
  });

  test('refuses a quantity over the partner limit, and quantity > 1 on a fixed basis', () => {
    const priced = priceCatalogSelections(
      [
        { catalogItemId: 1, quantity: 4 },
        { catalogItemId: 2, quantity: 2 },
      ],
      new Map([
        [1, item({ id: 1, maxQuantityPerBooking: 3 })],
        [2, item({ id: 2, pricingBasis: PRICING_BASES.PER_PERSON })],
      ]),
      STAY,
    );
    expect(priced.issues).toEqual([
      { issue: CATALOG_SELECTION_ISSUES.QUANTITY_INVALID, catalogItemId: 1 },
      { issue: CATALOG_SELECTION_ISSUES.QUANTITY_INVALID, catalogItemId: 2 },
    ]);
  });

  test('refuses a multiplier beyond its storage ceiling', () => {
    const huge = {
      ...STAY,
      guestCount: MAX_SELECTION_FACTOR,
      dateTo: '2027-03-12',
    };
    const priced = priceCatalogSelections(
      [{ catalogItemId: 1, quantity: 1 }],
      new Map([
        [1, item({ pricingBasis: PRICING_BASES.PER_PERSON_PER_NIGHT })],
      ]),
      huge,
    );
    expect(priced.issues[0].issue).toBe(
      CATALOG_SELECTION_ISSUES.QUANTITY_INVALID,
    );
  });

  test('never combines two currencies into one subtotal', () => {
    const priced = priceCatalogSelections(
      [
        { catalogItemId: 1, quantity: 1 },
        { catalogItemId: 2, quantity: 1 },
      ],
      new Map([
        [1, item({ id: 1 })],
        [2, item({ id: 2, currencyCode: 'USD', priceAmount: '20.00' })],
      ]),
      STAY,
    );
    expect(priced.issues).toEqual([
      { issue: CATALOG_SELECTION_ISSUES.CURRENCY_MISMATCH },
    ]);
    expect(priced.subtotal).toBeNull();
  });

  test('refuses a basis that does not apply to the booked item', () => {
    const priced = priceCatalogSelections(
      [{ catalogItemId: 1, quantity: 1 }],
      new Map([[1, item({ pricingBasis: PRICING_BASES.PER_DAY })]]),
      STAY,
    );
    expect(priced.issues[0].issue).toBe(
      CATALOG_SELECTION_ISSUES.NOT_APPLICABLE,
    );
  });
});
