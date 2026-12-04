import { describe, test, expect } from 'vitest';
import {
  buildExtrasSelection,
  clampExtraQuantity,
  formatExtraLineDetail,
  groupCatalogSections,
  maxExtraQuantity,
  resolveExtrasContext,
  resolveMultiplier,
  resolveRequestableSections,
  toExtrasPayload,
  toOfferingSection,
} from './listingCatalog.js';
import { BOOKING_FLOWS } from './bookingFlows.js';

const item = (overrides = {}) => ({
  id: 1,
  title: 'Airport transfer',
  description: null,
  price_amount: '5000.00',
  price_currency_code: 'AMD',
  pricing_basis: 'PER_ITEM',
  is_preorderable: true,
  is_available: true,
  max_quantity_per_booking: 3,
  dietary_markers: [],
  ...overrides,
});

describe('resolveExtrasContext — the server’s exact semantics', () => {
  test('a stay counts checkout-exclusive nights and its guests', () => {
    expect(
      resolveExtrasContext({
        flow: BOOKING_FLOWS.STAY,
        isHourly: false,
        dateRange: { start: '2027-03-10', end: '2027-03-13' },
        quantity: 1,
        guestCount: 2,
      }),
    ).toEqual({ people: 2, nights: 3, days: null });
  });

  test('a rental counts inclusive calendar days and no people', () => {
    expect(
      resolveExtrasContext({
        flow: BOOKING_FLOWS.VEHICLE,
        isHourly: false,
        dateRange: { start: '2027-03-10', end: '2027-03-13' },
        quantity: 1,
        guestCount: null,
      }),
    ).toEqual({ people: null, nights: null, days: 4 });
  });

  test('a departure’s people are its held places; an hourly stay has no nights', () => {
    expect(
      resolveExtrasContext({
        flow: BOOKING_FLOWS.DEPARTURE,
        isHourly: false,
        dateRange: { start: '2027-03-10', end: '2027-03-10' },
        quantity: 6,
        guestCount: 1,
      }).people,
    ).toBe(6);
    expect(
      resolveExtrasContext({
        flow: BOOKING_FLOWS.STAY,
        isHourly: true,
        dateRange: { start: '2027-03-10', end: '2027-03-10' },
        quantity: 1,
        guestCount: 2,
      }).nights,
    ).toBeNull();
  });
});

describe('resolveMultiplier', () => {
  const context = { people: 2, nights: 3, days: 4 };
  test.each([
    ['PER_ITEM', 1],
    ['PER_BOOKING', 1],
    ['PER_PERSON', 2],
    ['PER_NIGHT', 3],
    ['PER_PERSON_PER_NIGHT', 6],
    ['PER_DAY', 4],
  ])('%s → %i', (basis, expected) => {
    expect(resolveMultiplier(basis, context)).toBe(expected);
  });

  test('is unknown (null) until the booking provides the factor', () => {
    expect(
      resolveMultiplier('PER_NIGHT', { people: 2, nights: null, days: null }),
    ).toBeNull();
  });
});

describe('quantities', () => {
  test('a basis that already counts people or the booking is add/remove only', () => {
    expect(maxExtraQuantity(item({ pricing_basis: 'PER_PERSON' }))).toBe(1);
    expect(
      clampExtraQuantity(item({ pricing_basis: 'PER_BOOKING' }), {}, 5),
    ).toBe(1);
  });

  test('a countable item is kept within 0..the partner limit', () => {
    expect(clampExtraQuantity(item(), {}, 7)).toBe(3);
    expect(clampExtraQuantity(item(), {}, -2)).toBe(0);
  });
});

describe('buildExtrasSelection', () => {
  const context = { people: 2, nights: 3, days: null };
  const sections = [
    {
      id: 1,
      title: 'Services',
      items: [
        item({ id: 1 }),
        item({
          id: 2,
          title: 'Breakfast',
          price_amount: '4000.00',
          pricing_basis: 'PER_PERSON_PER_NIGHT',
        }),
      ],
    },
  ];

  test('prices unit × quantity × multiplier into one subtotal', () => {
    const selection = buildExtrasSelection(sections, { 1: 2, 2: 1 }, context);
    expect(selection.lines.map((line) => line.lineTotalAmount)).toEqual([
      '10000.00',
      '24000.00',
    ]);
    expect(selection.subtotalAmount).toBe('34000.00');
    expect(selection.currency).toBe('AMD');
    expect(toExtrasPayload(selection)).toEqual({
      extraSelections: [
        { catalogItemId: 1, quantity: 2 },
        { catalogItemId: 2, quantity: 1 },
      ],
      expectedExtrasSubtotalAmount: '34000.00',
      expectedExtrasCurrency: 'AMD',
    });
  });

  test('never combines two currencies into one subtotal', () => {
    const mixed = [
      {
        id: 1,
        title: 'S',
        items: [
          item({ id: 1 }),
          item({ id: 3, price_amount: '20.00', price_currency_code: 'USD' }),
        ],
      },
    ];
    const selection = buildExtrasSelection(mixed, { 1: 1, 3: 1 }, context);
    expect(selection.subtotalAmount).toBeNull();
    expect(toExtrasPayload(selection)).toEqual({});
  });
});

describe('requestable vs display-only', () => {
  test('display-only, paused and not-yet-applicable items are never requestable', () => {
    const sections = [
      {
        id: 1,
        title: 'S',
        offering_type: 'SERVICE',
        items: [
          item({ id: 1 }),
          item({ id: 2, is_preorderable: false }),
          item({ id: 3, is_available: false }),
          item({ id: 4, pricing_basis: 'PER_NIGHT' }),
        ],
      },
    ];
    const requestable = resolveRequestableSections(sections, {
      people: 1,
      nights: null,
      days: null,
    });
    expect(requestable[0].items.map((entry) => entry.id)).toEqual([1]);
  });
});

describe('presentation helpers', () => {
  test('groups sections into the page section of their offering type', () => {
    const groups = groupCatalogSections([
      { id: 1, offering_type: 'FOOD_BEVERAGE', items: [item()] },
      { id: 2, offering_type: 'PACKAGE', items: [item()] },
      { id: 3, offering_type: 'SERVICE', items: [] },
    ]);
    expect(groups.dining.map((s) => s.id)).toEqual([1]);
    expect(groups.packages.map((s) => s.id)).toEqual([2]);
    expect(groups.services).toEqual([]);
  });

  test('keeps the language the text was served in (truthful fallback)', () => {
    const section = toOfferingSection({
      id: 1,
      title: 'Breakfast',
      title_language_code: 'en',
      offering_type: 'FOOD_BEVERAGE',
      items: [{ ...item(), content_language_code: 'en' }],
    });
    expect(section.titleLanguage).toBe('en');
    expect(section.items[0].contentLanguage).toBe('en');
  });

  test('explains how a line was counted, and nothing for a plain item', () => {
    const t = (key, values) => `${key}|${JSON.stringify(values ?? {})}`;
    expect(
      formatExtraLineDetail(t, { pricingBasis: 'PER_ITEM', multiplier: 1 }),
    ).toBeUndefined();
    expect(
      formatExtraLineDetail(t, { pricingBasis: 'PER_NIGHT', multiplier: 3 }),
    ).toContain('"multiplier":3');
  });
});
