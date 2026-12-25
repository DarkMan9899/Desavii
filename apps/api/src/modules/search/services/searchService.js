/**
 * SearchService — public Service for the Search & Discovery module.
 *
 * Read-only: no mutation methods, so no `auditLogger` dependency (nothing
 * to audit). Reuses `isPartnerOwner` (Sprint 6,
 * `infrastructure/database/repositories/partnerEmployeeRepository.js`) and
 * the injected `PermissionResolver` — the exact same authorization
 * primitives `ListingService` uses — rather than re-deriving visibility
 * rules. Never duplicates listing business logic: this module only reads
 * and filters, it has no CRUD/ownership/status-transition concerns of its
 * own (BACKEND_ARCHITECTURE.md §4's cross-module rule doesn't apply to
 * shared crosscutting primitives like `isPartnerOwner`, only to another
 * module's Repository).
 */

import { hasCompanyCapability } from '../../partners/authorization/partnerAuthorization.js';
import { PARTNER_CAPABILITIES } from '../../../core/domain/partnerCapabilities.js';
import { resolveSortOption } from '../../../core/domain/sortOptions.js';
import { toBusinessDateTime } from '../../../core/domain/bookingTimebase.js';
import { isoDateSchema } from '../../../validation/isoDate.js';
import { ValidationError } from '../../../errors/AppError.js';
import {
  POLICY_PARAM_PREFIX,
  ROOM_PARAM_PREFIX,
  ROOM_FILTERS,
  TOGGLE_ON_VALUE,
} from '../../../core/domain/searchComputedFilters.js';
import {
  MAP_RESULT_LIMIT,
  parseBoundingBox,
} from '../../../core/domain/searchMap.js';

const SUGGESTION_MIN_QUERY_LENGTH = 2;
const ATTR_RANGE_PATTERN = /^attr_(.+)_(min|max)$/;
const ATTR_PREFIX = 'attr_';
const ROOM_MEAL_PLAN_PARAM = `${ROOM_PARAM_PREFIX}${ROOM_FILTERS.MEAL_PLAN}`;
const ROOM_HOURLY_PARAM = `${ROOM_PARAM_PREFIX}${ROOM_FILTERS.HOURLY_STAYS}`;

function toIdList(value) {
  return String(value)
    .split(',')
    .map((id) => Number(id.trim()))
    .filter((id) => Number.isInteger(id) && id > 0);
}

/**
 * DATE bounds stay a plain string (MySQL compares `YYYY-MM-DD` directly);
 * every other type coerces to a number. A bound of the wrong shape for its
 * attribute's own type (a date sent for an INTEGER attribute, or a number
 * for a DATE one) is dropped like an unknown code — never bound as `NaN`.
 */
function resolveBound(rawValue, isDate) {
  if (rawValue === undefined) return undefined;
  if (isDate) {
    return isoDateSchema.safeParse(rawValue).success ? rawValue : undefined;
  }
  const value = Number(rawValue);
  return Number.isFinite(value) ? value : undefined;
}

/** `YYYY-MM-DD` minus one calendar day, in plain string form (no Date/timezone round-trip needed for a pure calendar-date subtraction). */
function previousDateString(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/**
 * Turns `dateFrom`/`dateTo`/`guests` into the shape the Repository's query
 * builder needs to filter on real Inventory Engine availability — the
 * Repository itself (not this function) now decides, per candidate unit's
 * own `bookable_unit_types.code`, whether that unit's consumed range is
 * checkout-exclusive (`HOTEL_ROOM`/`PROPERTY_UNIT`, via
 * `accommodationDateSemantics.js`) or inclusive-both-ends (every other
 * type) — see `mysqlSearchRepository.js`'s availability EXISTS block for
 * the actual per-type branching. This function only ever computes the two
 * candidate end-dates a unit might need: `availabilityDateTo` (the raw
 * requested end date, used as-is for inclusive-duration types and as the
 * date-series' own upper bound) and `availabilityLastNight` (one day
 * earlier, used for checkout-exclusive types — equal to `dateTo` itself
 * when `dateFrom === dateTo`, so a genuine single-day request is never
 * collapsed into an empty, vacuously-passing range for either kind of
 * type).
 */
function resolveAvailabilityFilter({ dateFrom, dateTo, guests }) {
  if (!dateFrom || !dateTo) {
    // No dates, no calendar to check — a party size alone still narrows
    // to listings with a unit that could hold it (see the Repository's
    // undated occupancy EXISTS), rather than being silently ignored.
    return guests ? { occupancyGuests: Number(guests) } : undefined;
  }
  const lastNight = dateFrom === dateTo ? dateTo : previousDateString(dateTo);
  return {
    availabilityDateFrom: dateFrom,
    availabilityDateTo: dateTo,
    availabilityLastNight: lastNight,
    availabilityGuests: guests ? Number(guests) : 1,
  };
}

/**
 * Groups the generic `attr_{code}` / `attr_{code}_min` / `attr_{code}_max`
 * query keys (passthrough-validated by `searchListingsQuerySchema`, since
 * the set of attribute codes is data, not a fixed enum) by attribute code,
 * ready for `#resolveAttributeFilters` to turn into real filter entries.
 */
/** `{prefix}{code}=value` params, by code (empty values skipped). */
function extractPrefixedParams(rest, prefix) {
  const byCode = new Map();
  Object.entries(rest).forEach(([key, value]) => {
    if (key.startsWith(prefix) && value !== undefined && value !== '') {
      byCode.set(key.slice(prefix.length), value);
    }
  });
  return byCode;
}

function extractAttributeParams(rest) {
  const byCode = new Map();
  Object.entries(rest).forEach(([key, value]) => {
    if (!key.startsWith(ATTR_PREFIX) || value === undefined || value === '') {
      return;
    }
    const rangeMatch = key.match(ATTR_RANGE_PATTERN);
    if (rangeMatch) {
      const [, code, bound] = rangeMatch;
      byCode.set(code, { ...byCode.get(code), [bound]: value });
      return;
    }
    const code = key.slice(ATTR_PREFIX.length);
    byCode.set(code, { ...byCode.get(code), optionIds: toIdList(value) });
  });
  return byCode;
}

export class SearchService {
  #searchRepository;

  #permissionResolver;

  constructor({ searchRepository, permissionResolver }) {
    this.#searchRepository = searchRepository;
    this.#permissionResolver = permissionResolver;
  }

  /**
   * Visibility rule (Sprint 8 plan): an owner of the filtered `partnerId`
   * (Sprint 6's "Host" mapping) or anyone holding `listing.moderate`
   * (Admin/Moderator) may see the `status` they asked for — including
   * drafts — with no filter meaning "every status," mirroring
   * `ListingService.listListings`. Everyone else is silently narrowed to
   * `PUBLISHED` only, the same "never leak via an error, just narrow"
   * philosophy as `ListingService.getListing`'s 404-masking.
   *
   * Listing Lifetime / Renewal, Step B5: also returns `elevated` itself
   * (not just the derived filter) — `searchListings` threads it back to
   * the controller as `isOwnerView`, which is what decides whether the
   * response DTO includes the new lifecycle fields
   * (`publication_period_days`/`expires_at`/`frozen_at`/`purge_after`/
   * `renewed_at`). The exact same population that can already see a
   * non-PUBLISHED listing's card through this endpoint is the only
   * population that gets its lifecycle timestamps too — never a
   * separately-scoped check, so the two can never drift apart.
   */
  async #resolveVisibility(principal, { partnerId, status }) {
    let elevated = false;
    if (principal && partnerId !== undefined) {
      // Phase 1.4 (D24): any role of THAT company (Owner, Manager incl. an
      // assigned platform Manager, Employee) sees its own all-status view.
      elevated = await hasCompanyCapability(
        principal,
        partnerId,
        PARTNER_CAPABILITIES.VIEW_LISTINGS,
      );
    }
    if (!elevated && principal) {
      elevated = await this.#permissionResolver.hasPermission(
        principal.roles,
        'listing.moderate',
      );
    }
    if (elevated) {
      return { filters: status ? { statusCode: status } : {}, elevated };
    }
    return { filters: { onlyPublished: true }, elevated };
  }

  /**
   * Resolves the `attr_*` params `extractAttributeParams` grouped by code
   * into the `attributeFilters` shape the Repository's query builder
   * consumes — codes not currently registered as `attribute_definitions`
   * are dropped, and a bare `attr_{code}` with no ids (or a `_min`/`_max`
   * pair with neither bound present) is dropped too, since neither can
   * express a filter. With a `categoryId`, an attribute that category does
   * not carry (`category_attributes`) is dropped as well — a stale
   * Hotels-only `attr_bedrooms_min` must never narrow a Restaurant search.
   */
  async #resolveAttributeFilters(rest, categoryId) {
    const paramsByCode = extractAttributeParams(rest);
    if (paramsByCode.size === 0) {
      return undefined;
    }
    const definitions =
      await this.#searchRepository.getAttributeDefinitionsByCode(
        Array.from(paramsByCode.keys()),
      );

    const filters = [];
    paramsByCode.forEach((value, code) => {
      const definition = definitions.get(code);
      if (
        !definition ||
        (categoryId !== undefined &&
          !definition.categoryIds.includes(categoryId))
      ) {
        return;
      }
      if (value.optionIds) {
        if (value.optionIds.length > 0) {
          filters.push({
            attributeDefinitionId: definition.id,
            dataTypeCode: definition.dataTypeCode,
            optionIds: value.optionIds,
          });
        }
        return;
      }
      const isDate = definition.dataTypeCode === 'DATE';
      const min = resolveBound(value.min, isDate);
      const max = resolveBound(value.max, isDate);
      if (min === undefined && max === undefined) {
        return;
      }
      filters.push({
        attributeDefinitionId: definition.id,
        dataTypeCode: definition.dataTypeCode,
        min,
        max,
      });
    });
    return filters.length > 0 ? filters : undefined;
  }

  /**
   * Resolves `policy_{code}` params into `policyFilters`: unknown or
   * non-filterable policies, policies the searched category does not
   * carry (`category_policies`), and option codes the policy does not
   * define are all dropped, like an unknown `attr_*` code. A BOOLEAN
   * policy only ever filters on "allowed" (`true`).
   */
  async #resolvePolicyFilters(rest, categoryId) {
    const paramsByCode = extractPrefixedParams(rest, POLICY_PARAM_PREFIX);
    if (paramsByCode.size === 0) {
      return undefined;
    }
    const definitions = await this.#searchRepository.getPolicyDefinitionsByCode(
      Array.from(paramsByCode.keys()),
    );
    const filters = [];
    paramsByCode.forEach((rawValue, code) => {
      const definition = definitions.get(code);
      if (
        !definition ||
        (categoryId !== undefined &&
          !definition.categoryIds.includes(categoryId))
      ) {
        return;
      }
      const allowed =
        definition.dataTypeCode === 'BOOLEAN'
          ? [TOGGLE_ON_VALUE]
          : definition.optionCodes;
      const values = String(rawValue)
        .split(',')
        .filter((value) => allowed.includes(value));
      if (values.length > 0) {
        filters.push({ policyDefinitionId: definition.id, values });
      }
    });
    return filters.length > 0 ? filters : undefined;
  }

  /**
   * Turns validated `GET /search` params into the repository's filters
   * and sort — the single resolution List and Map Search share, so a
   * filter can never mean one thing for the cards and another for the
   * markers. Pagination stays with the caller.
   */
  async #resolveSearchQuery(principal, params) {
    const {
      keyword,
      categoryId,
      listingType,
      cityId,
      countryId,
      partnerId,
      status,
      locale,
      sort: sortKey,
      amenityIds,
      dateFrom,
      dateTo,
      guests,
      priceMin,
      priceMax,
      excludeCategoryTop,
      ratingMin,
      bbox,
      [ROOM_MEAL_PLAN_PARAM]: roomMealPlan,
      [ROOM_HOURLY_PARAM]: roomHourlyStays,
      ...rest
    } = params;

    // A stay or departure that started before today (Asia/Yerevan, the
    // same business date booking enforces) can never be booked, so a
    // dated search for it would only list listings checkout rejects.
    if (dateFrom && dateFrom < toBusinessDateTime(new Date()).date) {
      throw new ValidationError('dateFrom must not be in the past.', [
        { field: 'dateFrom', issue: 'DATE_IN_PAST' },
      ]);
    }

    const [
      visibility,
      { localeId, defaultLocaleId },
      attributeFilters,
      policyFilters,
    ] = await Promise.all([
      this.#resolveVisibility(principal, { partnerId, status }),
      this.#searchRepository.resolveLocaleIds(locale),
      this.#resolveAttributeFilters(rest, categoryId),
      this.#resolvePolicyFilters(rest, categoryId),
    ]);
    const sort = resolveSortOption(sortKey, { hasKeyword: Boolean(keyword) });
    const availabilityFilter = resolveAvailabilityFilter({
      dateFrom,
      dateTo,
      guests,
    });

    const filters = {
      keyword,
      categoryId,
      listingTypeCode: listingType,
      cityId,
      countryId,
      partnerId,
      localeId,
      defaultLocaleId,
      amenityIds: amenityIds ? toIdList(amenityIds) : undefined,
      attributeFilters,
      policyFilters,
      roomMealPlans: roomMealPlan ? roomMealPlan.split(',') : undefined,
      roomHourlyStays: roomHourlyStays === TOGGLE_ON_VALUE,
      ratingMin,
      priceMin,
      priceMax,
      excludeCategoryTop,
      bbox: bbox ? parseBoundingBox(bbox) : undefined,
      ...availabilityFilter,
      ...visibility.filters,
    };
    return { filters, sort, elevated: visibility.elevated };
  }

  async searchListings(principal, params = {}) {
    const { filters, sort, elevated } = await this.#resolveSearchQuery(
      principal,
      params,
    );
    const { rows, meta } = await this.#searchRepository.searchListings(
      filters,
      sort,
      { cursor: params.cursor, limit: params.limit },
    );
    // Step B5: threaded through so `searchController` can pick the
    // lifecycle-inclusive DTO only for the exact same elevated population
    // that can already see non-PUBLISHED cards through this endpoint.
    return { rows, meta, isOwnerView: elevated };
  }

  /**
   * Map Search: the same resolved search as `searchListings` — same
   * visibility, filters, area and sort — as markers for every match with a
   * stored point (up to `MAP_RESULT_LIMIT`), never just the List's
   * current page. Nothing is geocoded at search time, and a listing
   * without a point stays List-only. A venue's marker is its stored
   * point; a private stay's is the centre of its grid cell
   * (`core/domain/searchMap.js`), computed per response — the stored
   * point is never changed.
   */
  async searchMap(principal, params = {}) {
    const { filters, sort } = await this.#resolveSearchQuery(principal, params);
    return this.#searchRepository.searchMap(filters, sort, {
      limit: MAP_RESULT_LIMIT,
    });
  }

  /**
   * Sprint E (Promotion Engine): hydrates an explicit, small set of
   * listing ids into the exact same card shape `searchListings` already
   * produces — `AdvertisementService`'s public Home/Category-TOP
   * endpoints call this rather than duplicating this module's join/
   * price/rating logic in a second repository (BACKEND_ARCHITECTURE.md
   * §4's cross-module rule: a Service's public interface, never a second
   * Repository over `search`'s own tables). Order is the CALLER's to
   * decide (promotion priority, not this method) — see
   * `mysqlSearchRepository.js#searchListingsByIds` for why.
   */
  async getListingsByIds(listingIds, { locale } = {}) {
    if (!listingIds || listingIds.length === 0) return [];
    const { localeId, defaultLocaleId } =
      await this.#searchRepository.resolveLocaleIds(locale);
    return this.#searchRepository.searchListingsByIds(listingIds, {
      localeId,
      defaultLocaleId,
    });
  }

  async searchCategories(locale) {
    const { localeId, defaultLocaleId } =
      await this.#searchRepository.resolveLocaleIds(locale);
    return this.#searchRepository.searchCategories({
      localeId,
      defaultLocaleId,
    });
  }

  /**
   * Phase 20 (SEO) — backs the destination landing pages; with a
   * `categoryId`, Search's destination picker (counts scoped to it).
   */
  async searchDestinations(locale, categoryId) {
    const { localeId, defaultLocaleId } =
      await this.#searchRepository.resolveLocaleIds(locale);
    return this.#searchRepository.searchDestinations({
      localeId,
      defaultLocaleId,
      categoryId,
    });
  }

  /**
   * Empty/very-short queries return no suggestions rather than a
   * validation error — graceful, typing-in-progress UX (and avoids a
   * wasteful `LIKE '%'`-style scan for a query too short to mean anything).
   */
  async suggest(query, locale) {
    if (!query || query.trim().length < SUGGESTION_MIN_QUERY_LENGTH) {
      return [];
    }
    const { localeId, defaultLocaleId } =
      await this.#searchRepository.resolveLocaleIds(locale);
    return this.#searchRepository.suggest(query.trim(), {
      localeId,
      defaultLocaleId,
    });
  }

  /**
   * Filter metadata is the same catalog for every caller — unlike
   * `searchListings`, there's no per-principal visibility to narrow, so
   * this only resolves the locale (amenity labels) and passes through to
   * the Repository's catalog (`searchFilterCatalog.js`).
   */
  async getFilterDefinitions(categoryId, locale) {
    const localeIds = await this.#searchRepository.resolveLocaleIds(locale);
    return this.#searchRepository.getFilterDefinitions(categoryId, localeIds);
  }

  /**
   * Stage 15.1 (AI Trip Planner): resolves a free-text destination string
   * to a real city — never a fabricated one. Read-only, no visibility
   * rule needed (cities are not access-controlled).
   */
  async findCityByName(query) {
    return this.#searchRepository.findCityByName(query);
  }
}

export default SearchService;
