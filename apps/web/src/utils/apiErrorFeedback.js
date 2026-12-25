/**
 * The one place a rejected API call (`ApiError`, `api/ApiError.js`) is
 * turned into Partner-facing feedback. Forms never render `error.message`
 * (the backend's English, developer-facing text, and for a 5xx possibly
 * internal detail) — they render the translated summary/field messages
 * produced here instead.
 *
 * `error.details` entries come from two backend sources with one shape:
 * - `validate.js` (Zod): `{ field: 'body.translations.0.title', issue:
 *   'too_big', maximum: 255, type: 'string' }` — request-part prefix;
 * - service validation: `{ field: 'attributeValues.star_rating', issue:
 *   'UNKNOWN_OPTION_CODE' }` — no prefix.
 * `normalizeFieldPath` maps both to one form path (`translations.0.title`,
 * `attributeValues.star_rating`); callers match paths exactly, never by
 * substring, so an issue can't land on the wrong field.
 */

export const API_ERROR_KINDS = Object.freeze({
  VALIDATION: 'validation',
  CONFLICT: 'conflict',
  FORBIDDEN: 'forbidden',
  NOT_FOUND: 'notFound',
  UNAUTHENTICATED: 'unauthenticated',
  RATE_LIMITED: 'rateLimited',
  PAYLOAD_TOO_LARGE: 'payloadTooLarge',
  NETWORK: 'network',
  SERVER: 'server',
  UNKNOWN: 'unknown',
});

const KIND_BY_STATUS = {
  401: API_ERROR_KINDS.UNAUTHENTICATED,
  403: API_ERROR_KINDS.FORBIDDEN,
  404: API_ERROR_KINDS.NOT_FOUND,
  409: API_ERROR_KINDS.CONFLICT,
  413: API_ERROR_KINDS.PAYLOAD_TOO_LARGE,
  422: API_ERROR_KINDS.VALIDATION,
  429: API_ERROR_KINDS.RATE_LIMITED,
};

const REQUEST_PARTS = new Set(['body', 'query', 'params']);
const CONTEXT_KEYS = [
  'minimum',
  'maximum',
  'type',
  'received',
  'validation',
  // Step L6.2F: booking-rule metadata (nights vs rental days, lead hours,
  // horizon days).
  'unit',
  'minimumHours',
  'maximumDays',
  // Phase A1: a readiness issue's section (the wizard step that fixes it).
  'section',
];

/** `body.translations.0.title` -> `translations.0.title`; '' when absent. */
export function normalizeFieldPath(field) {
  if (typeof field !== 'string') return '';
  const segments = field.split('.').filter((segment) => segment !== '');
  if (REQUEST_PARTS.has(segments[0])) segments.shift();
  return segments.join('.');
}

export function getApiErrorKind(error) {
  if (!error) return null;
  if (error.code === 'NETWORK_ERROR') return API_ERROR_KINDS.NETWORK;
  if (error.code === 'VALIDATION_FAILED') return API_ERROR_KINDS.VALIDATION;
  const kind = KIND_BY_STATUS[error.status];
  if (kind) return kind;
  if (typeof error.status === 'number' && error.status >= 500) {
    return API_ERROR_KINDS.SERVER;
  }
  return API_ERROR_KINDS.UNKNOWN;
}

function scalarEntries(source) {
  return Object.fromEntries(
    Object.entries(source).filter(
      ([, value]) => typeof value === 'number' || typeof value === 'string',
    ),
  );
}

function toIssue(detail) {
  const issue = { path: normalizeFieldPath(detail.field), issue: detail.issue };
  CONTEXT_KEYS.forEach((key) => {
    const value = detail[key];
    if (typeof value === 'number' || typeof value === 'string') {
      issue[key] = value;
    }
  });
  // Phase A1: a readiness issue's safe parameters (codes, counts, a unit's
  // own name) — scalars only, never nested data.
  if (detail.params && typeof detail.params === 'object') {
    issue.params = scalarEntries(detail.params);
  }
  return issue;
}

/**
 * @returns {null | { kind: string, issues: Array<{ path: string, issue: string }> }}
 * `issues` only ever holds well-formed entries; anything malformed in
 * `details` is dropped rather than rendered, and a missing/non-array
 * `details` simply yields no issues (the summary still explains the kind).
 */
export function parseApiError(error) {
  if (!error) return null;
  const details = Array.isArray(error.details) ? error.details : [];
  const issues = details
    .filter(
      (detail) =>
        detail !== null &&
        typeof detail === 'object' &&
        typeof detail.issue === 'string' &&
        detail.issue !== '',
    )
    .map(toIssue);
  return { kind: getApiErrorKind(error), issues };
}

// Service-level issue codes -> message key. Anything not listed (and not
// a known Zod code below) falls back to the generic "invalid" message —
// a raw code is never shown.
const DOMAIN_ISSUE_KEYS = {
  password_too_common: 'passwordTooCommon',
  UNKNOWN_OPTION_CODE: 'invalidOption',
  UNKNOWN_ATTRIBUTE_CODE: 'notAvailableForCategory',
  UNKNOWN_POLICY_CODE: 'notAvailableForCategory',
  UNKNOWN_PRICING_MODEL: 'notAvailableForCategory',
  // Step L6.2H1: a legacy pricing model (PER_HOUR) its category no longer
  // offers — on publish, and on a customer hold/booking.
  UNSUPPORTED_PRICING_MODEL: 'UNSUPPORTED_PRICING_MODEL',
  UNSUPPORTED_PRICING_MODEL_FOR_BOOKING: 'unsupportedPricingModelForBooking',
  // Step L6.2H2B: a restaurant reservation's party size and single slot.
  PARTY_SIZE_REQUIRED: 'partySizeRequired',
  RESERVATION_QUANTITY_NOT_SUPPORTED: 'reservationQuantityNotSupported',
  // Step L6.2H3B: a departure's submitted people count contradicts its hold.
  TRAVELER_COUNT_MISMATCH: 'travelerCountMismatch',
  UNKNOWN_AMENITY: 'notAvailableForCategory',
  UNIT_TYPE_NOT_ALLOWED: 'notAvailableForCategory',
  ONE_VEHICLE_PER_LISTING: 'oneVehiclePerListing',
  NOT_APPLICABLE_FOR_UNIT_TYPE: 'notApplicableForUnit',
  ROOM_DETAILS_NOT_APPLICABLE: 'notApplicableForUnit',
  ZERO_NIGHT_STAY: 'zeroNightStay',
  BOOKING_IN_PAST: 'bookingInPast',
  INCOMPLETE_RENTAL_INTERVAL: 'rentalTimesRequired',
  RETURN_NOT_AFTER_PICKUP: 'returnNotAfterPickup',
  RESERVATION_TIME_REQUIRED: 'reservationTimeRequired',
  RESERVATION_OUTSIDE_OPENING_HOURS: 'reservationOutsideOpeningHours',
  // Step L6.3B: optional hourly hotel stays — the customer request and the
  // Partner's hourly room configuration.
  HOURLY_BOOKING_NOT_SUPPORTED: 'hourlyNotSupported',
  HOURLY_TIME_INVALID: 'hourlyTimeInvalid',
  HOURLY_CROSS_MIDNIGHT_NOT_SUPPORTED: 'hourlyCrossMidnight',
  HOURLY_DURATION_OUT_OF_RANGE: 'hourlyDurationOutOfRange',
  HOURLY_TIME_OUTSIDE_WINDOW: 'hourlyOutsideWindow',
  HOURLY_CONFIG_INCOMPLETE: 'hourlyConfigIncomplete',
  HOURLY_DURATION_RANGE_INVALID: 'hourlyDurationRangeInvalid',
  HOURLY_WINDOW_INVALID: 'hourlyWindowInvalid',
  MIN_STAY_EXCEEDS_MAX: 'minExceedsMax',
  DUPLICATE_OPTION_CODE: 'duplicateOption',
  BELOW_MINIMUM: 'tooSmall',
  ABOVE_MAXIMUM: 'tooLarge',
  INVALID_NUMBER: 'invalidNumber',
  MUST_BE_INTEGER: 'mustBeInteger',
  UNKNOWN_CURRENCY: 'unknownCurrency',
  BEFORE_DATE_FROM: 'dateOrder',
  // Calendar Excellence: any availability/hold date range is capped at a
  // year (`validation/dateSpan.js`, `maximum` = 366 days).
  DATE_SPAN_TOO_LONG: 'dateSpanTooLong',
  AT_LEAST_ONE_TRANSLATION_REQUIRED: 'AT_LEAST_ONE_TRANSLATION_REQUIRED',
  AT_LEAST_ONE_IMAGE_REQUIRED: 'AT_LEAST_ONE_IMAGE_REQUIRED',
  COMPLETE_LOCATION_REQUIRED: 'COMPLETE_LOCATION_REQUIRED',
  // Partner Listing Wizard rebuild: a listing names a seeded city, and a
  // conditional detail only applies under its controlling answer.
  CITY_REQUIRED: 'CITY_REQUIRED',
  UNKNOWN_CITY: 'unknownCity',
  ATTRIBUTE_NOT_APPLICABLE: 'attributeNotApplicable',
  REQUIRED_ATTRIBUTE_MISSING: 'REQUIRED_ATTRIBUTE_MISSING',
  REQUIRED_POLICY_MISSING: 'REQUIRED_POLICY_MISSING',
  AT_LEAST_ONE_BOOKABLE_UNIT_REQUIRED: 'AT_LEAST_ONE_BOOKABLE_UNIT_REQUIRED',
  // Phase A1: a paid unit's standing price, and a restaurant's dish prices.
  UNIT_PRICE_REQUIRED: 'UNIT_PRICE_REQUIRED',
  MENU_ITEM_PRICE_INVALID: 'MENU_ITEM_PRICE_INVALID',
  // Phase B5: the listing catalog (Partner editor), its readiness rule and
  // a booking's optional extras.
  EXTRA_PRICE_INVALID: 'EXTRA_PRICE_INVALID',
  EXTRA_PRICE_REQUIRED: 'extraPriceRequired',
  PRICING_BASIS_NOT_ALLOWED: 'pricingBasisNotAllowed',
  OFFERING_TYPE_NOT_ALLOWED: 'offeringTypeNotAllowed',
  DIETARY_MARKERS_NOT_APPLICABLE: 'dietaryMarkersNotApplicable',
  MEDIA_NOT_OWNED: 'mediaNotOwned',
  CATALOG_NOT_SUPPORTED: 'catalogNotSupported',
  TRANSLATION_REQUIRED: 'translationRequired',
  CURRENCY_REQUIRED: 'currencyRequired',
  REORDER_MISMATCH: 'reorderMismatch',
  EXTRA_UNAVAILABLE: 'extraUnavailable',
  EXTRA_QUANTITY_INVALID: 'extraQuantityInvalid',
  EXTRA_NOT_APPLICABLE: 'extraNotApplicable',
  EXTRA_GUEST_COUNT_REQUIRED: 'extraGuestCountRequired',
  EXTRA_CURRENCY_MISMATCH: 'extraCurrencyMismatch',
  EXTRAS_NOT_SUPPORTED: 'extrasNotSupported',
  PUBLICATION_PERIOD_REQUIRED: 'PUBLICATION_PERIOD_REQUIRED',
  INVALID_PUBLICATION_PERIOD: 'INVALID_PUBLICATION_PERIOD',
};

const BOUND_KEYS = {
  too_big: { string: 'tooLong', array: 'tooManyItems', other: 'tooLarge' },
  too_small: { string: 'tooShort', array: 'tooFewItems', other: 'tooSmall' },
};

// Step L6.2F — booking-rule issues whose wording depends on their metadata
// (nights vs rental days; a 0-day horizon means "today only").
const BOOKING_RULE_KEYS = {
  MINIMUM_STAY_NOT_MET: ({ unit }) =>
    unit === 'days' ? 'minimumRentalDaysNotMet' : 'minimumStayNotMet',
  MAXIMUM_STAY_EXCEEDED: ({ unit }) =>
    unit === 'days' ? 'maximumRentalDaysExceeded' : 'maximumStayExceeded',
  BOOKING_TOO_SOON: () => 'bookingTooSoon',
  BOOKING_TOO_FAR_AHEAD: ({ maximumDays }) =>
    maximumDays === 0 ? 'bookingTodayOnly' : 'bookingTooFarAhead',
};

function messageKeyFor(issue) {
  const { issue: code, type, minimum, maximum } = issue;
  if (BOOKING_RULE_KEYS[code]) return BOOKING_RULE_KEYS[code](issue);
  if (code === 'too_small' && type === 'string' && minimum === 1) {
    return 'required';
  }
  if (BOUND_KEYS[code]) {
    const bound = code === 'too_big' ? maximum : minimum;
    if (bound === undefined) return 'invalid';
    const byType = BOUND_KEYS[code];
    return byType[type] ?? byType.other;
  }
  if (code === 'invalid_type') {
    return issue.received === 'undefined' ? 'required' : 'invalid';
  }
  if (code === 'invalid_enum_value') return 'invalidOption';
  if (code === 'invalid_date') return 'invalidDate';
  if (code === 'invalid_string') {
    if (issue.validation === 'url') return 'invalidUrl';
    if (issue.validation === 'email') return 'invalidEmail';
    return 'invalidFormat';
  }
  if (DOMAIN_ISSUE_KEYS[code] === 'tooSmall' && minimum === undefined) {
    return 'invalid';
  }
  if (DOMAIN_ISSUE_KEYS[code] === 'tooLarge' && maximum === undefined) {
    return 'invalid';
  }
  return DOMAIN_ISSUE_KEYS[code] ?? 'invalid';
}

/** A translated, Partner-facing message for one parsed issue. */
export function getIssueMessage(t, issue) {
  // `count` drives plural forms for the booking-rule messages (the first
  // numeric bound the issue carries); messages without plural variants
  // ignore it.
  const count = [
    issue.minimum,
    issue.maximum,
    issue.minimumHours,
    issue.maximumDays,
  ].find((value) => typeof value === 'number');
  return t(`apiErrors.issues.${messageKeyFor(issue)}`, {
    minimum: issue.minimum,
    maximum: issue.maximum,
    count,
  });
}

const ERROR_CODE_PATTERN = /^[A-Z][A-Z0-9_]*$/;

/**
 * The translated headline for an error (never `error.message`): the
 * specific message for its backend `code` when one is translated (e.g.
 * `SECTION_HAS_ITEMS` — tells the Partner what to do), otherwise the
 * generic message for its kind.
 */
export function getApiErrorSummary(t, error) {
  const kind = getApiErrorKind(error) ?? API_ERROR_KINDS.UNKNOWN;
  const kindSummary = t(`apiErrors.summary.${kind}`);
  const code = error?.code;
  if (typeof code !== 'string' || !ERROR_CODE_PATTERN.test(code)) {
    return kindSummary;
  }
  return t(`apiErrors.codes.${code}`, { defaultValue: kindSummary });
}
