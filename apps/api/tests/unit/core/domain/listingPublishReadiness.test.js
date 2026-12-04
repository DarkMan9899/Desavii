import { describe, test, expect } from '@jest/globals';
import {
  evaluateListingReadiness,
  READINESS_SECTIONS,
} from '../../../../src/core/domain/listingPublishReadiness.js';

const LODGING_POLICIES = [
  { code: 'cancellation_policy', isRequired: true },
  { code: 'check_in_time', isRequired: true },
  { code: 'check_out_time', isRequired: true },
  { code: 'house_rules', isRequired: false },
];

/** A complete, submittable apartment in the repository's domain shape. */
function completeListing(overrides = {}) {
  return {
    expiresAt: null,
    translations: [{ languageCode: 'en', title: 'Loft', description: 'x' }],
    media: [{ mediaTypeCode: 'IMAGE', moderationStatusCode: 'PENDING' }],
    location: { latitude: 40.18, longitude: 44.51, cityId: 1 },
    attributeValues: [],
    policyValues: [
      { code: 'cancellation_policy' },
      { code: 'check_in_time' },
      { code: 'check_out_time' },
    ],
    pricing: {
      pricingModelCode: 'PER_NIGHT',
      amount: 100,
      currencyCode: 'AMD',
      isModelSupported: true,
    },
    highlights: [],
    faqs: [],
    ...overrides,
  };
}

const READY_CONTEXT = {
  attributeDefinitions: [],
  policyDefinitions: LODGING_POLICIES,
  hasBookableUnit: true,
};

const fields = (result) => result.issues.map((issue) => issue.field);

describe('evaluateListingReadiness', () => {
  test('a complete listing is ready, at 100% of its applicable required rules', () => {
    const result = evaluateListingReadiness(completeListing(), READY_CONTEXT);
    expect(result.isReady).toBe(true);
    expect(result.issues).toEqual([]);
    // translation, image, coordinates, city, 3 policies, unit, pricing model
    expect(result.requiredTotal).toBe(9);
    expect(result.requiredPassed).toBe(9);
    expect(result.percentComplete).toBe(100);
    expect(result.sections).toEqual([
      { section: 'basicInfo', requiredTotal: 1, requiredPassed: 1 },
      { section: 'location', requiredTotal: 2, requiredPassed: 2 },
      { section: 'media', requiredTotal: 1, requiredPassed: 1 },
      { section: 'booking', requiredTotal: 2, requiredPassed: 2 },
      { section: 'policies', requiredTotal: 3, requiredPassed: 3 },
    ]);
  });

  test('optional suggestions never block and never lower the percentage', () => {
    const result = evaluateListingReadiness(completeListing(), READY_CONTEXT);
    expect(result.recommendations.map((item) => item.code)).toEqual([
      'EXPAND_DESCRIPTION',
      'ADD_MORE_PHOTOS',
      'ADD_HIGHLIGHTS',
      'ADD_FAQS',
    ]);
    expect(result.recommendations.every((item) => !item.blocking)).toBe(true);
    expect(result.percentComplete).toBe(100);
  });

  test('every issue carries the structured contract', () => {
    const result = evaluateListingReadiness(
      completeListing({ policyValues: [] }),
      READY_CONTEXT,
    );
    expect(result.issues[0]).toEqual({
      field: 'policyValues.cancellation_policy',
      issue: 'REQUIRED_POLICY_MISSING',
      section: READINESS_SECTIONS.POLICIES,
      severity: 'blocking',
      blocking: true,
      params: { code: 'cancellation_policy' },
    });
  });

  test('a missing longitude alone blocks (the pre-A1 completeness read missed this)', () => {
    const result = evaluateListingReadiness(
      completeListing({
        location: { latitude: 40.18, longitude: null, cityId: 1 },
      }),
      READY_CONTEXT,
    );
    expect(fields(result)).toEqual(['location']);
  });

  test('a missing city is its own issue, separate from coordinates', () => {
    const result = evaluateListingReadiness(
      completeListing({
        location: { latitude: 40.18, longitude: 44.51, cityId: null },
      }),
      READY_CONTEXT,
    );
    expect(fields(result)).toEqual(['location.cityId']);
  });

  test('only a rejected image does not count; video never counts', () => {
    const rejectedOnly = evaluateListingReadiness(
      completeListing({
        media: [
          { mediaTypeCode: 'IMAGE', moderationStatusCode: 'REJECTED' },
          { mediaTypeCode: 'VIDEO', moderationStatusCode: 'APPROVED' },
        ],
      }),
      READY_CONTEXT,
    );
    expect(fields(rejectedOnly)).toEqual(['media']);
  });

  test('a table-only restaurant (no required policy, no menu, no price) is ready', () => {
    const result = evaluateListingReadiness(
      completeListing({
        listingTypeCode: 'RESTAURANT',
        policyValues: [],
        pricing: null,
      }),
      {
        attributeDefinitions: [],
        policyDefinitions: [],
        units: [{ id: 5, unitLabel: 'Table', basePriceAmount: null }],
        menuDishes: { orderable: 0, invalid: 0 },
      },
    );
    expect(result.isReady).toBe(true);
    // A restaurant's listing price is an average spend, and a menu is
    // optional — both are suggestions, never requirements.
    expect(result.recommendations.map((item) => item.code)).toEqual(
      expect.arrayContaining(['ADD_AVERAGE_PRICE', 'ADD_MENU']),
    );
    expect(result.recommendations.map((item) => item.code)).not.toContain(
      'ADD_PRICE',
    );
  });

  test('the pricing-model rule applies only when a price is set', () => {
    const unsupported = evaluateListingReadiness(
      completeListing({
        pricing: {
          pricingModelCode: 'PER_HOUR',
          amount: 1,
          currencyCode: 'AMD',
          isModelSupported: false,
        },
      }),
      READY_CONTEXT,
    );
    expect(unsupported.issues).toEqual([
      expect.objectContaining({
        field: 'pricing.modelCode',
        issue: 'UNSUPPORTED_PRICING_MODEL',
        section: READINESS_SECTIONS.BOOKING,
        params: { modelCode: 'PER_HOUR' },
      }),
    ]);
    const unpriced = evaluateListingReadiness(
      completeListing({ pricing: null }),
      READY_CONTEXT,
    );
    expect(unpriced.requiredTotal).toBe(8);
  });

  test('a required attribute counts only while its condition applies', () => {
    const definitions = [
      { code: 'pool', isRequired: false },
      {
        code: 'pool_type',
        isRequired: true,
        dependsOn: { attributeCode: 'pool', optionCode: 'yes' },
      },
    ];
    const notApplicable = evaluateListingReadiness(completeListing(), {
      ...READY_CONTEXT,
      attributeDefinitions: definitions,
    });
    expect(notApplicable.isReady).toBe(true);

    const applicable = evaluateListingReadiness(
      completeListing({
        attributeValues: [{ code: 'pool', optionCodes: ['yes'] }],
      }),
      { ...READY_CONTEXT, attributeDefinitions: definitions },
    );
    expect(applicable.issues).toEqual([
      expect.objectContaining({
        field: 'attributeValues.pool_type',
        issue: 'REQUIRED_ATTRIBUTE_MISSING',
        section: READINESS_SECTIONS.ATTRIBUTES,
        params: { code: 'pool_type' },
      }),
    ]);
  });

  test('no bookable unit blocks in the booking section', () => {
    const result = evaluateListingReadiness(completeListing(), {
      ...READY_CONTEXT,
      hasBookableUnit: false,
    });
    expect(result.issues).toEqual([
      expect.objectContaining({
        field: 'bookableUnits',
        section: READINESS_SECTIONS.BOOKING,
      }),
    ]);
    expect(result.percentComplete).toBe(88);
  });

  test('the percentage never rounds a blocked listing up to 100', () => {
    const policies = Array.from({ length: 300 }, (_, index) => ({
      code: `p${index}`,
      isRequired: true,
    }));
    const result = evaluateListingReadiness(
      completeListing({
        policyValues: policies.slice(1).map(({ code }) => ({ code })),
      }),
      { ...READY_CONTEXT, policyDefinitions: policies },
    );
    expect(result.isReady).toBe(false);
    expect(result.percentComplete).toBeLessThan(100);
  });

  describe('publication period', () => {
    test('is only evaluated for an actual submission', () => {
      const read = evaluateListingReadiness(completeListing(), READY_CONTEXT);
      expect(read.isReady).toBe(true);
      expect(read.requiresPublicationPeriod).toBe(true);

      const submission = evaluateListingReadiness(completeListing(), {
        ...READY_CONTEXT,
        checkPublicationPeriod: true,
      });
      expect(submission.issues).toEqual([
        expect.objectContaining({
          field: 'publicationPeriodDays',
          issue: 'PUBLICATION_PERIOD_REQUIRED',
          section: READINESS_SECTIONS.SUBMISSION,
        }),
      ]);
    });

    test('an off-list period is INVALID; an allowed one passes', () => {
      const invalid = evaluateListingReadiness(completeListing(), {
        ...READY_CONTEXT,
        checkPublicationPeriod: true,
        publicationPeriodDays: 17,
      });
      expect(invalid.issues[0].issue).toBe('INVALID_PUBLICATION_PERIOD');
      const valid = evaluateListingReadiness(completeListing(), {
        ...READY_CONTEXT,
        checkPublicationPeriod: true,
        publicationPeriodDays: 90,
      });
      expect(valid.isReady).toBe(true);
    });

    test('is not required once the listing already has a lifecycle', () => {
      const result = evaluateListingReadiness(
        completeListing({ expiresAt: new Date('2027-01-01T00:00:00Z') }),
        { ...READY_CONTEXT, checkPublicationPeriod: true },
      );
      expect(result.isReady).toBe(true);
      expect(result.requiresPublicationPeriod).toBe(false);
    });
  });

  test('a listing missing everything reports each issue in its section, in a stable order', () => {
    const result = evaluateListingReadiness(
      completeListing({
        translations: [],
        media: [],
        location: null,
        policyValues: [],
      }),
      { ...READY_CONTEXT, hasBookableUnit: false },
    );
    expect(
      result.issues.map((issue) => `${issue.section}:${issue.field}`),
    ).toEqual([
      'basicInfo:translations',
      'media:media',
      'location:location',
      'location:location.cityId',
      'policies:policyValues.cancellation_policy',
      'policies:policyValues.check_in_time',
      'policies:policyValues.check_out_time',
      'booking:bookableUnits',
    ]);
  });

  describe('category-aware pricing (owner decision)', () => {
    const PRICED_UNIT = {
      id: 11,
      unitLabel: 'Deluxe',
      basePriceAmount: '45000.00',
      basePriceCurrencyCode: 'AMD',
    };
    const UNPRICED_UNIT = {
      id: 12,
      unitLabel: 'Standard',
      basePriceAmount: null,
      basePriceCurrencyCode: null,
    };
    const lodgingContext = (units) => ({ ...READY_CONTEXT, units });

    test('a listing base price covers every unit', () => {
      const result = evaluateListingReadiness(
        completeListing(),
        lodgingContext([PRICED_UNIT, UNPRICED_UNIT]),
      );
      expect(result.isReady).toBe(true);
      // 2 unit-price rules join the 9 others.
      expect(result.requiredTotal).toBe(11);
    });

    test('without a listing price, each unpriced unit blocks by name', () => {
      const result = evaluateListingReadiness(
        completeListing({ pricing: null }),
        lodgingContext([PRICED_UNIT, UNPRICED_UNIT]),
      );
      expect(result.issues).toEqual([
        {
          field: 'bookableUnits.12.price',
          issue: 'UNIT_PRICE_REQUIRED',
          section: READINESS_SECTIONS.BOOKING,
          severity: 'blocking',
          blocking: true,
          params: { unitId: 12, unitLabel: 'Standard' },
        },
      ]);
    });

    test('every unit priced on its own is ready, with a listing price suggested', () => {
      const result = evaluateListingReadiness(
        completeListing({ pricing: null }),
        lodgingContext([PRICED_UNIT]),
      );
      expect(result.isReady).toBe(true);
      expect(result.recommendations.map((item) => item.code)).toContain(
        'ADD_PRICE',
      );
    });

    test('missing price data is never read as free (a paid tour)', () => {
      const result = evaluateListingReadiness(
        completeListing({ listingTypeCode: 'TOUR', pricing: null }),
        {
          ...READY_CONTEXT,
          policyDefinitions: [],
          units: [UNPRICED_UNIT],
        },
      );
      expect(result.isReady).toBe(false);
      expect(result.issues.map((issue) => issue.issue)).toContain(
        'UNIT_PRICE_REQUIRED',
      );
      // No suggestion duplicates a blocking price.
      expect(result.recommendations.map((item) => item.code)).not.toContain(
        'ADD_PRICE',
      );
    });

    test('an explicit listing price of 0 is a truthful free service', () => {
      const result = evaluateListingReadiness(
        completeListing({
          listingTypeCode: 'ATTRACTION',
          pricing: {
            pricingModelCode: 'PER_PERSON',
            amount: '0.00',
            currencyCode: 'AMD',
            isModelSupported: true,
          },
        }),
        { ...READY_CONTEXT, policyDefinitions: [], units: [UNPRICED_UNIT] },
      );
      expect(result.isReady).toBe(true);
    });

    test('a price with no currency is not a price', () => {
      const result = evaluateListingReadiness(
        completeListing({ pricing: null }),
        lodgingContext([{ ...UNPRICED_UNIT, basePriceAmount: '100.00' }]),
      );
      expect(result.issues.map((issue) => issue.issue)).toEqual([
        'UNIT_PRICE_REQUIRED',
      ]);
    });

    test('a restaurant table needs no price, but a pre-orderable dish with an invalid price blocks', () => {
      const restaurant = completeListing({
        listingTypeCode: 'RESTAURANT',
        policyValues: [],
        pricing: null,
      });
      const context = {
        attributeDefinitions: [],
        policyDefinitions: [],
        units: [UNPRICED_UNIT],
      };
      const invalid = evaluateListingReadiness(restaurant, {
        ...context,
        menuDishes: { orderable: 12, invalid: 2 },
      });
      expect(invalid.issues).toEqual([
        expect.objectContaining({
          field: 'menu.items',
          issue: 'MENU_ITEM_PRICE_INVALID',
          section: READINESS_SECTIONS.MENU,
          params: { count: 2 },
        }),
      ]);
      const valid = evaluateListingReadiness(restaurant, {
        ...context,
        menuDishes: { orderable: 12, invalid: 0 },
      });
      expect(valid.isReady).toBe(true);
      expect(valid.recommendations.map((item) => item.code)).not.toContain(
        'ADD_MENU',
      );
    });

    test('the unit rule follows the unit list when one is given', () => {
      const result = evaluateListingReadiness(completeListing(), {
        ...READY_CONTEXT,
        hasBookableUnit: true,
        units: [],
      });
      expect(result.issues.map((issue) => issue.field)).toEqual([
        'bookableUnits',
      ]);
    });
  });
});

describe('Phase B5 — the listing catalog stays optional; pre-orderable prices must be usable', () => {
  test('no catalog, or a catalog with only display-only items, adds no requirement', () => {
    const none = evaluateListingReadiness(completeListing(), READY_CONTEXT);
    const displayOnly = evaluateListingReadiness(completeListing(), {
      ...READY_CONTEXT,
      catalogOfferings: { preorderable: 0, invalid: 0 },
    });
    expect(none.requiredTotal).toBe(displayOnly.requiredTotal);
    expect(displayOnly.isReady).toBe(true);
  });

  test('a pre-orderable item with an unusable price blocks, pointing at the catalog section', () => {
    const result = evaluateListingReadiness(completeListing(), {
      ...READY_CONTEXT,
      catalogOfferings: { preorderable: 5, invalid: 1 },
    });
    expect(result.isReady).toBe(false);
    expect(result.issues).toEqual([
      expect.objectContaining({
        field: 'catalog.items',
        issue: 'EXTRA_PRICE_INVALID',
        section: READINESS_SECTIONS.CATALOG,
        params: { count: 1 },
      }),
    ]);
  });

  test('valid pre-orderable prices pass and count as one met rule', () => {
    const result = evaluateListingReadiness(completeListing(), {
      ...READY_CONTEXT,
      catalogOfferings: { preorderable: 5, invalid: 0 },
    });
    expect(result.isReady).toBe(true);
    expect(result.sections).toContainEqual({
      section: READINESS_SECTIONS.CATALOG,
      requiredTotal: 1,
      requiredPassed: 1,
    });
  });
});
