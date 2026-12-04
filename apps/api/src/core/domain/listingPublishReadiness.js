/**
 * Listing publication readiness — Phase A1, the single source of truth
 * for "may this listing go to moderation / go live?".
 *
 * Pure domain logic: callers load the listing (the repository's
 * `toListingDomain` shape), its category metadata and whether it has a
 * bookable unit, then ask this module. Three server paths read it:
 * `ListingService#submitForReview`, `#publishListing` (admin) and the
 * frozen-listing renewal path enforce it (`assertReadiness`), and
 * `GET /listings/:id/completeness` reports it, so the read the partner
 * sees and the check that refuses them can never drift apart again.
 *
 * Every rule here already existed (API_SPECIFICATION.md §38, Steps B3,
 * L6.2H1 and the Partner Listing Wizard rebuild). A1 adds no new
 * requirement — it only gives each one a stable contract:
 * - `issue`  — a stable machine code (unchanged from before A1);
 * - `field`  — the listing path it belongs to (unchanged);
 * - `section` — the part of the listing that fixes it (one of
 *   `READINESS_SECTIONS`);
 * - `severity`/`blocking` — every issue blocks; recommendations never do;
 * - `params` — safe, non-personal parameters (codes and counts only).
 */

import {
  isAttributeApplicable,
  mergeAttributeValues,
} from './attributeConditions.js';
import { isValidPublicationPeriodDays } from './listingLifecycle.js';

/**
 * The one category whose reservation is free by contract: a restaurant
 * table (`restaurantReservationCharge`, `bookingPaymentRequirement.js`).
 * Its listing price is average-spend information, never a charge.
 */
const FREE_RESERVATION_LISTING_TYPE = 'RESTAURANT';

export const READINESS_SECTIONS = Object.freeze({
  BASIC_INFO: 'basicInfo',
  LOCATION: 'location',
  ATTRIBUTES: 'attributes',
  MEDIA: 'media',
  BOOKING: 'booking',
  // A restaurant's menu is managed on its own page, not a wizard step.
  MENU: 'menu',
  // Phase B5: a listing's catalog (food & drinks, services, packages) is
  // also managed on its own page.
  CATALOG: 'catalog',
  POLICIES: 'policies',
  CONTENT: 'content',
  SUBMISSION: 'submission',
});

export const READINESS_SEVERITY = Object.freeze({
  BLOCKING: 'blocking',
  RECOMMENDATION: 'recommendation',
});

export const READINESS_ISSUES = Object.freeze({
  PUBLICATION_PERIOD_REQUIRED: 'PUBLICATION_PERIOD_REQUIRED',
  INVALID_PUBLICATION_PERIOD: 'INVALID_PUBLICATION_PERIOD',
  AT_LEAST_ONE_TRANSLATION_REQUIRED: 'AT_LEAST_ONE_TRANSLATION_REQUIRED',
  AT_LEAST_ONE_IMAGE_REQUIRED: 'AT_LEAST_ONE_IMAGE_REQUIRED',
  COMPLETE_LOCATION_REQUIRED: 'COMPLETE_LOCATION_REQUIRED',
  CITY_REQUIRED: 'CITY_REQUIRED',
  REQUIRED_ATTRIBUTE_MISSING: 'REQUIRED_ATTRIBUTE_MISSING',
  REQUIRED_POLICY_MISSING: 'REQUIRED_POLICY_MISSING',
  AT_LEAST_ONE_BOOKABLE_UNIT_REQUIRED: 'AT_LEAST_ONE_BOOKABLE_UNIT_REQUIRED',
  UNSUPPORTED_PRICING_MODEL: 'UNSUPPORTED_PRICING_MODEL',
  // Phase A1 (owner decision): a paid service needs a standing price.
  UNIT_PRICE_REQUIRED: 'UNIT_PRICE_REQUIRED',
  MENU_ITEM_PRICE_INVALID: 'MENU_ITEM_PRICE_INVALID',
  // Phase B5: an item offered for pre-order in the listing catalog needs
  // a usable price (the catalog itself stays optional).
  EXTRA_PRICE_INVALID: 'EXTRA_PRICE_INVALID',
});

/**
 * Optional, deterministic suggestions — never blocking, never counted in
 * the readiness percentage (owner decision, Phase A1: quality guidance,
 * never a requirement). The Phase 18 hints are kept; `field` keeps their
 * legacy `recommended_missing` code so existing readers are unaffected.
 * Category-aware: a restaurant's listing price is an average spend, not a
 * reservation price, and a restaurant may add a menu.
 */
export const READINESS_RECOMMENDATIONS = Object.freeze({
  ADD_HIGHLIGHTS: 'ADD_HIGHLIGHTS',
  ADD_MORE_PHOTOS: 'ADD_MORE_PHOTOS',
  ADD_FAQS: 'ADD_FAQS',
  ADD_PRICE: 'ADD_PRICE',
  ADD_AVERAGE_PRICE: 'ADD_AVERAGE_PRICE',
  ADD_MENU: 'ADD_MENU',
  EXPAND_DESCRIPTION: 'EXPAND_DESCRIPTION',
});

/** Phase 18's existing "add more photos" hint threshold (a suggestion only). */
export const RECOMMENDED_PHOTO_COUNT = 5;
/** Phase 18's existing "expand the description" hint threshold (a suggestion only). */
export const RECOMMENDED_DESCRIPTION_LENGTH = 200;

function isPriced(amount, currencyCode) {
  return (
    amount !== null &&
    amount !== undefined &&
    currencyCode !== null &&
    currencyCode !== undefined &&
    currencyCode !== ''
  );
}

/**
 * Whether a listing's reservation is free by contract (a restaurant
 * table). Missing price data is never read as "free".
 */
export function isFreeReservationListing(listing) {
  return listing.listingTypeCode === FREE_RESERVATION_LISTING_TYPE;
}

function hasUsableImage(media) {
  return media.some(
    (item) =>
      item.mediaTypeCode === 'IMAGE' &&
      item.moderationStatusCode !== 'REJECTED',
  );
}

function blocking(issue, field, section, params = {}) {
  return {
    field,
    issue,
    section,
    severity: READINESS_SEVERITY.BLOCKING,
    blocking: true,
    params,
  };
}

function recommendation(code, field, section, params = {}) {
  return {
    code,
    field,
    section,
    severity: READINESS_SEVERITY.RECOMMENDATION,
    blocking: false,
    params,
  };
}

/**
 * Every applicable required rule, in the order the readiness check has
 * always reported them (pre-A1 `#checkPublishReadiness`). Each entry: `{ issue, field, section, params, passed }`.
 */
function evaluateRules(listing, context) {
  const {
    attributeDefinitions,
    policyDefinitions,
    hasBookableUnit,
    units,
    menuDishes,
    catalogOfferings,
    publicationPeriodDays,
    checkPublicationPeriod,
  } = context;
  const rules = [];
  const add = (passed, issue, field, section, params) => {
    rules.push({ passed, ...blocking(issue, field, section, params) });
  };

  // Step B3: a period is chosen at a listing's FIRST lifecycle-managed
  // submission only; it is part of the submission request, not content.
  if (checkPublicationPeriod && listing.expiresAt == null) {
    add(
      isValidPublicationPeriodDays(publicationPeriodDays),
      publicationPeriodDays == null
        ? READINESS_ISSUES.PUBLICATION_PERIOD_REQUIRED
        : READINESS_ISSUES.INVALID_PUBLICATION_PERIOD,
      'publicationPeriodDays',
      READINESS_SECTIONS.SUBMISSION,
    );
  }

  add(
    listing.translations.length > 0,
    READINESS_ISSUES.AT_LEAST_ONE_TRANSLATION_REQUIRED,
    'translations',
    READINESS_SECTIONS.BASIC_INFO,
  );

  add(
    hasUsableImage(listing.media),
    READINESS_ISSUES.AT_LEAST_ONE_IMAGE_REQUIRED,
    'media',
    READINESS_SECTIONS.MEDIA,
  );

  // "Complete" means mappable — both coordinates. The street address
  // stays optional (nullable in listing_locations).
  const { location } = listing;
  add(
    Boolean(
      location &&
      location.latitude !== null &&
      location.latitude !== undefined &&
      location.longitude !== null &&
      location.longitude !== undefined,
    ),
    READINESS_ISSUES.COMPLETE_LOCATION_REQUIRED,
    'location',
    READINESS_SECTIONS.LOCATION,
  );
  add(
    Boolean(location?.cityId),
    READINESS_ISSUES.CITY_REQUIRED,
    'location.cityId',
    READINESS_SECTIONS.LOCATION,
  );

  const providedAttributeCodes = new Set(
    listing.attributeValues.map((entry) => entry.code),
  );
  const storedAttributeValues = mergeAttributeValues(listing.attributeValues);
  attributeDefinitions
    .filter(
      (attribute) =>
        attribute.isRequired &&
        isAttributeApplicable(attribute, storedAttributeValues),
    )
    .forEach((attribute) => {
      add(
        providedAttributeCodes.has(attribute.code),
        READINESS_ISSUES.REQUIRED_ATTRIBUTE_MISSING,
        `attributeValues.${attribute.code}`,
        READINESS_SECTIONS.ATTRIBUTES,
        { code: attribute.code },
      );
    });

  const providedPolicyCodes = new Set(
    listing.policyValues.map((entry) => entry.code),
  );
  policyDefinitions
    .filter((policy) => policy.isRequired)
    .forEach((policy) => {
      add(
        providedPolicyCodes.has(policy.code),
        READINESS_ISSUES.REQUIRED_POLICY_MISSING,
        `policyValues.${policy.code}`,
        READINESS_SECTIONS.POLICIES,
        { code: policy.code },
      );
    });

  add(
    hasBookableUnit,
    READINESS_ISSUES.AT_LEAST_ONE_BOOKABLE_UNIT_REQUIRED,
    'bookableUnits',
    READINESS_SECTIONS.BOOKING,
  );
  // Phase A1 (owner decision) — category-aware pricing truth. A paid
  // service is charged per date through `resolvePriceForDate`: a calendar
  // override, else the unit's base price, else the listing's base price;
  // a date with none is refused at booking (`PRICING_INCOMPLETE`). So every
  // active unit needs a standing price — its own, or the listing's. An
  // explicit listing price of 0 is a truthful "free" (the existing
  // contract allows it); a missing price is never assumed to be free.
  // Calendar overrides are date-specific and do not count as standing.
  // A restaurant table is free by contract, so it is exempt.
  const isFreeReservation = isFreeReservationListing(listing);
  const listingHasPrice = Boolean(
    listing.pricing &&
    isPriced(listing.pricing.amount, listing.pricing.currencyCode),
  );
  if (!isFreeReservation && Array.isArray(units)) {
    units.forEach((unit) => {
      add(
        listingHasPrice ||
          isPriced(unit.basePriceAmount, unit.basePriceCurrencyCode),
        READINESS_ISSUES.UNIT_PRICE_REQUIRED,
        `bookableUnits.${unit.id}.price`,
        READINESS_SECTIONS.BOOKING,
        { unitId: unit.id, unitLabel: unit.unitLabel ?? null },
      );
    });
  }
  // A restaurant's pre-orderable dishes (active dishes of active menus)
  // must carry a valid price; the menu itself stays optional.
  if (isFreeReservation && menuDishes && menuDishes.orderable > 0) {
    add(
      menuDishes.invalid === 0,
      READINESS_ISSUES.MENU_ITEM_PRICE_INVALID,
      'menu.items',
      READINESS_SECTIONS.MENU,
      { count: menuDishes.invalid },
    );
  }
  // Phase B5: every visible catalog item offered for pre-order must carry a
  // usable price; display-only items and the catalog itself stay optional.
  if (catalogOfferings && catalogOfferings.preorderable > 0) {
    add(
      catalogOfferings.invalid === 0,
      READINESS_ISSUES.EXTRA_PRICE_INVALID,
      'catalog.items',
      READINESS_SECTIONS.CATALOG,
      { count: catalogOfferings.invalid },
    );
  }

  // Step L6.2H1: a stored pricing model must be one the category still
  // offers. Only applicable when a price is set at all.
  if (listing.pricing) {
    add(
      listing.pricing.isModelSupported !== false,
      READINESS_ISSUES.UNSUPPORTED_PRICING_MODEL,
      'pricing.modelCode',
      READINESS_SECTIONS.BOOKING,
      { modelCode: listing.pricing.pricingModelCode ?? null },
    );
  }

  return rules;
}

function evaluateRecommendations(listing, { menuDishes, units } = {}) {
  const recommendations = [];
  const isFreeReservation = isFreeReservationListing(listing);
  const description = listing.translations[0]?.description ?? '';
  if (description.length < RECOMMENDED_DESCRIPTION_LENGTH) {
    recommendations.push(
      recommendation(
        READINESS_RECOMMENDATIONS.EXPAND_DESCRIPTION,
        'translations.description',
        READINESS_SECTIONS.BASIC_INFO,
        { length: RECOMMENDED_DESCRIPTION_LENGTH },
      ),
    );
  }
  if (listing.media.length < RECOMMENDED_PHOTO_COUNT) {
    recommendations.push(
      recommendation(
        READINESS_RECOMMENDATIONS.ADD_MORE_PHOTOS,
        'media.moreImages',
        READINESS_SECTIONS.MEDIA,
        { count: RECOMMENDED_PHOTO_COUNT },
      ),
    );
  }
  if (!listing.pricing) {
    if (isFreeReservation) {
      // A restaurant's listing price is what a meal usually costs.
      recommendations.push(
        recommendation(
          READINESS_RECOMMENDATIONS.ADD_AVERAGE_PRICE,
          'pricing',
          READINESS_SECTIONS.BOOKING,
        ),
      );
    } else if (
      Array.isArray(units) &&
      units.length > 0 &&
      units.every((unit) =>
        isPriced(unit.basePriceAmount, unit.basePriceCurrencyCode),
      )
    ) {
      // Every unit is priced (so nothing blocks); a listing price still
      // gives cards and search one "from" price.
      recommendations.push(
        recommendation(
          READINESS_RECOMMENDATIONS.ADD_PRICE,
          'pricing',
          READINESS_SECTIONS.BOOKING,
        ),
      );
    }
  }
  if (isFreeReservation && menuDishes && menuDishes.orderable === 0) {
    recommendations.push(
      recommendation(
        READINESS_RECOMMENDATIONS.ADD_MENU,
        'menu',
        READINESS_SECTIONS.MENU,
      ),
    );
  }
  if (listing.highlights.length === 0) {
    recommendations.push(
      recommendation(
        READINESS_RECOMMENDATIONS.ADD_HIGHLIGHTS,
        'highlights',
        READINESS_SECTIONS.CONTENT,
      ),
    );
  }
  if (listing.faqs.length === 0) {
    recommendations.push(
      recommendation(
        READINESS_RECOMMENDATIONS.ADD_FAQS,
        'faqs',
        READINESS_SECTIONS.CONTENT,
      ),
    );
  }
  return recommendations;
}

/**
 * @param {object} listing `toListingDomain` shape (translations, location,
 *   media, attributeValues, policyValues, pricing, highlights, faqs,
 *   expiresAt).
 * @param {object} context
 * @param {Array<{code: string, isRequired: boolean}>} [context.attributeDefinitions]
 * @param {Array<{code: string, isRequired: boolean}>} [context.policyDefinitions]
 * @param {boolean} [context.hasBookableUnit] used only when `units` is not
 *   given (a caller with no unit reader).
 * @param {Array<{id: number, unitLabel?: string|null, basePriceAmount?: string|number|null, basePriceCurrencyCode?: string|null}>|null} [context.units]
 *   the listing's active bookable units, for the unit and price rules.
 * @param {{orderable: number, invalid: number}|null} [context.menuDishes]
 *   a restaurant's pre-orderable dishes and how many carry an invalid price.
 * @param {{preorderable: number, invalid: number}|null} [context.catalogOfferings]
 *   Phase B5: the catalog's pre-orderable items and how many carry an
 *   invalid price.
 * @param {number} [context.publicationPeriodDays]
 * @param {boolean} [context.checkPublicationPeriod] true when evaluating an
 *   actual submission/publish request (which carries the period); false
 *   for the readiness read, where the period is chosen at submission.
 * @returns {{
 *   isReady: boolean,
 *   issues: object[],
 *   sections: Array<{section: string, requiredTotal: number, requiredPassed: number}>,
 *   recommendations: object[],
 *   requiredTotal: number,
 *   requiredPassed: number,
 *   percentComplete: number,
 *   requiresPublicationPeriod: boolean,
 * }}
 */
export function evaluateListingReadiness(listing, context) {
  const rules = evaluateRules(listing, {
    attributeDefinitions: context.attributeDefinitions ?? [],
    policyDefinitions: context.policyDefinitions ?? [],
    hasBookableUnit: Array.isArray(context.units)
      ? context.units.length > 0
      : Boolean(context.hasBookableUnit),
    units: context.units ?? null,
    menuDishes: context.menuDishes ?? null,
    catalogOfferings: context.catalogOfferings ?? null,
    publicationPeriodDays: context.publicationPeriodDays,
    checkPublicationPeriod: Boolean(context.checkPublicationPeriod),
  });
  const issues = rules
    .filter((rule) => !rule.passed)
    .map((rule) => blocking(rule.issue, rule.field, rule.section, rule.params));
  const requiredTotal = rules.length;
  const requiredPassed = requiredTotal - issues.length;
  const sections = Object.values(READINESS_SECTIONS)
    .map((section) => {
      const sectionRules = rules.filter((rule) => rule.section === section);
      return {
        section,
        requiredTotal: sectionRules.length,
        requiredPassed: sectionRules.filter((rule) => rule.passed).length,
      };
    })
    .filter((section) => section.requiredTotal > 0);
  return {
    isReady: issues.length === 0,
    issues,
    sections,
    recommendations: evaluateRecommendations(listing, {
      menuDishes: context.menuDishes ?? null,
      units: context.units ?? null,
    }),
    requiredTotal,
    requiredPassed,
    // Required rules only — an optional suggestion never moves it.
    percentComplete:
      requiredTotal === 0
        ? 100
        : Math.floor((requiredPassed / requiredTotal) * 100),
    requiresPublicationPeriod: listing.expiresAt == null,
  };
}
