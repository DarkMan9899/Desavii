# API SPECIFICATION

**Desavii Armenia — Backend ⇄ Frontend Contract**
**Status:** Final · **Version:** 1.0 · **Classification:** Confidential
**Owner:** Chief API Architect
**Depends on (must never be contradicted):** `PROJECT_BIBLE.md` · `UI_UX_GUIDELINES.md` · `DATABASE_ARCHITECTURE.md` · `BOOKING_ENGINE_ARCHITECTURE.md`

---

> "An API is a promise. Every field, every status code, every error shape is a
> promise the backend makes to every client that will ever call it — including
> clients that don't exist yet. We design for Stripe's discipline (predictable,
> versioned, exhaustively documented) and Airbnb's breadth (one contract,
> dozens of very different resource types) at once."

This document is the single source of truth for the Desavii Armenia REST
API. It is binding on both Backend and Frontend teams: no endpoint may ship
that is not described here, and no client may assume behavior not described
here. Every resource and business rule in this document maps directly onto
the schema in `DATABASE_ARCHITECTURE.md` and the state machines in
`BOOKING_ENGINE_ARCHITECTURE.md` — this document does not redefine either; it
exposes them.

No source code, controller logic, or SQL appears anywhere in this document.

---

## Table of Contents

**Part I — Foundations**
1. API Philosophy
2. REST Standards & Resource Modeling
3. Versioning Strategy
4. Authentication
5. Authorization
6. JWT Flow
7. Refresh Tokens
8. API Response Format
9. Error Format
10. Validation Rules
11. Pagination
12. Sorting
13. Filtering
14. Searching
15. Localization
16. Timezone Handling
17. Rate Limiting
18. Caching
19. File Upload
20. Media URLs
21. Status Codes
22. Idempotency
23. Webhook Standards
24. Naming Conventions
25. Folder Structure
26. OpenAPI Architecture

**Part II — API Modules**
27. Authentication · 28. Users · 29. Profiles · 30. Partners · 31. Organizations ·
32. Employees · 33. Roles · 34. Permissions · 35. Countries · 36. Regions ·
37. Cities · 38. Listings · 39. Properties · 40. Hotels · 41. Vacation Houses ·
42. Restaurants · 43. SPA · 44. Car Rentals · 45. Tours · 46. Events ·
47. Bookings · 48. Booking Holds · 49. Availability · 50. Calendar ·
51. Pricing · 52. Coupons · 53. Favorites · 54. Reviews · 55. Notifications ·
56. Messaging · 57. Payments · 58. Refunds · 59. Invoices · 60. Wallet ·
61. Payouts · 62. Analytics · 63. CMS · 64. Advertisements · 65. Support ·
66. Reports · 67. Settings · 68. Admin

**Appendices**
A. Error Code Catalog
B. Permission Key Reference
C. HTTP Status Code Usage Summary

---

# PART I — FOUNDATIONS

## 1. API Philosophy

1. **One contract, every client.** The web app, mobile app, Partner Dashboard,
   Admin Panel, and any future third-party integration all call the *same*
   API — there is no private, undocumented "internal" API. If the Admin Panel
   needs a capability, it is a documented, permission-gated endpoint, not a
   backdoor.
2. **Resources, not actions.** The API is modeled around nouns
   (`/bookings`, `/listings`) with a small, disciplined set of
   verb-like sub-resources for genuine state transitions
   (`/bookings/{id}/cancel`) — never an RPC-style `/doBooking` endpoint.
3. **Predictable beats clever.** Every list endpoint paginates the same way;
   every error looks the same shape; every timestamp is UTC ISO-8601. A
   frontend engineer who has learned one endpoint has effectively learned
   the shape of all of them.
4. **The API never lies about state.** If the Booking Engine's authoritative
   state (per `BOOKING_ENGINE_ARCHITECTURE.md` §3) says a booking is
   `Expired`, the API returns `Expired` — the API layer never smooths over,
   caches past, or reinterprets booking-engine truth.
5. **Backward compatibility is a feature, not an accident.** A field is never
   removed or repurposed within a major version (Section 3). Additive
   changes (new optional fields, new endpoints) ship continuously without a
   version bump.
6. **Security is not bolted on.** Authentication, authorization, and rate
   limiting are enforced at the framework/gateway level for every route by
   default; an endpoint is public only if it is explicitly, deliberately
   marked so (Section 5).

## 2. REST Standards & Resource Modeling

- **Resources are nouns, plural:** `/listings`, `/bookings`, `/refunds`.
- **Standard verbs map onto HTTP methods:**

| Action | Method | Example |
|---|---|---|
| List | GET | `GET /listings` |
| Retrieve one | GET | `GET /listings/{id}` |
| Create | POST | `POST /listings` |
| Full replace | PUT | `PUT /listings/{id}` (rare; most updates are partial) |
| Partial update | PATCH | `PATCH /listings/{id}` |
| Delete (soft) | DELETE | `DELETE /listings/{id}` |

- **State transitions that are not simple field updates are modeled as
  sub-resource actions**, always a POST, never overloading PATCH with a
  hidden "action" field: `POST /bookings/{id}/cancel`,
  `POST /bookings/{id}/check-in`, `POST /booking-holds/{id}/confirm`.
  This mirrors `BOOKING_ENGINE_ARCHITECTURE.md` §3's principle that every
  transition is a deliberate, named operation — the API surface makes that
  principle visible to clients.
- **Nesting is limited to two levels.** `/listings/{id}/media` is allowed;
  `/partners/{id}/listings/{id}/media` is not — deeply nested URLs are
  replaced by top-level resources with filter query parameters instead
  (`/media?listing_id={id}`), keeping every resource independently
  addressable and cacheable.
- **DELETE is always soft-delete**, consistent with
  `DATABASE_ARCHITECTURE.md` §7 — a `DELETE` call sets `deleted_at` and
  returns `200 OK` with the now-inactive resource, never a hard removal.
  Hard purge (compliance-only) is a separate, explicitly named admin
  endpoint (Section 68), never the default `DELETE` behavior.
- **Every resource ID is an opaque, stable identifier** exposed to clients
  as a string, even where the underlying primary key is numeric — this
  gives Backend room to change internal ID strategy (Section 16.4 of
  `DATABASE_ARCHITECTURE.md`, e.g. a future move to Snowflake IDs) without
  a breaking API change.

## 3. Versioning Strategy

- The API is versioned in the **URL path**: `/api/v1/...`. Path-based
  versioning (not header-based) is chosen deliberately for discoverability —
  any engineer can identify a request's version by reading the URL, and
  version-specific documentation, mocks, and monitoring can all key off the
  path directly.
- **v1 is the only version at launch.** A new major version (`/api/v2`) is
  created only for breaking changes (removing a field, changing a field's
  type or meaning, changing an error shape) and both versions are served
  side-by-side for a published deprecation window (minimum 12 months)
  before the old version is retired.
- **Non-breaking changes never bump the version:** adding a new optional
  request field, adding a new response field, adding a new endpoint, or
  adding a new enum value to a lookup table (per
  `DATABASE_ARCHITECTURE.md` §1's "no native ENUM" rule, new statuses are
  additive by nature) all ship within v1.
- Every deprecation is announced via a `Deprecation` and `Sunset` HTTP
  response header (per the IETF draft convention) on the old version's
  responses, in addition to written release notes, for at least 90 days
  before removal.

## 4. Authentication

- All authentication is **token-based (JWT)**, never server-side session
  cookies — this keeps the API stateless (per
  `BOOKING_ENGINE_ARCHITECTURE.md` §16.5's stateless-application-layer
  principle) and equally usable by the web app, mobile app, and any future
  client.
- Every request to a non-public endpoint carries
  `Authorization: Bearer {access_token}`.
- Public endpoints (unauthenticated) are explicitly whitelisted per module
  in Part II — everything else defaults to requiring authentication; there
  is no implicit-public fallback.

## 5. Authorization

- Authorization is enforced via the RBAC model already defined in
  `DATABASE_ARCHITECTURE.md` §4.1 and §9: every authenticated request
  carries the caller's resolved `roles` and `permissions`, and every
  endpoint in Part II declares the specific permission key(s) required
  (Appendix B is the full key reference).
- **Roles are read live (Phase 1.7).** The access token proves *who* the
  caller is; it is not the source of their roles. `authenticate`
  (`apps/api/src/guards/authenticate.js`) loads the caller's current
  platform roles from the database on every signed-in request, so a role
  an admin removes stops working on the caller's next request, with the
  same token. Company roles were already resolved live per request by
  `partnerAuthorization.js` (memberships and Manager assignments).
- **Ownership scoping.** Many endpoints additionally require that the
  authenticated principal *own* the resource (a partner may only update
  their own listings, a customer may only view their own bookings) — this
  is enforced as a second check beyond the permission key, and is called
  out explicitly per endpoint as "Owner or `{permission}`."
- **Partner-employee scoping.** Per `DATABASE_ARCHITECTURE.md` §9, a
  `partner_employees` role is scoped to a single `partner_id` — the API
  layer resolves this scope from the token and silently filters every list
  endpoint to that scope; it is never the client's responsibility to pass a
  `partner_id` filter for security purposes (a client-supplied
  `partner_id` on a scoped account is validated against the token's own
  scope and rejected if mismatched, never trusted outright).
- **Public access is a deliberate declaration**, not an absence of a
  permission check — endpoints marked "Authentication Required: No" in
  Part II are the platform's complete public surface (search, listing
  detail, reviews) and are reviewed as a security-relevant list on every
  release.

## 6. JWT Flow

1. **Login** (`POST /auth/login`, Section 27) validates credentials. An
   account without a second factor receives a short-lived **access token**
   (15 minutes) and a **refresh token** that ends with the session (Section
   7), both JWTs. An
   account that has one, or whose role requires one, receives only a
   purpose-bound challenge (Section 7.1) and no credential.
2. The access token's payload identifies the user (`sub`) and the session
   (`sid`, the refresh-token family). It carries no authorization: roles are
   read live on every request (Phase 1.7).
3. Every request with an access token is checked against the session's row
   in one uncached database lookup: the session has not ended or passed its
   absolute limit (Section 7), the
   account is not suspended or banned, and the session passed the second
   factor if the account needs one now. Otherwise a protected endpoint
   answers `401 UNAUTHENTICATED` (Appendix A).
4. Access tokens therefore stop working as soon as their session ends
   (Phase 1.8, TD-061) — by logout, logout-all, ending the session from the
   session list, a password change or reset, a second-factor change, or
   suspension. A token without `sid` (issued before Phase 1.8) is not
   accepted; the client renews it with its refresh token.

## 7. Refresh Tokens

- `POST /auth/refresh` exchanges a valid, non-revoked refresh token for a
  new access token (and, per rotation policy below, a new refresh token).
- **Refresh token rotation.** Every successful refresh issues a brand-new
  refresh token and immediately revokes the one just used — refresh tokens
  are strictly single-use. This means a stolen-and-replayed refresh token
  is detectable: if a revoked refresh token is ever presented again, the
  entire token family is revoked and the user is forced to fully
  re-authenticate, treated as a possible compromise (`AUTH_TOKEN_REUSE_DETECTED`,
  Appendix A).
- **Absolute limit (Phase 01).** A session ends at most **24 hours** after the
  sign-in for an account with `SUPER_ADMIN`, `ADMIN` or `MODERATOR`, and at
  most **30 days** after it for any other. Neither use nor a refresh moves
  that moment: a new refresh token carries the original end. The roles held
  now decide, so gaining one of the three ends a session older than 24 hours
  at once; losing one gives no time back. Afterwards every request answers
  `401 UNAUTHENTICATED` and a refresh `401 INVALID_REFRESH_TOKEN`; the person
  signs in again. The rule is `core/domain/sessionLifetime.js`.
- Refresh tokens are stored server-side (hashed) against the issuing user
  and device, enabling `POST /auth/logout` (revokes the current device's
  token) and `POST /auth/logout-all` (revokes every refresh token for the
  user — the mechanism behind a "log out of all devices" security action).
- Refresh tokens are also the mechanism behind admin-forced session
  termination (an admin suspending a user, Section 68) — suspension
  immediately revokes all of that user's refresh tokens.

### 7.1 Second factor (Phase 1.8)

- **Mandatory** for accounts holding `ADMIN`, `SUPER_ADMIN` or `MODERATOR`,
  whatever other roles they hold; **optional** for every other role and
  enforced once enabled. The rule is applied where the access token is
  checked (Section 6), so it holds for every endpoint and workspace.
- Factor: authenticator app (TOTP, 6 digits, 30 s; the current and the
  previous step are accepted, each step once per account), or one of ten
  single-use recovery codes. Secrets are stored encrypted, recovery codes
  hashed.
- **Challenges** are random single-use tokens, stored hashed and bound to
  one account and one purpose. They last 5 minutes for a login code and 15
  for setting an authenticator up, and end after 5 wrong codes.
- After 10 consecutive wrong codes on an account, codes are locked
  (`TWO_FACTOR_LOCKED`) for 15 minutes, doubling up to 24 hours; after 100
  until a recovery code is used.
- There is no endpoint that resets another person's second factor. See
  `OPERATIONS_ENVIRONMENT_CONFIGURATION.md` §7.1 for the operator procedure.

## 8. API Response Format

Every response, success or error, shares one envelope:

```
{
  "success": true | false,
  "data": <object | array | null>,
  "meta": <object | null>,
  "error": <object | null>
}
```

- `data` carries the resource(s) on success, and is `null` on error.
- `meta` carries pagination (Section 11), rate-limit state (Section 17), or
  other response metadata; it is `null` when not applicable.
- `error` is `null` on success and populated per Section 9 on failure —
  `success`, `data`, and `error` are mutually exclusive by convention:
  a response is never both `success: true` and carrying an `error` object.
- Every resource object includes, at minimum: `id`, `created_at`,
  `updated_at`, and — where the underlying table is soft-deletable per
  `DATABASE_ARCHITECTURE.md` §7 — `deleted_at` (null unless the resource
  is inactive, and inactive resources are only ever returned to callers
  with explicit permission to view trashed records).

## 9. Error Format

```
{
  "success": false,
  "data": null,
  "meta": null,
  "error": {
    "code": "BOOKING_HOLD_EXPIRED",
    "message": "This reservation hold has expired. Please search again.",
    "details": [
      { "field": "hold_id", "issue": "expired_at 2026-07-15T10:15:00Z" }
    ],
    "request_id": "req_9f3c2a1b"
  }
}
```

- `code` is a **stable, machine-readable** string from the Error Code
  Catalog (Appendix A) — clients branch on `code`, never on `message`.
- `message` is a human-readable, already-localized (Section 15) string
  safe to display directly to the end user.
- `details` is an optional array used for field-level validation failures
  (Section 10) or additional structured context; omitted when not
  applicable.
- `request_id` is always present, generated per-request, and is the single
  identifier support and engineering use to trace a specific failure
  through logs — every support ticket referencing an API error is expected
  to include it.

## 10. Validation Rules

- All request validation happens at the **API-layer**, per
  `BOOKING_ENGINE_ARCHITECTURE.md` §11.1's layered-validation model — this
  is "Layer 2" of that model; Layer 1 is client-side UX convenience, and
  Layer 3 (transactional/lock-protected) is enforced deeper in the Booking
  Engine for booking-specific writes.
- Validation failures always return `422 UNPROCESSABLE_ENTITY` with
  `error.code = "VALIDATION_FAILED"` and one `details` entry per invalid
  field, each carrying the field path and a specific issue code (e.g.
  `required`, `invalid_format`, `out_of_range`, `already_exists`) — never a
  single flattened message string, so the frontend can highlight the exact
  offending field(s).
- A body may hold at most 5,000 list items in total, across all its lists.
  A larger one is refused before its schema runs, with `field` `body`,
  `issue` `TOO_MANY_LIST_ITEMS` and `maximum`.
- Every module's endpoint tables in Part II list the validation rules
  specific to that resource; universal rules applied everywhere include:
  string fields are trimmed and length-capped, monetary fields must be
  non-negative fixed-point values paired with a valid `currency_id`
  (`DATABASE_ARCHITECTURE.md` §1), and date/time fields must be valid
  ISO-8601 (Section 16).

## 11. Pagination

- All list endpoints are **cursor-paginated**, not offset-paginated —
  offset pagination degrades on large, frequently-changing tables
  (`bookings`, `availability_calendar`) exactly the tables this platform
  has the most of; cursor pagination stays performant and stable
  regardless of table size or concurrent writes.
- Request: `?limit={1-100, default 20}&cursor={opaque_string}`.
- Response `meta`:

```
"meta": {
  "pagination": {
    "next_cursor": "eyJpZCI6MTIzfQ==",
    "has_more": true,
    "limit": 20
  }
}
```

- `next_cursor` is opaque and must not be parsed or constructed by
  clients — only round-tripped from the previous response. A small set of
  reference-data endpoints with genuinely bounded, rarely-changing size
  (Countries, Regions — Sections 35–36) may additionally support classic
  `?page=&per_page=` for simplicity, explicitly called out per-endpoint.

## 12. Sorting

- `?sort={field}` ascending by default; `?sort=-{field}` for descending
  (leading hyphen convention, consistent with Stripe/JSON:API practice).
- Multiple sort keys are comma-separated and applied in order:
  `?sort=-created_at,price`.
- Each endpoint's documentation in Part II lists its **sortable field
  allowlist** — sorting is never permitted on arbitrary/unindexed columns,
  both for performance (Section 6.2 of `DATABASE_ARCHITECTURE.md`'s
  indexing strategy) and to avoid leaking internal-only fields through
  sort-order side channels.

## 13. Filtering

- Filters are expressed as query parameters matching the field name:
  `?status=confirmed&partner_id=prt_123`.
- Range filters use a bracket suffix: `?price[gte]=50&price[lte]=200`,
  `?check_in[gte]=2026-08-01`.
- Multi-value filters accept comma-separated values:
  `?status=confirmed,checked_in`.
- Each endpoint's **filterable field allowlist** is explicit in Part II —
  the same performance/security rationale as Section 12 applies.

## 14. Searching

- Full-text/geo search is exposed exclusively through the dedicated
  `GET /listings/search` endpoint (Section 38), which queries the
  search-optimized index described in `BOOKING_ENGINE_ARCHITECTURE.md`
  §16.3 — **never** a `?q=` parameter bolted onto the generic
  `GET /listings` list endpoint, keeping the fast-but-eventually-consistent
  search path architecturally distinct from the slower-but-authoritative
  listing endpoints.
- Search supports free-text query, geo radius, date range, party size,
  category, amenity, and price-range parameters simultaneously, returning
  results ranked by relevance, with the same cursor-pagination contract
  as Section 11.

### 14.1 Implemented contract — `GET /search` (alias `GET /search/listings`)

The interim MySQL-direct implementation (`apps/api/src/modules/search`)
accepts exactly these query params; anything malformed is a `422
VALIDATION_FAILED`, never a 500:

| Param                                                                     | Meaning                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `keyword`                                                                 | FULLTEXT match on title/description (≤ 200 chars)                                                                                                                                                                                                  |
| `categoryId`, `cityId`, `countryId`, `partnerId`, `listingType`, `status` | exact filters (`status` only widens for the owner/moderators)                                                                                                                                                                                      |
| `dateFrom` + `dateTo`                                                     | real calendar dates, together, `dateFrom` not before today (Asia/Yerevan), ≤ 90 days apart; availability per unit type — checkout-exclusive nights for `HOTEL_ROOM`/`PROPERTY_UNIT` (hourly holds subtracted), every day inclusive for other types |
| `guests`                                                                  | 1–50; with dates, checked inside the availability rule; without dates, a unit must be able to hold the party (`max_guests` for rooms, seats for departures; never compared for tables/vehicles)                                                    |
| `priceMin`, `priceMax`                                                    | whole AMD amounts against the card's "from" price; a listing priced in another currency, or unpriced, never matches a bound                                                                                                                        |
| `sort`                                                                    | `newest` (default), `oldest`, `alphabetical`, `relevance` (needs `keyword`, else `newest`), `price_asc`, `price_desc` (unpriced last), `rating_desc` (unreviewed last)                                                                             |
| `excludeCategoryTop`                                                      | `true` only for the Category page grid: leaves out that category's active CATEGORY_TOP promotions, shown in their own section there                                                                                                                |
| `attr_{code}`, `attr_{code}_min`/`_max`, `amenityIds`                     | category filters from `GET /search/filters`; id lists are comma-separated integers, bounds are numbers or dates; an attribute the chosen category does not have is dropped                                                                         |
| `policy_{code}`                                                           | a category policy: option codes, comma-separated (OR), for an ENUM policy; `true` for a BOOLEAN one; a policy outside the chosen category, or a value it does not have, is ignored                                                                 |
| `room_meal_plan`, `room_hourly_stays`                                     | some live room offers one of the meal plans (comma-separated codes) / can be booked by the hour (`true`)                                                                                                                                           |
| `ratingMin`                                                               | 1–5 in steps of 0.5, against the approved-review average; a listing with no approved review never matches                                                                                                                                          |
| `bbox`                                                                    | a map area `west,south,east,north` in degrees (west < east, south < north, within ±180/±90; one value): only listings whose *map point* lies inside — a private stay's map point, never its stored one (see `GET /search/map`)                     |
| `locale`, `cursor`, `limit` (≤ 100)                                       | localization and keyset pagination                                                                                                                                                                                                                 |

`meta` carries `next_cursor`, `has_more`, `limit`, and — on the first
page only (no `cursor`) — `total`, the whole filtered result's size.

Each result is the public listing card (`searchDto.js`
`toSearchResultResponse`, also used by the Home Featured and Category TOP
feeds): `id`, `slug`, `title`, `listing_type`, `category_slug`, localized
`city_name`, `cover_image_url`, `media_count`, `price_amount`,
`price_currency_code`, `pricing_model`, `rating_average`, `review_count`,
the card facts, `created_at` (the sitemap's `lastmod`) and, on a paid
placement only, `promotion_id`. The card facts (`listingCardFactsDto.js`,
the same on every card surface) are the listing's stored values or
`null`: `star_rating`, `cuisine` (array), `price_tier`, `transmission`,
`bedrooms`, `duration_minutes`, `max_guests`, `seats`, `min_age`,
`max_group_size`, `tour_format`, `body_type`, `fuel_type`,
`attraction_type`, `visit_format`, `venue_type`, `languages_offered`
(array); `amenities` — its card-worthy amenity codes (`[]` when none);
and `reservable` — true only with a real, undeleted restaurant table. An
attribute or amenity counts only while it applies to one of the
listing's categories. It never carries the
owning partner, the status, the summary or location ids. The owner view
(the listing's own partner, or an admin/moderator) adds `status` and the
lifecycle fields (`publication_period_days`, `expires_at`, `frozen_at`,
`purge_after`, `renewed_at`). See `docs/LISTING_CARDS.md`.

**`GET /search/map`** — Map Search: the same params as `GET /search`
(`cursor`/`limit` aside) and the same resolved search — visibility,
filters, `bbox` and sort — as markers for every match with a point, never
just one List page. At most 500 markers (`MAP_RESULT_LIMIT`), in the
List's sort order. Each marker is a lightweight card: `id`, `slug`,
`title`, `listing_type`, `category_slug`, localized `city_name`,
`latitude`/`longitude`, `location_precision`, `cover_image_url`,
`price_amount`, `price_currency_code`, `rating_average`, `review_count`
and the same card facts as a `GET /search` result (above). `meta` carries `total`
(every match), `mappable` (matches with a point), `returned` and
`truncated` (`returned < mappable`). Private-stay location policy: a
listing linked to `apartments`, `villas` or `guest-houses` (also when it
is listed under another category too) is placed at the centre of its
0.01° grid cell (`location_precision: "approximate"`); every other
listing at its stored point (`"exact"`). The approximate point is
computed per response, the stored coordinates are never changed, and the
`bbox` filter uses the same map point, so an area drawn around a stored
point cannot reveal it. `GET /listings/{id}` applies the same policy to a
private stay's public `location` (see §38.2), so the Detail map and the
Search map always show the same point.

**`GET /search/filters?categoryId=&locale=`** — the filters the Search UI
renders. Only filters some publicly visible listing in scope can match are
returned (`listing_count > 0`), grouped and ordered by `filter_groups`.
Each definition carries `code`, `input_type`, `value_source`
(`ATTRIBUTE`, `AMENITY`, `POLICY`, `ROOM`, `REVIEW`), `param` (the
`GET /search` key it writes), `is_advanced` (`false` = a quick filter),
`listing_count`, `unit`/`min`/`max`, and `options` (`value`, `code`,
`count`; amenities add a localized `label` — requested language, then
English, then the canonical name — and their `group`). Without
`categoryId` no category-specific filter (attribute, amenity, policy,
room) is returned. Counts are scoped to the category.

**`GET /search/destinations?categoryId=&locale=`** — cities with a
localized `name` (same fallback) and a `listing_count` scoped to the
category when one is given.

## 15. Localization

- Every request may carry `Accept-Language: hy | ru | en` (or a
  `?locale=` override); the response returns translated content
  (`listing_translations`, `cms_page_translations`, etc., per
  `DATABASE_ARCHITECTURE.md` §12) in that locale, falling back to the
  platform default locale for any field without a translation in the
  requested one — never an empty string.
- Locale affects **content**, never **data structure** — a response's JSON
  shape is identical across locales; only translatable string field
  values differ.
- Currency display is a separate, independent concern from language
  locale (Section 3.2 of `UI_UX_GUIDELINES.md`'s multi-language principle
  applied to the API): `?display_currency=` converts *displayed* prices
  using `exchange_rates` for presentation, while the authoritative
  transactional currency (what is actually charged) is always the
  listing's own `currency_id`, never silently swapped.

## 16. Timezone Handling

- Every timestamp in every request and response is **UTC, ISO-8601**
  (`2026-07-15T14:30:00Z`) — no endpoint ever accepts or returns a
  timezone-offset timestamp or a naive/unzoned timestamp.
- Whole-day booking fields (check-in/check-out dates for Hotels, Vacation
  Houses, Camping, Car Rentals) are transmitted as **date-only** strings
  (`2026-07-15`, no time component), consistent with
  `BOOKING_ENGINE_ARCHITECTURE.md` §6.3's treatment of a booking night as a
  calendar-date concept, not a UTC-instant concept.
- Any endpoint returning a listing's local time (e.g., a restaurant's
  opening hours, a SPA's slot times for display) additionally returns the
  listing's IANA timezone identifier (`"timezone": "Asia/Yerevan"`)
  alongside the UTC instant, so the client can render local time without
  guessing — the API never pre-converts to local time itself.

## 17. Rate Limiting

- Enforced per authenticated principal (user or partner) and, for
  unauthenticated traffic, per IP address, using a sliding-window counter.
- Default limits: **300 requests/minute** for authenticated standard
  endpoints, **20 requests/minute** for unauthenticated public search, and
  a stricter **10 requests/minute** on sensitive, abuse-prone endpoints
  (login, password reset, coupon redemption attempts).
- Every response carries rate-limit state headers:
  `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`.
- Exceeding the limit returns `429 TOO_MANY_REQUESTS` with
  `error.code = "RATE_LIMITED"` and a `Retry-After` header.
- Partner and Admin API access (server-to-server, Section 30/68) uses a
  separate, higher-throughput limit tier tied to an API-key-based
  principal rather than a logged-in user session.

## 18. Caching

- **List and search endpoints** are cacheable at the CDN/edge layer for a
  short TTL (seconds) using standard `Cache-Control` and `ETag` headers;
  clients are expected to send `If-None-Match` and handle `304 Not
  Modified`.
- **Booking-mutating endpoints** (holds, confirmation, payment,
  cancellation) are always `Cache-Control: no-store` — never cached at any
  layer, consistent with `BOOKING_ENGINE_ARCHITECTURE.md` §16.3's
  separation of the hot-path cache from authoritative write paths.
- **Permission/role resolution** (Section 6) is cached server-side with a
  short TTL (default 60 seconds) so a permission revocation takes effect
  platform-wide within that bound without requiring full token
  invalidation.

## 19. File Upload

- Media upload is a **two-step, pre-signed-URL flow**, never a direct
  binary POST through the main API tier — this keeps large file transfer
  off the application servers entirely:
  1. `POST /media/upload-intent` — client declares file type, size, and
     the entity it will attach to; server validates constraints (max size,
     allowed MIME types per context — images vs. videos) and returns a
     short-lived, pre-signed upload URL directly to object storage.
  2. Client uploads the binary directly to that pre-signed URL.
  3. `POST /media` — client confirms the upload is complete, referencing
     the same upload-intent token; the server verifies the object exists
     in storage, creates the `media` row (`DATABASE_ARCHITECTURE.md`
     §4.5), and kicks off asynchronous thumbnail/transcoding jobs.
- Maximum sizes: 10 MB per image, 500 MB per video (partner-tier
  dependent); allowed types are validated both by declared MIME type at
  intent time and by inspecting the actual file signature after upload,
  never trusting the client-declared type alone.

## 20. Media URLs

- Every media reference returned by the API is a **fully-qualified CDN
  URL**, never a raw storage path — `DATABASE_ARCHITECTURE.md` §8.1's
  "database stores only metadata and a URL" principle is what this
  guarantees at the API boundary.
- Image responses include a small set of standard, pre-generated
  responsive variants (`thumbnail`, `medium`, `large`, `original`) as a
  `variants` object, so clients never construct resizing URLs themselves.
- Video responses include a `thumbnail_url`, a `playback_url` (adaptive
  streaming manifest where transcoding applies), and `duration_seconds`.

## 21. Status Codes

Full mapping in Appendix C. Summary of the codes used platform-wide:

| Code | Meaning | Used for |
|---|---|---|
| 200 | OK | Successful GET, PATCH, DELETE (soft), action endpoints |
| 201 | Created | Successful POST creating a resource |
| 204 | No Content | Successful action with no meaningful response body (rare; most actions return the updated resource with 200) |
| 400 | Bad Request | Malformed request syntax (unparseable JSON, missing required headers) |
| 401 | Unauthenticated | Missing, invalid, or expired token |
| 403 | Forbidden | Valid token; the caller may know the resource exists but lacks the permission for this action (see below) |
| 404 | Not Found | Resource does not exist, is soft-deleted and caller lacks trashed-view permission, or belongs to someone else (see below) |
| 409 | Conflict | State conflict — e.g., availability lost between check and hold (`BOOKING_ENGINE_ARCHITECTURE.md` §5.5) |
| 422 | Unprocessable Entity | Validation failure (Section 10) |
| 429 | Too Many Requests | Rate limit exceeded (Section 17) |
| 500 | Internal Server Error | Unhandled backend fault |
| 503 | Service Unavailable | Planned maintenance or dependency outage (e.g., Redis unavailable, per `BOOKING_ENGINE_ARCHITECTURE.md` §15.2's degraded-mode fallback still returning 200s where correctness is preserved — 503 is reserved for genuine unavailability, not degraded-but-correct operation) |

**Someone else's resource answers `404`, never `403` (TD-078).** A `403` for
an id the caller has no relationship to would confirm that the id exists.
The answer is therefore the same as for an id that was never used: `404`
`NOT_FOUND` with a generic message that names neither the resource type nor
the id. `403` is kept for callers who already know the resource: staff of
the same company without the needed permission, and admin-area roles.

## 22. Idempotency

- Every `POST` that creates a financially or inventory-significant
  resource (booking holds, payment captures, refunds, payouts) **requires**
  an `Idempotency-Key` request header, generated client-side (a UUID) per
  logical user action.
- The server persists the mapping of (idempotency key → original response)
  for 24 hours; a repeated request with the same key within that window
  returns the **original** response verbatim (same status code, same
  body) without re-executing any side effect — this is the API-facing
  contract behind `BOOKING_ENGINE_ARCHITECTURE.md` §15.5's idempotency
  guarantee.
- A repeated key with a **different** request body is rejected with
  `422` / `IDEMPOTENCY_KEY_CONFLICT` — the same key must always represent
  the same logical request.
- Endpoints requiring an idempotency key are explicitly marked as such in
  Part II; omitting the header on a required endpoint returns
  `400` / `IDEMPOTENCY_KEY_REQUIRED`.

## 23. Webhook Standards

Two distinct webhook directions exist and are architected differently:

**Inbound (third-party → platform).** Payment gateway events (capture
confirmation, refund completion, chargeback notices — per
`BOOKING_ENGINE_ARCHITECTURE.md` §8.7) arrive at a dedicated,
gateway-specific endpoint (e.g., `POST /webhooks/payments/{gateway}`).
Every inbound webhook is verified via the gateway's provided signature
scheme before any processing, and processed idempotently keyed on the
gateway's own event ID (Section 22's model, applied to inbound events).

**Outbound (platform → partner systems).** Partners integrating their own
systems (a hotel's PMS, an external booking tool) can register a webhook
URL per event category (`booking.confirmed`, `booking.cancelled`,
`availability.updated`, `payout.processed`) via
`POST /partners/{id}/webhooks` (Section 30). Every outbound delivery:

- Carries a `X-Webhook-Signature` header — an HMAC-SHA256 signature of the
  payload body using a per-partner secret, so the receiver can verify
  authenticity without a callback to the platform.
- Uses the same envelope as Section 8's response format, with an
  additional `event` object: `{ "event_type": "booking.confirmed",
  "event_id": "evt_...", "occurred_at": "...", "data": {...} }`.
- Retries on non-2xx response with exponential backoff, up to a bounded
  number of attempts over 24 hours, after which the event is marked
  permanently failed and surfaced in the Partner Dashboard's webhook-log
  view for manual inspection — never retried indefinitely.
- Is itself idempotent by `event_id`, so a partner's receiver is expected
  to (and is documented to) tolerate at-least-once delivery.

## 24. Naming Conventions

- URL paths: lowercase, kebab-case for multi-word resources
  (`/vacation-houses`, `/booking-holds`, `/tour-departures`).
- Query parameters and JSON field names: `snake_case`, matching
  `DATABASE_ARCHITECTURE.md` §2's column naming exactly, so a field never
  needs to be renamed crossing from database to API to frontend.
- Boolean fields: `is_` / `has_` prefix, mirroring the database convention.
- Enum-like string fields (status values, types) use the same lowercase
  token stored in the corresponding lookup table (e.g., `"status":
  "confirmed"`) — never a differently-cased or differently-worded
  API-layer alias of the same underlying value.
- Action sub-resources are verbs describing the transition, not the
  mechanism: `/cancel`, `/check-in`, `/check-out`, `/confirm`, `/refund` —
  never generic terms like `/update-status`.
- Every ID referenced in a URL is prefixed with a short, resource-specific
  code for human readability in logs and support tooling (`bkg_` for
  bookings, `lst_` for listings, `usr_` for users, `prt_` for partners),
  even though the underlying primary key (per
  `DATABASE_ARCHITECTURE.md` §1) is a plain auto-increment integer — the
  prefix is an API-layer presentation convention, not a schema change.

## 25. Folder Structure

The backend codebase mirrors the module boundaries defined in Part II, so
navigating the API specification and navigating the codebase feel like the
same activity. At the architecture level (no code, directory names only):

```
api/
  v1/
    modules/
      authentication/
      users/
      profiles/
      partners/
      organizations/
      employees/
      roles/
      permissions/
      geo/                 (countries, regions, cities)
      listings/
      properties/
      hotels/
      vacation-houses/
      restaurants/
      spa/
      car-rentals/
      tours/
      events/
      bookings/
      booking-holds/
      availability/
      calendar/
      pricing/
      coupons/
      favorites/
      reviews/
      notifications/
      messaging/
      payments/
      refunds/
      invoices/
      wallet/
      payouts/
      analytics/
      cms/
      advertisements/
      support/
      reports/
      settings/
      admin/
    shared/
      middleware/          (auth, rate-limit, locale, idempotency)
      validation/
      serialization/
      errors/
    webhooks/
      inbound/
      outbound/
  v2/                       (created only when a breaking version is needed)
docs/
  openapi/                  (see Section 26)
```

Each module directory owns its own request validators, response
serializers, and business-rule enforcement for that resource — cross-module
logic (e.g., a booking touching listings, availability, and pricing
simultaneously) lives in the `bookings` and `booking-holds` modules, which
are permitted to depend on `listings`, `availability`, and `pricing`, but
never the reverse — dependencies flow in one direction, matching the
domain layering already established in `DATABASE_ARCHITECTURE.md` §3.

## 26. OpenAPI Architecture

- The API is specified in **OpenAPI 3.1**, authored as one YAML file **per
  module** (mirroring Section 25's folder structure exactly —
  `docs/openapi/bookings.yaml`, `docs/openapi/payments.yaml`, etc.)
  rather than one monolithic file, so module owners can evolve their
  section independently without merge conflicts across the whole team.
- A build step bundles all per-module files into one resolved
  specification (`docs/openapi/bundled/v1.yaml`) referenced by tooling —
  this bundled file, never the per-module sources, is what is published to
  the interactive API documentation portal and used to generate client
  SDKs.
- **Shared components** (the response envelope, the error object, common
  parameters like pagination and locale) are defined once in a
  `components.yaml` and referenced (`$ref`) from every module file —
  never duplicated, so a change to the error shape (Section 9) updates
  every endpoint's documented error response simultaneously.
- The bundled specification is the **single source of truth for contract
  testing**: a CI step validates that actual API responses conform to the
  published schema on every deploy, and that no endpoint exists in code
  without a corresponding OpenAPI entry (and vice versa) — the
  specification and the implementation are checked to never drift apart.
- Client SDKs (TypeScript for web/mobile, used by Partner Dashboard and
  Admin Panel) are generated directly from the bundled specification,
  so a frontend engineer never hand-writes a request/response type that
  could diverge from this document.


---

# PART II — API MODULES

> **Format key.** Every endpoint below is documented as: **Method + URL**,
> description, Auth Required, Permission (per Appendix B; "Public" = no
> permission needed beyond Section 5's default), then **Request**,
> **Response**, **Validation**, **Errors** (codes beyond the universal set
> in Appendix A — every endpoint can additionally return `VALIDATION_FAILED`,
> `UNAUTHENTICATED`, `FORBIDDEN`, `RATE_LIMITED`, and `INTERNAL_ERROR`, which
> are not re-listed per endpoint), and **Business Rules**.

## 27. Authentication

Base path: `/api/v1/auth`. Maps to `users`, `login_history`
(`DATABASE_ARCHITECTURE.md` §4.1). Fully specified in Sections 4–7 above;
this section is the endpoint reference.

#### POST /auth/register
Ask for a new customer account · Auth: No · Permission: Public
- **Request:** `email`, `password`, `firstName`, `lastName`, `phone?`, `locale?`
- **Response:** 202 `next_step` (`EMAIL_VERIFICATION`), `resend_token`, `expires_at` — the same whether or not the address already has an account; only the email that arrives there differs
- **Validation:** valid email format; new-password rule: 15–128 characters of any kind, not on the blocklist of common passwords and not built from the account's own email or name
- **Errors:** `VALIDATION_FAILED` (422; issue `too_small`, `too_big` or `password_too_common` on the password field), `EMAIL_LIMIT_REACHED` (429), `EMAIL_DELIVERY_UNAVAILABLE` or `EMAIL_DELIVERY_FAILED` (503)
- **Business Rules:** no account exists yet; the details wait for 24 hours

#### POST /auth/register/resend
Send the registration email again · Auth: No · Permission: Public
- **Request:** `resend_token`, `locale?`
- **Errors:** `REGISTRATION_OVER` (404), and the email errors above

#### POST /auth/register/confirm
Create the account from the emailed link and sign in · Auth: No · Permission: Public
- **Request:** `token`, `password` — the password chosen at registration, so that neither the link alone nor somebody else's registration of the address is enough
- **Response:** 201, as a login; the address is confirmed
- **Business Rules:** the site language of this request (`Accept-Language`, §15) becomes the account's `preferred_language_id`, the language of its later emails
- **Errors:** `REGISTRATION_PASSWORD_INCORRECT` (401; the link stops working after ten), `VERIFICATION_LINK_INVALID` (404), `EMAIL_ALREADY_EXISTS` (409, only to the holder of a valid link and password)

#### POST /auth/email-verification/request · POST /auth/email-verification/confirm
Confirm the address of an account that exists already · Auth: Required
- **Request:** `locale?`; then `token`
- **Errors:** `VERIFICATION_LINK_INVALID` (404; also for another account's link), and the email errors above
- **Business Rules:** such an account signs in and works as before; `EMAIL_NOT_VERIFIED` (403) is returned only by `POST /bookings`, `POST /booking-holds`, `POST /partners/applications` and `POST /partners/applications/{id}/submit`. Completing a password reset confirms the address as well

#### POST /auth/login
Authenticate with email/password · Auth: No · Permission: Public
- **Request:** `email`, `password`
- **Response:** `user`, `access_token`, `refresh_token` — or `next_step` (`TWO_FACTOR_VERIFICATION` | `TWO_FACTOR_ENROLLMENT`), `challenge_token`, `expires_at`
- **Validation:** both fields required
- **Errors:** `INVALID_CREDENTIALS` (401, identical for an unknown email and a wrong password), `ACCOUNT_SUSPENDED` (403, only after the correct password)
- **Business Rules:** writes a `login_history` row (success or failure) every attempt; 5 consecutive failures within 15 minutes triggers a temporary lockout (`ACCOUNT_LOCKED`, 423) independent of the general rate limit

#### POST /auth/two-factor/verify
Finish a login with the second factor · Auth: No (challenge) · Permission: Public
- **Request:** `challenge_token`, and either `code` or `recovery_code`
- **Response:** as a login, plus `recovery_codes_remaining` (`null` unless a recovery code was used)
- **Errors:** `TWO_FACTOR_CODE_INVALID`, `TWO_FACTOR_CHALLENGE_EXPIRED`, `TWO_FACTOR_ATTEMPTS_EXCEEDED` (401), `TWO_FACTOR_LOCKED` (423)

#### POST /auth/two-factor/enrollment/start · POST /auth/two-factor/enrollment/confirm
Set up a mandatory second factor during login · Auth: No (challenge) · Permission: Public
- **Request:** `challenge_token`, `setup_code` (issued on the server, `OPERATIONS_ENVIRONMENT_CONFIGURATION.md` §7.1); then `challenge_token`, `code` to confirm
- **Response:** `secret`, `otpauth_uri`; then as a login, plus `recovery_codes` (shown once)
- **Errors:** `TWO_FACTOR_SETUP_CODE_INVALID` (401; counts against the challenge's five attempts), and those of `/two-factor/verify`

#### GET /auth/two-factor
The caller's own second factor · Auth: Required
- **Response:** `is_enabled`, `is_mandatory`, `enabled_at`, `recovery_codes_remaining`

#### POST /auth/two-factor/setup · POST /auth/two-factor/setup/confirm
Enable the second factor or replace the authenticator · Auth: Required
- **Request:** `password`, plus `code` or `recovery_code` if one is enabled; then `challenge_token`, `code`
- **Response:** `challenge_token`, `expires_at`, `secret`, `otpauth_uri`; then `recovery_codes`
- **Business Rules:** the current factor keeps working until the new one is confirmed; confirming ends the account's other sessions

#### POST /auth/two-factor/recovery-codes · POST /auth/two-factor/disable
New recovery codes (the old ones stop working) / turn the factor off · Auth: Required
- **Request:** `password`, and `code` or `recovery_code`
- **Errors:** `TWO_FACTOR_MANDATORY` (403, disabling for a role that requires it), `TWO_FACTOR_NOT_ENABLED` (409)
- **Business Rules:** disabling ends the account's other sessions

#### GET /auth/sessions · DELETE /auth/sessions/:id
List the caller's live sessions / end one of them · Auth: Required
- **Response:** `id`, `is_current`, `user_agent`, `created_at`, `last_used_at`
- **Errors:** `SESSION_NOT_FOUND` (404) — also for another account's session, so its existence is not revealed

#### POST /auth/refresh
Exchange a refresh token for a new access token · Auth: No (token in body) · Permission: Public
- **Request:** `refresh_token`
- **Response:** `access_token`, `refresh_token` (rotated, Section 7)
- **Errors:** `INVALID_REFRESH_TOKEN` (401), `AUTH_TOKEN_REUSE_DETECTED` (401, revokes full token family)

#### POST /auth/logout
End the current session, and with it its refresh and access tokens · Auth: refresh cookie or access token · Permission: Public
- **Request:** none (session identified from the cookie or the token)
- **Response:** `{ "revoked": true }`

#### POST /auth/logout-all
End every session of the account · Auth: Required · Permission: Public
- **Response:** `{ "revoked_count": <int> }`
- **Business Rules:** used after a suspected compromise or a password change

#### POST /auth/forgot-password
Request a password reset email · Auth: No · Permission: Public
- **Request:** `email`
- **Response:** generic success regardless of whether the email exists (`{ "message": "..." }`) — never reveals account existence
- **Errors:** `EMAIL_LIMIT_REACHED` (429; five emails an hour per address, counted alike whether or not it has an account), `EMAIL_DELIVERY_UNAVAILABLE` (503)
- **Business Rules:** rate-limited more aggressively than default (Section 17) to prevent enumeration/abuse

#### POST /auth/reset-password
Complete a password reset · Auth: No · Permission: Public
- **Request:** `reset_token`, `new_password`
- **Errors:** `INVALID_OR_EXPIRED_TOKEN` (401), `WEAK_PASSWORD` (422)
- **Business Rules:** the link works once, also when used several times at the same moment; on success, all existing refresh tokens for the account are revoked (Section 7) and the owner is told by email

#### POST /auth/verify-email · POST /auth/verify-phone
Confirm ownership of email/phone via a code · Auth: Required · Permission: Public
- **Request:** `code`
- **Errors:** `INVALID_OR_EXPIRED_CODE` (401)

#### GET /auth/me
Return the authenticated principal's identity and resolved permissions · Auth: Required · Permission: Public
- **Response:** `user`, `roles`, `permissions`, `partner_scope?` (if applicable)
- **Business Rules:** the canonical endpoint any client calls on app launch to hydrate session state; never cached client-side beyond the access token's own 15-minute lifetime

## 28. Users

Base path: `/api/v1/users`. Maps to `users`, `addresses`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/users` | List/search users | Required | `user.list` (admin) |
| GET | `/users/{id}` | Get a user | Required | Owner or `user.view` |
| PATCH | `/users/{id}` | Update account fields (name, phone, language, currency) | Required | Owner or `user.update` |
| DELETE | `/users/{id}` | Deactivate account (soft delete) | Required | Owner or `user.delete` |
| POST | `/users/{id}/change-password` | Change password (requires current password) | Required | Owner |
| POST | `/users/{id}/suspend` | Admin suspension | Required | `user.suspend` |

**Validation:** the email address of an account cannot be changed yet; an `email` field is ignored. **Notices:** a changed password is announced to the owner by email. **Business Rules:** `DELETE` never removes booking history or reviews — per `DATABASE_ARCHITECTURE.md` §7, historical `bookings` rows are preserved and simply lose their live account association for future logins; `POST /suspend` immediately revokes all refresh tokens (Section 7) and writes an `audit_logs` entry.

## 29. Profiles

Base path: `/api/v1/profiles`. Maps to `user_profiles`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/profiles/me` | Get own extended profile | Required | Owner |
| PATCH | `/profiles/me` | Update extended profile (DOB, avatar, locale) | Required | Owner |
| GET | `/profiles/{user_id}` | Get another user's public profile | Optional | Public (limited fields) |

**Business Rules:** `/profiles/{user_id}` returns only fields the platform considers public (display name, avatar, join date, review count) — never email, phone, or address, regardless of caller's permissions, unless the caller is the owner or has `user.view`.

## 30. Partners

Base path: `/api/v1/partners`. Maps to `partners`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/partners` | List partners | Required | `partner.list` (admin) |
| GET | `/partners/{id}` | Get partner public profile | Optional | Public (profile fields) |
| POST | `/partners` | Apply to become a partner | Required | Public (any authenticated user) |
| PATCH | `/partners/{id}` | Update partner profile | Required | Owner or `partner.update` |
| POST | `/partners/{id}/verify` | Approve/verify a partner application | Required | `partner.verify` (admin) |
| GET | `/partners/{id}/listings` | List a partner's listings | Optional | Public (published only) or Owner (all statuses) |
| POST | `/partners/{id}/webhooks` | Register an outbound webhook (Section 23) | Required | Owner (`partner_admin` role) |
| GET / DELETE | `/partners/{id}/webhooks/{webhook_id}` | Manage a registered webhook | Required | Owner |
| GET | `/partners/{id}/dashboard` | A company's day: requests, arrivals, listings, availability — see "Company dashboard" below | Required | `VIEW_BOOKINGS` in the company; each block by its own capability |
| GET | `/partners/{id}/schedule` | The company's bookings on one day — see "A company's day" below | Required | `VIEW_BOOKINGS` in the company |
| GET | `/partners/{id}/booking-changes` | The latest changes of its bookings | Required | `VIEW_BOOKINGS` in the company |

**Company dashboard (Phase 2.2).** Query: the same `range`, `from` and `to`
as `GET /admin/dashboard`. Days are business days (Asia/Yerevan). A block the
caller's company role may not see is `null`, never `0`.

- `today` and `range` (`key`, `from`, `to`, `previous_from`, `previous_to`).
- `bookings.pending`, `.today`, `.upcoming`: `{ total, items }`. `items` are
  the first few; a pending one has `answer_by`, the moment the request expires
  by itself.
- `bookings.activity` describes the chosen days: `received`, `confirmed` and
  `cancelled` as `{ current, previous }`, `by_status`, and `by_day` with every
  day of the period.
- `listings` (needs `MANAGE_LISTINGS`): `by_status` and `attention`, the
  listings that wait for the company.
- `availability` (needs `VIEW_AVAILABILITY`): `units` and
  `unavailable_today`.

It carries no money: what a company earns is not measured yet.

**A company's day (Phase 2.5).** Reading only, without prices. Titles follow
`Accept-Language`.

- `schedule` takes `date` (`YYYY-MM-DD`, by default today in Asia/Yerevan) and
  returns `today`, `date`, `total` and at most 100 `bookings` that are
  requested, confirmed, completed or marked as a no-show. Each has its
  `phase` on that day (`STARTS`, `CONTINUES` or `ENDS`) and its `items`: unit,
  quantity, guests, hours, pick-up and return.
- `booking-changes` returns the last six changes of status within seven days,
  the newest first. `actor` is `SELF`, `COMPANY`, `GUEST` or `SYSTEM`, never a
  name. A new request is not a change.

**Assigned companies (Phase 2.3).** For the global `MANAGER` role. Every
answer covers the companies assigned to the caller at that moment, and no
other.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/managers/admin/{user_id}` | One manager: companies, `dashboard.counts` (`companies`, `bookings` received by them), `listings_created_count`; without deleted records | Required | `manager.assign` |
| GET | `/managers/mine/companies` | The companies assigned to the caller | Required | `MANAGER` |
| GET | `/managers/mine/dashboard` | Today in all of them | Required | `MANAGER` |
| GET | `/managers/mine/analytics` | Bookings received, by company, status and listing | Required | `MANAGER` |

- `dashboard`: `today` (business day, Asia/Yerevan); `counts` (companies,
  pending requests, bookings today, upcoming bookings, listings that need
  attention, units, units unavailable today); `listings_created_count`;
  `pending` (`total` and the `items` waiting longest, each with its company and
  `answer_by`); `companies`, one entry each with its `bookings`, `listings` and
  `availability`. `counts` are the sums over `companies`. Deleted bookings and
  listings are not counted.
- `analytics` takes `dateFrom`, `dateTo` (business days, both included),
  `companyId`, `listingId` and `statusCode`. A company that is not assigned to
  the caller answers `404`. It returns `total`, `by_company`,
  `bookings_by_status`, `by_listing` (the 20 with most bookings) and
  `booking_value_by_currency`: the value of confirmed and completed bookings,
  never added up across currencies.

**Company standing (Phase 03.1).** A company is *active* when its application
is approved (`verification_status` = `APPROVED`) and it is not suspended
(`moderation_status` is not `FLAGGED`). Only the listings of an active company
are public and take holds and bookings, each still subject to its own approval
and publication. Otherwise the company page, its listings and everything below
them, and new holds and bookings, are `404`; no list, count, map, suggestion,
promotion or sitemap names them.

- `standing` is `ACTIVE`, `SUSPENDED` or `NOT_APPROVED` (also when it is
  suspended as well). It is in `GET /partners/mine`,
  `GET /managers/mine/companies`, the company profile and the admin responses.
- `PATCH /partners/admin/{id}/moderation-status` suspends (`FLAGGED`) and
  restores (`APPROVED`) an approved company; any other is
  `409 COMPANY_NOT_APPROVED`. An approval does not lift a suspension.
- Approving, publishing and reviving a listing of a company that is not active
  is `409 COMPANY_NOT_ACTIVE`.
- No listing and no booking changes its status. Existing bookings are
  confirmed, rejected, cancelled and talked about as before, and the people of
  a company that was approved once keep their workspace.

**Preparation before the approval (Phase 03.2).** A company whose application
is in progress (`verification_status` is `DRAFT`, `PENDING` or
`NEEDS_CHANGES`) is prepared by its people with the rights of their company
role: profile, pictures, staff, listings, units, prices and calendar.

- `GET /partners/mine` returns it, after the companies that were approved at
  least once.
- `POST /listings` accepts it. Its listings may be sent for review, but
  approving one is `409 COMPANY_NOT_ACTIVE` until the company is active.
- Approving the company changes its own status only. Each listing keeps its
  status and still needs its own review.
- Any change of the profile, the description included, moves `updated_at`, so
  a decision sent with an older `seenUpdatedAt` is `409 RECORD_CHANGED`.
- A promotion of a company that is not active cannot start: creating it as
  paid, approving it and resuming it are `409 PROMOTION_COMPANY_NOT_ACTIVE`.

**Decisions, their reasons and who is told (Phase 03.4).**

- `reviewNote` (at most 2000 characters) is required for `REJECTED` and
  `NEEDS_CHANGES` in `PATCH /partners/admin/{id}/verification-status` and for
  `FLAGGED` in `PATCH /partners/admin/{id}/moderation-status`. A missing,
  empty or blank one is `422` and nothing is written. It is written for the
  owner; a note sent with `APPROVED` is not passed on.
- A decision that the company already has is `409 DECISION_ALREADY_MADE`, so
  of several equal requests at once one is carried out.
- The audit log keeps the actor, the status before and after, the reason and
  the time. `suspension_reason` is in the company profile (the owner only) and
  in `GET /partners/admin/{id}`, while the company is suspended.
- After the decision is stored the owner gets a notification and, by their
  preferences, an email: `partner.approved`, `partner.rejected`,
  `partner.needs_changes`, `partner.suspended`, `partner.restored`. The email
  of `partner.suspended` does not depend on the preferences.
- `POST /managers/admin/{user_id}/companies` tells the Manager with
  `manager.company_assigned`. Assigning a company twice is
  `409 ALREADY_ASSIGNED` and tells nobody.

**Several companies and applications (Phase 03.3).** A person may own any
number of companies and have any number of applications open. Each company has
its own record, status, members, history and listings; no request about one
changes another.

- `GET /partners/applications` returns the companies the caller owns, whatever
  their status; `GET /partners/mine` every company they belong to. Both carry
  `verification_status`; `review_note` is for the owner only.
- `POST /partners/applications` is `409 COMPANY_APPLICATION_EXISTS` while the
  same person has an undecided application (`DRAFT`, `PENDING`,
  `NEEDS_CHANGES`) with the same name, in any letter case. Requests of one
  person are handled one after another, so the same form sent several times at
  once makes one company.
- `PATCH /partners/applications/{id}` and `POST …/{id}/submit` accept `DRAFT`,
  `NEEDS_CHANGES` and `REJECTED`, otherwise `409 APPLICATION_NOT_EDITABLE`. A
  rejected company is sent again as the same company: it becomes `PENDING`, its
  earlier decisions stay in the audit log, and a suspension stays in force.
- A rejected company keeps its workspace and prepares listings like one that
  waits. It is not public, and nothing of it can be published or booked.
- `descriptions` is an object with any of `en`, `hy` and `ru`. Each text is
  stored under its own language and a language that is not sent is not
  touched. A text without a language (`description`) is `422`.
- Where a company is shown, a missing description is replaced by the first one
  there is in the order `en`, `hy`, `ru`. The replacement is never stored.
  `GET /partners` takes `locale` for this.

**Company AI (Phase 03.3).** `POST /ai/partner/listings/{id}/*`, and
`POST /ai/assistant` and `/ai/assistant/stream` when they name a company
(`companyId`), its listing or a booking made with it by someone else, need an
active company.
Otherwise they are `403 COMPANY_AI_NOT_AVAILABLE` and no provider is called;
the stream answers with the same JSON error before it starts. The status is
read for every request. Customers asking for themselves, and Admins and
Moderators, are not affected.

**Validation (POST /partners):** `business_name` required; a `legal_name` and tax identifier are required before the partner can publish any listing, though the application itself may be submitted without them (captured as a follow-up step). **Business Rules:** a new partner's `status` starts as `pending_verification`; `POST /verify` is what moves it to `active` and is the trigger that allows `POST /listings` (Section 38) to be published for that partner — drafts are created before it, whatever the decision.

## 31. Organizations

Base path: `/api/v1/organizations`. Maps to `partners` (the account/billing-entity
view of the same table Section 30 exposes as a public-facing profile — these
two modules read and write the *same* underlying resource from two different
perspectives, never two different tables).

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/organizations/me` | Get own organization's account settings (billing, payout details, commission plan) | Required | `partner_owner` role |
| PATCH | `/organizations/me` | Update billing/payout details | Required | `partner_owner` role |
| GET | `/organizations/me/commission-plan` | View assigned commission plan (read-only) | Required | `partner_owner` role |

**Business Rules:** `commission_plan_id` is never editable by the partner
directly (Section 68's Admin module owns commission-plan assignment) — this
module is deliberately read-only for that field, exposing only the resolved
current rate for transparency.

## 32. Employees

Base path: `/api/v1/partners/{partner_id}/employees`. Maps to `partner_employees`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/partners/{partner_id}/employees` | List staff | Required | `partner_owner`, `partner_manager` |
| POST | `/partners/{partner_id}/employees` | Invite a staff member by email | Required | `partner_owner`, `partner_manager` |
| PATCH | `/partners/{partner_id}/employees/{id}` | Change a staff member's role | Required | `partner_owner` |
| DELETE | `/partners/{partner_id}/employees/{id}` | Remove staff access | Required | `partner_owner` |

**Validation:** an invited email that already has any platform account is
linked to it directly; one without triggers the standard registration flow
(Section 27) pre-scoped to that partner. **Business Rules:** a
`partner_owner` role cannot be removed via `DELETE` if it is the partner's
last remaining owner — this is a hard business rule enforced at the API
layer (`LAST_OWNER_CANNOT_BE_REMOVED`, 422), preventing an orphaned
partner account.

**Implemented contract — invitations.** `POST /partners/{id}/staff/invitations`
answers with `invite_url` and `is_email_sent`. `is_email_sent` is `true` only
when the invitation email was handed to the email provider; when it is
`false`, the inviter shares `invite_url` themselves (TD-097).
`POST /partners/invitations/{token}/accept` answers with the new member and
`partner_id`, the company they joined. Inviting the owner or an active employee
of the company is `409 ALREADY_STAFF_MEMBER`, and nothing is sent.

## 33. Roles

Base path: `/api/v1/roles`. Maps to `roles`, `role_user`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/roles` | List all roles | Required | `role.list` (admin) |
| POST | `/roles` | Create a new role | Required | `role.manage` (super_admin only) |
| PATCH | `/roles/{id}` | Update a role's permission set | Required | `role.manage` |
| DELETE | `/roles/{id}` | Retire a role | Required | `role.manage` |
| POST | `/roles/{id}/assign` | Assign a role to a user | Required | `role.assign` |

**Business Rules:** the platform's core global roles (`super_admin`, `admin`,
`moderator`, `customer`) and partner-scoped roles (`partner_owner`,
`partner_manager`, `partner_staff`) are seeded and protected — `DELETE`
against any of these seven is rejected (`PROTECTED_ROLE`, 403) regardless of
caller permission; only custom roles created via this endpoint can be
retired.

## 34. Permissions

Base path: `/api/v1/permissions`. Maps to `permissions`, `permission_role`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/permissions` | List all permission keys, grouped by module | Required | `role.manage` |

**Business Rules:** read-only by design — new permission keys are introduced
through a platform release (a data migration, per
`DATABASE_ARCHITECTURE.md` §15.5's schema-evolution discipline), never
created ad hoc through the API, since a permission key must correspond to
an actual enforcement point already deployed in the codebase.

## 35. Countries

Base path: `/api/v1/countries`. Maps to `countries`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/countries` | List all countries | No | Public |

**Business Rules:** classic offset pagination is permitted here (Section 11
exception) given the small, near-static size of this dataset; response is
aggressively cacheable (Section 18) with a long TTL (hours).

## 36. Regions

Base path: `/api/v1/regions`. Maps to `regions`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/regions?country_id=` | List regions within a country | No | Public |

## 37. Cities

Base path: `/api/v1/cities`. Maps to `cities`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/cities?region_id=` | List cities within a region | No | Public |
| GET | `/cities/search?q=` | Typeahead city search (for search-bar autocomplete, `UI_UX_GUIDELINES.md` §9.2) | No | Public |

**Business Rules:** `/cities/search` is backed by the same search-index
infrastructure as Section 14, not a direct database query, since it must
serve typeahead-speed latency at high frequency.


## 38. Listings

Base path: `/api/v1/listings`. Maps to `listings`, `listing_translations`,
`listing_categories`, `listing_amenities`, `listing_locations`, `media`
(polymorphic). This is the parent resource every module in Sections 40–46
extends — per `BOOKING_ENGINE_ARCHITECTURE.md` §1.1, the engine (and
therefore the API) treats all bookable modules as one resource wearing
different costumes.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/listings` | List/filter listings (authoritative, not search-ranked) | No | Public (published only) or Owner |
| GET | `/listings/search` | Full-text/geo/faceted search (Section 14) | No | Public |
| GET | `/listings/{id}` | Get full listing detail | No | Public (published) or Owner |
| POST | `/listings` | Create a new listing (any `listing_type`) | Required | `listing.create` (verified partner) |
| PATCH | `/listings/{id}` | Update listing fields | Required | Owner or `listing.update` |
| DELETE | `/listings/{id}` | Deactivate a listing (soft delete) | Required | Owner or `listing.delete` |
| POST | `/listings/{id}/submit-for-review` | Partner submission: `DRAFT`/`UNPUBLISHED` → `PENDING_REVIEW` after the readiness check (§38.3) | Required | Owner, assigned Manager or `listing.update` |
| POST | `/listings/{id}/publish` | Direct publish, held to the same readiness check (§38.3) | Required | `listing.publish` (admin only since Step M2B — a partner gets `403`) |
| GET | `/listings/{id}/completeness` | Publication readiness read (§38.3) | Required | Owner, assigned Manager or `listing.update` |
| GET / POST | `/listings/{id}/media` | List / attach media | Required for POST | Owner |
| PATCH / DELETE | `/listings/{id}/media/{media_id}` | Reorder or remove media | Required | Owner |

**Request (POST /listings):** `listing_type` (one of the registered module
keys, Appendix A of `BOOKING_ENGINE_ARCHITECTURE.md`), `partner_id`
(resolved from token for non-admin callers), `base_price`, `currency_id`,
`translations[]` (per-locale `name`/`description`), `category_ids[]`,
`amenity_ids[]`, plus a `type_specific` object whose shape is defined by the
corresponding module section (40–46) — e.g. for `listing_type: "hotel"`,
`type_specific` follows Section 40's schema.

**Validation:** `listing_type` must be a currently registered module key;
`type_specific` is validated against that module's own schema (composed
validation, not hardcoded per listing type in this shared endpoint);
`base_price` non-negative; at least one translation required in the
platform's default locale.

**Errors:** `UNKNOWN_LISTING_TYPE` (422), `INVALID_TYPE_SPECIFIC_FIELDS` (422, with `details` scoped to
the offending nested fields).

**Business Rules:** creation always starts in `status: draft` — a listing
is never publicly visible until `POST /publish` succeeds, and publish is
itself gated on required fields being complete (at least one image, a
complete address/location, and — for bookable-unit-bearing modules — at
least one `bookable_unit` already defined via that module's own endpoint).
`GET /listings` (the plain list, not `/search`) always reflects the
authoritative, current database state and is what the Partner Dashboard
and Admin Panel use — `/search` is what the public-facing search experience
uses and may lag by seconds (`BOOKING_ENGINE_ARCHITECTURE.md` §16.3).

### 38.1 Implemented contract — location and conditional details (Partner Listing Wizard rebuild)

See `docs/PARTNER_LISTING_WIZARD_FIELD_GAP.md` for the research behind it.

**Location (`POST`/`PATCH /listings`, `location`):** `cityId` (a seeded
city — `GET /search/destinations` lists them), optional `addressLine`
(trimmed, at most 255 characters; blank removes it), `latitude`,
`longitude`.

| Case | Status | `field` / `issue` |
|---|---|---|
| `cityId` is not a seeded city | `422` | `location.cityId` / `UNKNOWN_CITY` |
| Publish without a city | `422` | `location.cityId` / `CITY_REQUIRED` |

`GET /listings/{id}` returns `location.address_line`. For a private stay
(`listing_type` `PROPERTY` — apartments, villas, guest houses) it is `null`
unless the caller can manage the listing, matching that listing type's
approximate public map. Every other listing type's address is public.

**Conditional details (`attributeValues`):** a category attribute may depend
on another attribute's option. `GET /listings/metadata` returns this as
`attributes[].depends_on: { attribute_code, option_code }` (otherwise
`null`). For example, a tour's `pickup_details` depends on
`meeting_point_type = HOTEL_PICKUP`, its `end_point_details` on
`end_point_type = ENDS_ELSEWHERE`, and a car's `daily_distance_limit_km`
depends on `mileage_policy = LIMITED`.

- Submitting a dependent while its condition does not hold returns `422`
  `attributeValues.<code>` / `ATTRIBUTE_NOT_APPLICABLE`.
- Changing the controlling answer clears stored dependents that no longer
  apply.
- `{ code, value: null }` (or `optionCodes: []`) clears a stored value.
- A required attribute only counts towards publish readiness while it
  applies.

**Taxonomy delivery:** new attributes, options, amenities, policies and
cities are idempotent seed upserts (`seeds/002`, `006`, `007`). Migration
`0055_category_attribute_conditions` adds the dependency columns. Run
`npm run db:migrate` and then `npm run db:seed` on deploy.

**Listing Detail information depth** (`docs/LISTING_DETAIL_INFORMATION_DEPTH.md`)
adds optional category attributes through the same seed path, with no
schema or response-shape change: tours `guide_type`, `transport_modes`
(multi), `meals_included` (multi), `weather_policy`, `end_point_type` and
`end_point_details` (string, max 255, conditional as above); entertainment
venues `seating_type`. Restaurants, attractions and entertainment venues
may also select the `STEP_FREE_ACCESS` and `ACCESSIBLE_BATHROOM` amenities.
They are written with `attributeValues` like every other attribute,
validated against the category (`422` for another category's attribute or
an unknown option), and returned in `attribute_values` on both the public
and the management shape.

### 38.2 Implemented contract — Listing Detail information (Listing Detail rebuild)

See `docs/LISTING_DETAIL_FIELD_GAP.md` for the research and field matrix
behind these additions.

**Public location precision:** `GET /listings/{id}` returns
`location.location_precision` (`"exact"` or `"approximate"`). A private
stay (`listing_type` `PROPERTY`) seen by a caller who cannot manage it
gets the centre of its 0.01° grid cell — the same point `GET /search/map`
returns — with `address_id` and `address_line` set to `null`. Its
partner, its managers and an admin (`listing.update`) get the stored point
and address (`"exact"`), which is what the Wizard edits. Every other
listing type is `"exact"` for everyone. The stored coordinates are never
changed.

**Public vs management shape (Listing Detail redesign):** a caller who
may manage the listing (its partner's owner, an assigned Manager, or
`listing.update`) gets the full management shape. Everyone else gets the
minimal public shape (`listingDto.js` `toPublicListingResponse`):
`id`, `slug`, `listing_type`, `status` (always `PUBLISHED` here),
`published_at`, `is_indexable`, `translations`, `location`,
`category_ids`, `amenity_ids`, `media`, `attribute_values`,
`policy_values`, `pricing`, `booking_rules`, `rating_average`,
`review_count`, `highlights`, `itinerary_steps`, `included_items`,
`guest_notes`, `faqs` and `company` (public identity only). It never
carries `partner_id`, `moderation_status`, `moderation_notes`,
`is_contact_visible`, `is_featured`, `unpublished_at`, `archived_at`,
`og_image_media_id`, `is_sitemap_included`, `canonical_url`,
`created_at`, `updated_at`, the address row id, or media upload
internals (`moderation_status`, `mime_type`, `file_size_bytes`,
`created_at`).

**Localized place names:** `location.name_translations` lists the city
and country names in every language they exist in
(`[{language_code, city_name, country_name}]`). The page picks its locale
and falls back to `city_name` / `country_name`. These are names only,
never anything more precise than the city.

**Amenity keys:** every amenity in `GET /listings/metadata`
(`amenity_groups[].amenities[]`, `amenity_catalog[]`) carries `key`, a
stable, language-independent code (`WIFI`, `POOL`, `GPS_NAVIGATION`…;
migration `0056`, column `listing_amenities.code`) next to the localized
label in `code`. Clients pick icons and ordering by `key`, never by the
label. Amenity groups are `INTERNET_WORK`, `CLIMATE`, `BEDROOM_LIVING`,
`BATHROOM`, `KITCHEN_LAUNDRY`, `FOOD_DRINK`, `SERVICES`, `WELLNESS`,
`OUTDOOR`, `PARKING_TRANSPORT`, `FAMILY_PETS`, `ACCESSIBILITY`,
`SAFETY_SECURITY`, `ENTERTAINMENT` and `VEHICLE` — the same codes appear
as `group` on the `amenity_ids` options of `GET /search/filters`. Amenity
ids do not change.

**Guest notes — `PATCH /listings/{id}/guest-notes`** (auth; owner, or
`listing.update`): replaces one language's "good to know" notes for a
tour, an attraction / entertainment venue, or a car rental.

```json
{
  "languageCode": "en",
  "notes": [
    { "kind": "BRING", "text": "Comfortable walking shoes" },
    { "kind": "NOT_ALLOWED", "text": "Drones" },
    { "kind": "KNOW_BEFORE", "text": "The monastery asks for covered shoulders" }
  ]
}
```

- `kind`: `BRING` (what to bring), `NOT_ALLOWED`, `KNOW_BEFORE` (know
  before you go). `text`: trimmed, 1–200 characters. At most 10 notes per
  kind. `languageCode` (`en`/`hy`/`ru`) defaults like the other
  per-language content endpoints. An empty `notes` array clears that
  language; other languages are untouched. Notes keep the order sent,
  within their kind.
- The replace runs in one transaction. `200` returns the language's notes
  (`id`, `language_code`, `kind`, `text`).

| Case | Status | `field` / `issue` |
|---|---|---|
| The listing's type takes no guest notes (hotels, stays, restaurants) | `422` | `notes` / `GUEST_NOTES_NOT_APPLICABLE` |
| Unknown `kind`, blank or over-long `text`, more than 10 of one kind | `422` | validation error |
| Not signed in | `401` | |
| Staff of the owning company without `listing.update` | `403` | |
| No relationship to the owning company | `404` | |

`GET /listings/{id}` returns `guest_notes`: every language's notes, each
tagged `language_code` (like `highlights`, `faqs` and `included_items`);
the client picks the current language. Migration
`0056_listing_detail_information` adds `listing_amenities.code` and the
`listing_guest_notes` table.

### 38.3 Implemented contract — publication readiness (Phase A1)

One evaluator (`core/domain/listingPublishReadiness.js`) backs three server
paths. `POST /:id/submit-for-review` and `POST /:id/publish` enforce it, as
does the renewal of a frozen listing. `GET /:id/completeness` reports it. All
of them read the listing as stored at that moment; submission re-reads it
inside the row-locked transaction. Design record:
`docs/LISTING_PUBLISH_VALIDATION_EXCELLENCE.md`.

**Blocking rules** (all pre-existing, none added by A1):

| `field` | `issue` | `section` |
|---|---|---|
| `publicationPeriodDays` | `PUBLICATION_PERIOD_REQUIRED` / `INVALID_PUBLICATION_PERIOD` | `submission` |
| `translations` | `AT_LEAST_ONE_TRANSLATION_REQUIRED` | `basicInfo` |
| `media` | `AT_LEAST_ONE_IMAGE_REQUIRED` | `media` |
| `location` | `COMPLETE_LOCATION_REQUIRED` | `location` |
| `location.cityId` | `CITY_REQUIRED` | `location` |
| `attributeValues.<code>` | `REQUIRED_ATTRIBUTE_MISSING` | `attributes` |
| `policyValues.<code>` | `REQUIRED_POLICY_MISSING` | `policies` |
| `bookableUnits` | `AT_LEAST_ONE_BOOKABLE_UNIT_REQUIRED` | `booking` |
| `bookableUnits.<unitId>.price` | `UNIT_PRICE_REQUIRED` | `booking` |
| `menu.items` | `MENU_ITEM_PRICE_INVALID` | `menu` |
| `pricing.modelCode` | `UNSUPPORTED_PRICING_MODEL` | `booking` |

Notes on the rules:

- `publicationPeriodDays` applies only to a submission or publish request, and only at the listing's first lifecycle-managed submission.
- `location` needs both latitude and longitude.
- `attributeValues.<code>` applies only while the attribute's condition holds.
- `pricing.modelCode` applies only when a price is set.
- `bookableUnits.<unitId>.price` (A1 closure, owner decision) applies to every active unit of a paid listing — every type except a restaurant, whose table reservation is free by contract. A unit passes when it has its own base price or the listing has a price; an explicit listing price of `0` is a valid free service, and a missing price never is. The issue's `params` are `{ unitId, unitLabel }`.
- `menu.items` applies to a restaurant whose active menus have active dishes: each must carry a chargeable price (non-negative, with a currency). The issue's `params` are `{ count }`. A menu is never required.

**Issue shape**, in a `422 VALIDATION_FAILED` `error.details[]` and in
`completeness.issues[]`. The new keys are additive; `field` and `issue` are
unchanged:

```json
{ "field": "policyValues.check_in_time", "issue": "REQUIRED_POLICY_MISSING",
  "section": "policies", "severity": "blocking", "blocking": true,
  "params": { "code": "check_in_time" } }
```

`params` carries codes and counts only — never personal data.

**`GET /listings/{id}/completeness` response:**

| Field | Meaning |
|---|---|
| `is_publish_ready` | no blocking issue (the period, chosen at submission, is excluded) |
| `percent_complete` | `floor(required_passed / required_total × 100)`. **Changed in A1:** it now counts applicable required rules only; Phase 18 added 30 % for optional items. |
| `required_missing` | the blocking issues' `field`s. **Changed in A1:** `pricingModel` became `pricing.modelCode`, and a missing city is reported as `location.cityId`. |
| `recommended_missing` | the suggestions' legacy codes (unchanged) |
| `required_total`, `required_passed` | applicable required rules |
| `requires_publication_period` | whether a submission must carry `publicationPeriodDays` |
| `sections[]` | `{ section, required_total, required_passed }`, wizard order, only sections with a rule |
| `issues[]` | blocking issues (shape above) |
| `recommendations[]` | `{ code, field, section, severity: "recommendation", blocking: false, params }`. Codes: `EXPAND_DESCRIPTION`, `ADD_MORE_PHOTOS`, `ADD_PRICE` (paid listings whose units are all priced), `ADD_AVERAGE_PRICE` (restaurants), `ADD_MENU` (restaurants without dishes), `ADD_HIGHLIGHTS`, `ADD_FAQS`. These are optional and never counted. |

**Submission errors:**

| Status | Code | When |
|---|---|---|
| `422` | `VALIDATION_FAILED` | a readiness issue |
| `409` | `INVALID_STATUS_TRANSITION` | for example a second, concurrent submit — exactly one wins |
| `409` | `LISTING_FROZEN_REQUIRES_RENEWAL` | the listing is frozen and must be renewed instead |
| `403` | — | not the owner or permitted |
| `404` | — | an unknown listing |

While a listing is `PENDING_REVIEW`, every content write returns `409 LISTING_UNDER_REVIEW`:

- `PATCH /listings/:id`;
- listing media;
- highlights, itinerary, included items, guest notes and FAQs;
- the restaurant menu (menus, sections, dishes);
- opening hours;
- bookable-unit register, update, retire, description, amenities and media.

Calendar, blackouts and manual blocks stay editable.

A moderator's `APPROVED` decision (`PATCH /listings/admin/:id/moderation-status`) runs the same readiness check, without the period, before publishing. A refusal is `422` and the listing stays `PENDING_REVIEW`.

Whoever has `listing.moderate` may read the units, menu, catalog and opening hours of a listing that is not public yet: they are part of what is decided.

`GET /listings/:id` in its management shape (owner, assigned manager, staff) and `GET /listings/:id/completeness` respond with `Cache-Control: private, no-store` and `Vary: Authorization`.

### 38.4 Implemented contract — menus and the listing catalog (Phase B5)

Restaurant menu (existing routes, Phase B5 changes):

| Method | Path | Notes |
|---|---|---|
| GET | `/listings/{id}/menu?locale=` | Public; **active menus and active dishes only**, empty sections/menus dropped; items carry `media_url`/`media_thumbnail_url` (the listing's own photos only); `Cache-Control: private, no-cache` |
| GET | `/listings/{id}/menu/manage?locale=` | Owner / assigned Manager / `listing.update`; everything incl. hidden; `private, no-store` |
| PUT | `/listings/menu/{menuId}/sections/order` | `{ orderedIds }` — every section of the menu once (`422 REORDER_MISMATCH`) |
| PUT | `/listings/menu/sections/{sectionId}/items/order` | `{ orderedIds }` — every dish of the section once |
| PATCH | `/listings/menu/items/{itemId}` | `description: null` / `mediaId: null` now clear; `mediaId` must be this listing's photo (`422 MEDIA_NOT_OWNED`) |
| POST / PATCH | `/listings/{id}/menu`, `/listings/menu/{menuId}` | Optional `acceptsPreorders` (boolean, default `true`; migration 0059). `false` publishes the menu for browsing only: it stays in the public read, every menu object carries `accepts_preorders`, and `POST /bookings` refuses its dishes with `422 MENU_ITEM_UNAVAILABLE`. A table reservation without a pre-order is unaffected |

Listing catalog (non-restaurant listings; migration 0058):

| Method | Path | Notes |
|---|---|---|
| GET | `/listings/{id}/catalog?locale=` | Public (published, or the owner's preview); `{ settlement: "PAY_AT_VENUE", sections: [{ id, offering_type, title, title_language_code, items: [{ id, title, description, content_language_code, price_amount (null = display-only), price_currency_code, pricing_basis, is_preorderable, max_quantity_per_booking, is_available, media_url, media_thumbnail_url, dietary_markers }] }] }`; visible content only, no empty section; `private, no-cache` |
| GET | `/listings/{id}/catalog/manage` | Owner / assigned Manager / `listing.update`; `{ listing_type, offering_types, pricing_bases, sections }` with every translation; `private, no-store` |
| POST | `/listings/{id}/catalog/sections` | `{ offeringType: FOOD_BEVERAGE\|SERVICE\|PACKAGE, isActive?, translations: { en?, hy?, ru?: { title } } }` |
| PATCH / DELETE | `/listings/catalog/sections/{sectionId}` | `translations` entries upsert, `null` removes (one must remain); delete only when empty (`409 SECTION_HAS_ITEMS`) |
| PUT | `/listings/{id}/catalog/sections/order` | `{ orderedIds }` |
| POST | `/listings/catalog/sections/{sectionId}/items` | `{ translations: { lang: { title, description? } }, priceAmount?, priceCurrencyCode?, pricingBasis?, isPreorderable?, maxQuantityPerBooking? (1–500), mediaId?, dietaryMarkers?, isActive?, isAvailable? }` |
| PATCH / DELETE | `/listings/catalog/items/{itemId}` | `undefined` keeps, `null` clears; hard delete keeps booking snapshots |
| PUT | `/listings/catalog/sections/{sectionId}/items/order` | `{ orderedIds }` |

Every write: authorization as above, the Phase A1 under-review lock
(`409 LISTING_UNDER_REVIEW`), and `422` issues `CATALOG_NOT_SUPPORTED`
(restaurant), `OFFERING_TYPE_NOT_ALLOWED`, `PRICING_BASIS_NOT_ALLOWED`,
`EXTRA_PRICE_REQUIRED` (pre-orderable without a price; 0 is free),
`DIETARY_MARKERS_NOT_APPLICABLE` (non-food), `MEDIA_NOT_OWNED`,
`TRANSLATION_REQUIRED`, `CURRENCY_REQUIRED`, `UNKNOWN_CURRENCY`. Readiness
(§38.3) adds `EXTRA_PRICE_INVALID` (section `catalog`) for a visible
pre-orderable item with an unusable price; the catalog itself is optional.

## 39. Properties

Base path: `/api/v1/properties`. A convenience, read-only aggregation over
`listings` filtered to the lodging-type modules (Hotels, Vacation Houses,
Apartments, Camping) — not a separate table.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/properties` | List/filter across all lodging-type listings | No | Public |
| GET | `/properties/{id}` | Get lodging-type listing detail (identical shape to `GET /listings/{id}` for those types) | No | Public |

**Business Rules:** exists purely so a frontend building a unified "Stays"
experience does not need to separately call Hotels, Vacation Houses, and
Camping endpoints and merge results client-side — it is equivalent to
`GET /listings?listing_type=hotel,vacation_house,apartment,camping`
pre-composed as a named, documented endpoint for that common case.

## 40. Hotels

Base path: `/api/v1/hotels`. Maps to `hotels`, `hotel_room_types`,
`hotel_rooms` (`DATABASE_ARCHITECTURE.md` §4.4). A hotel is a `listings` row
with `listing_type = "hotel"`; this module manages its extension data and
inventory structure.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/hotels/{listing_id}` | Get hotel-specific attributes (star rating, check-in/out times) | No | Public |
| PATCH | `/hotels/{listing_id}` | Update hotel-specific attributes | Required | Owner |
| GET / POST | `/hotels/{listing_id}/room-types` | List / create room types | Required for POST | Owner |
| PATCH / DELETE | `/hotels/{listing_id}/room-types/{id}` | Update / retire a room type | Required | Owner |
| GET / POST | `/hotels/{listing_id}/room-types/{id}/rooms` | List / create individual rooms | Required for POST | Owner |
| DELETE | `/hotels/{listing_id}/rooms/{id}` | Retire a room | Required | Owner |

**Business Rules:** creating a room (`POST .../rooms`) is what creates the
corresponding `bookable_units` row (`BOOKING_ENGINE_ARCHITECTURE.md`
Appendix A) — this endpoint is a thin, module-specific wrapper around the
shared bookable-unit creation the Availability module (Section 49) reads
from; a room cannot be booked until it exists here, and retiring a room
here immediately removes it from future availability (existing confirmed
bookings against it are unaffected).

## 41. Vacation Houses

Base path: `/api/v1/vacation-houses`. Maps to `vacation_houses`. Applies
identically to Apartments and Camping, which share the same 1:1
shared-primary-key extension pattern (`BOOKING_ENGINE_ARCHITECTURE.md`
Appendix A) under their own `listing_type` values and, where a dedicated
extension table is warranted, their own module path
(`/api/v1/apartments`, `/api/v1/camping`) — documented here once since the
endpoint shape is identical across all three.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/vacation-houses/{listing_id}` | Get whole-property attributes (bedrooms, bathrooms, max guests) | No | Public |
| PATCH | `/vacation-houses/{listing_id}` | Update whole-property attributes | Required | Owner |

**Business Rules:** unlike Hotels, a vacation house/apartment/campsite
typically has exactly **one** `bookable_unit` per listing (the whole
property or single site) — created automatically when the listing is
published (Section 38) rather than through a separate sub-resource, since
there is no room-type hierarchy to manage.

## 42. Restaurants

Base path: `/api/v1/restaurants`. Maps to `restaurants`, `restaurant_tables`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/restaurants/{listing_id}` | Get cuisine, price tier, seating attributes | No | Public |
| PATCH | `/restaurants/{listing_id}` | Update restaurant attributes | Required | Owner |
| GET / POST | `/restaurants/{listing_id}/tables` | List / create bookable tables | Required for POST | Owner |
| PATCH / DELETE | `/restaurants/{listing_id}/tables/{id}` | Update / retire a table | Required | Owner |

**Business Rules:** each table is a `bookable_unit` using Availability
Algorithm 2 (time-slot, exclusive — `BOOKING_ENGINE_ARCHITECTURE.md` §4.2);
`capacity` on a table constrains the `party_size` accepted by Booking
Holds (Section 48) for that unit.

## 43. SPA

Base path: `/api/v1/spa`. Maps to `spas`, `spa_services`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/spa/{listing_id}` | Get facility attributes | No | Public |
| PATCH | `/spa/{listing_id}` | Update facility attributes | Required | Owner |
| GET / POST | `/spa/{listing_id}/services` | List / create bookable services (each a `bookable_unit`) | Required for POST | Owner |
| PATCH / DELETE | `/spa/{listing_id}/services/{id}` | Update / retire a service | Required | Owner |

**Business Rules:** `duration_minutes` on a service directly parameterizes
the time-slot width the Availability Engine reserves (Algorithm 2); changing
it does not retroactively resize already-confirmed bookings.

## 44. Car Rentals

Base path: `/api/v1/car-rentals`. Maps to `car_rentals`, `vehicle_categories`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/car-rentals/{listing_id}` | Get vehicle attributes (make, model, transmission, seats) | No | Public |
| PATCH | `/car-rentals/{listing_id}` | Update vehicle attributes | Required | Owner |
| GET | `/car-rentals/categories` | List vehicle category reference data | No | Public |

**Business Rules:** uses Availability Algorithm 1 (exclusive, daily grain)
with an additional pickup-time/drop-off-time component captured at the
`booking_items` level (Section 47) rather than the calendar-row level,
since pickup/drop-off hour does not itself need its own calendar row —
only the date range needs exclusivity; the specific hour is a
booking-instance detail validated against the listing's operating hours.

## 45. Tours

Base path: `/api/v1/tours`. Maps to `tours`, `tour_departures`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/tours/{listing_id}` | Get tour attributes (duration, difficulty, group size) | No | Public |
| PATCH | `/tours/{listing_id}` | Update tour attributes | Required | Owner |
| GET / POST | `/tours/{listing_id}/departures` | List / schedule departures | Required for POST | Owner |
| PATCH / DELETE | `/tours/{listing_id}/departures/{id}` | Reschedule / cancel a departure | Required | Owner |

**Validation (POST departures):** `departure_at` must be in the future;
`seats_available` must not exceed the tour's configured `max_group_size`.
**Business Rules:** each departure is a `bookable_unit` using Algorithm 2
(small, seat-assigned groups) or Algorithm 3 (large, capacity-only groups)
per the tour's configured seating mode (Appendix A of
`BOOKING_ENGINE_ARCHITECTURE.md`); `DELETE` on a departure with existing
confirmed bookings requires confirmation and triggers the Cancellation
Engine's partner-initiated path (`BOOKING_ENGINE_ARCHITECTURE.md` §9.5,
100% refund) for every affected booking rather than a silent removal.

## 46. Events

Base path: `/api/v1/events`. Maps to `events`, `event_sessions`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/events/{listing_id}` | Get event attributes | No | Public |
| PATCH | `/events/{listing_id}` | Update event attributes | Required | Owner |
| GET / POST | `/events/{listing_id}/sessions` | List / create sessions | Required for POST | Owner |
| PATCH / DELETE | `/events/{listing_id}/sessions/{id}` | Update / cancel a session | Required | Owner |

**Business Rules:** identical seating-mode duality and cancellation
behavior as Tours (Section 45); general-admission sessions use Algorithm 3,
assigned-seating sessions use Algorithm 4.


## 47. Bookings

Base path: `/api/v1/bookings`. Maps to `bookings`, `booking_items`,
`booking_guests`, `booking_status_history`
(`DATABASE_ARCHITECTURE.md` §4.8). This module is the API surface over the
status machine defined in `BOOKING_ENGINE_ARCHITECTURE.md` §3 — every
transition documented there is one of the endpoints below.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/bookings` | List own bookings ("My Trips") | Required | Owner |
| GET | `/bookings` (partner/admin scope) | List bookings for a partner's listings, or platform-wide | Required | `booking.list` (partner-scoped) or `booking.list.all` (admin) |
| GET | `/bookings/{id}` | Get full booking detail, including items and status history | Required | Owner, Partner (of an included listing), or `booking.view` |
| POST | `/bookings/{id}/cancel` | Cancel a booking (Section 9 of the Booking Engine doc) | Required | Owner or `booking.cancel` |
| POST | `/bookings/{id}/check-in` | Check in (Section 12 of the Booking Engine doc) | Required | Partner staff or `booking.check-in` |
| POST | `/bookings/{id}/check-out` | Check out, settle extra charges (Section 13) | Required | Partner staff or `booking.check-out` |
| GET / POST | `/bookings/{id}/guests` | List / add traveler details to a booking item | Required | Owner |

**Response (GET /bookings/{id}):** `id`, `status`, `total_amount`,
`currency_id`, `items[]` (each with `bookable_unit`, `listing_summary`,
`date_from`/`date_to` or `slot_start`/`slot_end`, `unit_price`,
`rate_plan`), `status_history[]` (每 entry: `from_status`, `to_status`,
`changed_by`, `created_at`), `invoice_id`.

**For the company (Phase 2.2).** `GET /bookings?partnerId=` also takes
`listingId`, `keyword` (reference, guest name, the contact left for the
booking, or listing title — never the account's own address), `from`/`to`
(nights or days the stay touches, with or without `unitId`) and
`createdFrom`/`createdTo` (business days it was made on). Its rows, and
`GET /bookings/{id}` for the company and staff, add `customer_display_name`
and `listing_title`; the single booking adds `answer_by`, until when the
company can answer a request (`null` once it did). A customer reads the
place and the company by name, but gets no `customer_display_name`, neither
in the list nor in the single booking.

**For the customer (Phase 2.6).** `GET /bookings` without a scope lists the
caller's own bookings. It takes `group` — `requests` (nobody has answered
yet), `upcoming` (confirmed and not over), `past` (took place, or its days
are over) or `closed` (rejected, cancelled or expired) — with `status`,
`sort` (`newest` | `oldest` by request, `soonest` by the first day),
`limit` and `cursor`; `Accept-Language` chooses the listing titles. A row
tells what was booked without opening it: `listing_title`, `listing_slug`,
`listing_cover_url`, `listing_is_public`, `listing_category_slug`,
`partner_display_name`, `unit_label`, `bookable_unit_type`, the days and
hours, `quantity`, `guest_count`, `item_count`, `has_menu_preorder` and
`has_extras`. The single booking carries the same listing fields and
`answer_by`.

**POST /bookings/{id}/cancel — Request:** `reason?` (free text, optional,
support/analytics only). **Response:** updated `booking` plus a
`refund_summary` object (`refund_percentage`, `refund_amount`,
`policy_tier_applied` — the exact output of
`BOOKING_ENGINE_ARCHITECTURE.md` §9.2's resolution algorithm, returned
transparently rather than only implied).
**Errors:** `BOOKING_NOT_CANCELLABLE` (409, already terminal),
`ALREADY_CHECKED_IN` (409, routes to the Late Cancellation path per §9.4
rather than failing outright — the cancellation still succeeds, with
`policy_tier_applied: "late_cancellation"`).
**Business Rules:** this endpoint is the API entry point to the entire
Cancellation Engine (§9) — it never accepts a client-supplied refund amount;
the amount is always server-computed from the listing's policy.

**POST /bookings/{id}/check-in — Request:** `method` (`qr` | `pin` |
`manual`), `code?` (required for `qr`/`pin`), `booking_item_id?` (for
multi-item bookings, which item is being checked in — a Mixed Booking's
hotel room and rental car check in independently).
**Errors:** `INVALID_OR_EXPIRED_CODE` (401), `TOO_EARLY_FOR_CHECK_IN`
(409), `BOOKING_NOT_CONFIRMED` (409). **Business Rules:** implements
`BOOKING_ENGINE_ARCHITECTURE.md` §12.3's validation exactly; a QR/PIN code
is single-use and invalidated on this call's success regardless of method.

**POST /bookings/{id}/check-out — Request:** `extra_charges[]?` (each:
`description`, `amount`), `damage_note?`, `late_checkout?` (boolean).
**Response:** updated `booking`, updated `invoice` reflecting any new
`invoice_items`. **Business Rules:** implements §13.1; a `late_checkout`
request is validated against the next confirmed booking on the same unit
(re-running Availability, §4.2) before being granted — rejected with
`LATE_CHECKOUT_CONFLICT` (409) if it would collide.

## 48. Booking Holds

Base path: `/api/v1/booking-holds`. Maps to `reservation_holds`. The API
surface over `BOOKING_ENGINE_ARCHITECTURE.md` §5 in its entirety — every
endpoint here requires `Idempotency-Key` (Section 22).

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| POST | `/booking-holds` | Create a hold on one or more bookable units (Mixed Booking supported) | Required | Public (any authenticated customer) |
| GET | `/booking-holds/{id}` | Get hold status and remaining TTL | Required | Owner |
| POST | `/booking-holds/{id}/confirm` | Convert a hold into a confirmed booking, attaching payment | Required | Owner |
| DELETE | `/booking-holds/{id}` | Voluntarily release a hold before it expires | Required | Owner |

**Request (POST /booking-holds):** `items[]`, each: `bookable_unit_id`,
`date_from`/`date_to` **or** `slot_start`/`slot_end` (per the unit's
granularity), `party_size`, `rate_plan_id?`.
**Response:** `id`, `status: "held"`, `expires_at` (now + 15 minutes,
`BOOKING_ENGINE_ARCHITECTURE.md` §5.2), `items[]` with each item's
`resolved_price` (full Pricing pipeline output, Section 51), `total_amount`.
**Validation:** every `bookable_unit_id` must belong to a currently
published listing; `party_size` within the unit's configured bounds
(Section 11.3 of the Booking Engine doc).
**Errors:** `AVAILABILITY_CONFLICT` (409 — the unit was claimed between
the client's last availability check and this request, §5.5),
`BLACKOUT_DATE` (422, §11.5), `HOLD_LIMIT_EXCEEDED` (429 — a per-customer
cap on simultaneous open holds, preventing inventory hoarding).
**Business Rules:** every item in the request is evaluated and locked
within **one** database transaction (§4.3's Mixed Booking guarantee) — a
conflict on any single item fails the entire hold request; no partial
hold is ever created.

**Base customer-hold contract (Step L6.2E, implemented):** checked before
any capacity is reserved; each rejection is `422 VALIDATION_FAILED` with
`details[{ field: 'items', issue }]` and reserves nothing.

| `issue` | When |
|---|---|
| `ZERO_NIGHT_STAY` | a `HOTEL_ROOM`/`PROPERTY_UNIT` hold with `dateFrom === dateTo` — a stay is `dateTo > dateFrom` nights |
| `INCOMPLETE_RENTAL_INTERVAL` | a `VEHICLE` hold without both `startTime` (pickup) and `endTime` (return) |
| `RETURN_NOT_AFTER_PICKUP` | a `VEHICLE` return not after its pickup |
| `RESERVATION_TIME_REQUIRED` | a `RESTAURANT_TABLE` hold without `startTime` |
| `RESERVATION_OUTSIDE_OPENING_HOURS` | a `RESTAURANT_TABLE` hold whose `dateFrom` + `startTime` is outside the listing's published weekly hours. A window is `[opensAt, closesAt)`; one with `closesAt <= opensAt` runs past midnight, so its tail belongs to the next calendar date (Friday 18:00–02:00 accepts Saturday 01:30, not Saturday 02:00). A restaurant with no published hours is not restricted (docs/BOOKING_WIDGET_REBUILD.md §10) |
| `BOOKING_IN_PAST` | the booking starts before now, in Asia/Yerevan business time on the DB clock — a timed start (pickup, reservation time, a departure's `time_slot_start`) against the current time, a date-only start (lodging, untimed departures) only once its date is before today's Asia/Yerevan date |

Only a **published** listing's units can be held or booked: a unit of a
draft, unpublished or rejected listing answers `404 NOT_FOUND`, exactly as
its public detail does, so its existence is not revealed. An expired listing
keeps its `409 LISTING_NOT_BOOKABLE` (docs/BOOKING_WIDGET_REBUILD.md §12).

Untimed tour/attraction departures stay date-only. `expires_at` is DB UTC
(`UTC_TIMESTAMP(3)`) plus the configured hold TTL, independent of the API
host's timezone. Partner inventory writes (manual blocks, external
reservations, CSV import, connector sync) are not customer holds and are
not subject to this contract.

**Partner booking rules (Step L6.2F, implemented):** every customer hold is
also checked against the listing's own `bookingRules` (`listing_booking_rules`),
on the same DB clock and before any capacity is reserved
(`core/domain/bookingRuleEvaluation.js`). Each violation is a `422
VALIDATION_FAILED` detail on `items`; a request with several items is
rejected whole — nothing is held for any of them.

| Rule | Applies to | Meaning | `issue` (metadata) |
|---|---|---|---|
| `minimumStayNights` / `maximumStayNights` | HOTEL, PROPERTY | lodging nights = `dateTo − dateFrom` (checkout excluded) | `MINIMUM_STAY_NOT_MET` (`minimum`, `unit: "nights"`) / `MAXIMUM_STAY_EXCEEDED` (`maximum`, `unit: "nights"`) |
| same fields | CAR_RENTAL | inclusive rental days = `dateTo − dateFrom + 1`; pickup/return times never change the count | same issues with `unit: "days"` |
| same fields | RESTAURANT, TOUR, ATTRACTION | ignored, even when a legacy value is stored | — |
| `advanceBookingMinHours` | every type | the start must be at least N hours after now; the exact boundary is accepted; `0` = no lead time | `BOOKING_TOO_SOON` (`minimumHours`) |
| `advanceBookingMaxDays` | every type | a calendar-day horizon: the start date must be on or before today (Asia/Yerevan) + N; `0` = today only | `BOOKING_TOO_FAR_AHEAD` (`maximumDays`) |

`null` means no restriction. The start is the pickup time (VEHICLE), the
reservation time (RESTAURANT_TABLE), the unit's `time_slot_start` (a timed
TOUR_DEPARTURE), otherwise 00:00 Asia/Yerevan on `dateFrom` (lodging,
untimed departures/sessions — the free-text `check_in_time` policy is never
parsed). Partner inventory writes bypass the rules. **An active hold keeps
the rules it was granted under:** `POST /bookings` never re-checks the
Partner's rules (a rule edit during the hold's lifetime can't fail its
checkout); it only refuses a booking whose start has already passed
(`BOOKING_IN_PAST`), rolling back so the hold stays active.

**Unsupported pricing model (Step L6.2H1):** a listing whose stored pricing
model its category no longer offers (legacy `PER_HOUR`) is refused at hold
creation and at booking conversion — `422` `pricingModel` /
`UNSUPPORTED_PRICING_MODEL_FOR_BOOKING`, nothing reserved (§51.1).

**Departure people count (Step L6.2H3B):** a `TOUR_DEPARTURE` hold's `quantity`
is the one authoritative number of people (§51.3). `POST /bookings` may omit
`items[].guestCount` for a departure; if sent it must equal the held quantity,
or it is a `422` `items` / `TRAVELER_COUNT_MISMATCH` — no booking is created
and the hold (with the places it holds) stays active.

**Restaurant reservation (Step L6.2H2B):** a `RESTAURANT_TABLE` hold is exactly
one reservation — `quantity` other than 1 is a `422` `items` /
`RESERVATION_QUANTITY_NOT_SUPPORTED`, raised before any capacity, ledger or
hold write (§51.2).

**Server quote and accepted quote (Step L6.2H4, implemented):** every held item
in the `POST /booking-holds` response carries the server's quote for exactly
what it holds, and the batch carries its total (§51.4):

```json
{ "items": [{ "hold_ids": [101, 102], "quantity": 2,
              "quote": { "unit_price_amount": "8000.00", "total_amount": "16000.00", "currency": "AMD" } }],
  "quote_total": { "amount": "16000.00", "currency": "AMD" },
  "expires_at": "…" }
```

`quote` is `null` when the unit has no complete single-currency price (the hold
is still granted; booking it is `PRICING_INCOMPLETE` /
`PRICING_CURRENCY_MISMATCH`); `quote_total` is `null` when any item has no
quote or the items' currencies differ. `POST /bookings` requires, per item,
the quote the customer accepted:

| Field | Rule (`422` when broken) |
|---|---|
| `items[].expectedTotalAmount` | required string, exactly two decimals, no sign/exponent/leading zero, within `DECIMAL(12,2)` (`"16000.00"`, `"0.00"`); a JSON number is rejected, never coerced |
| `items[].expectedCurrency` | required, 3 uppercase letters, and a configured currency — otherwise `items.<n>.expectedCurrency` / `UNKNOWN_CURRENCY`, before any hold is touched |

The accepted quote is **compared, never charged**. Inside the booking
transaction the server consumes the holds (row-locked), recomputes every
item's canonical price and continues only if each item's amount **and**
currency equal the accepted quote exactly. Otherwise:

```json
409 { "error": { "code": "PRICE_CHANGED", "message": "The price changed while you were booking.",
  "details": [ { "field": "items.0", "issue": "PRICE_CHANGED",
                 "unit_price_amount": "15000.00", "total_amount": "30000.00", "currency": "AMD" } ],
  "request_id": "…" } }
```

- One detail per request item (`PRICE_CHANGED` or `PRICE_UNCHANGED`), so the
  client can rebuild the whole current quote; no price-source internals.
- Raised for increases **and** decreases, unit prices, calendar prices and
  currency changes, and for a tampered amount or currency.
- Nothing is written: no booking, item, history or audit row. The transaction
  rolls back, so every hold — and the capacity it holds — stays active.
- The customer must accept the returned quote and submit again. If the hold
  expires meanwhile, the retry is `409 HOLD_EXPIRED`; nothing is recreated.
- Holds are consumed and expiry is checked before prices, and listing
  bookability before the comparison, so an expired hold or unbookable listing
  answers with its own error rather than a re-quote.

**Restaurant menu pre-order (docs/BOOKING_WIDGET_REBUILD.md §5):** a
`RESTAURANT_TABLE` item may carry dishes from the restaurant's own menu,
paid at the restaurant and never charged on the platform:

| Field | Rule (`422` when broken) |
|---|---|
| `items[].menuSelections` | optional; 1–30 lines of `{ menuItemId: positive int, quantity: int 1–500 }`, no dish twice (Phase B5: 500 is a technical ceiling; the restaurant confirms what it can serve) |
| `items[].expectedMenuSubtotalAmount` | required with `menuSelections`; the two-decimal string the customer saw |
| `items[].expectedMenuCurrency` | required with `menuSelections`; 3-letter code |

Inside the booking transaction every dish is read again from the listing's
active menus and active dishes and priced from the menu; client titles or
prices do not exist in the contract.

- `422 MENU_PREORDER_NOT_SUPPORTED` — the item is not a restaurant table.
- `422 MENU_ITEM_UNAVAILABLE` — one detail per dish
  (`{ "field": "items", "issue": "MENU_ITEM_UNAVAILABLE", "menuItemId": 7 }`):
  inactive, in an inactive menu, deleted, or another restaurant's dish.
- `422 MENU_CURRENCY_MISMATCH` — the dishes are priced in different currencies.
- `409 MENU_PRICE_CHANGED` — the menu subtotal or currency differs from the
  confirmed one; `details` is `{ lines: [{ menu_item_id, title, quantity,
  unit_price_amount, line_total_amount, currency }], subtotal_amount,
  currency }`. Nothing is written and the holds stay; the customer accepts
  the current lines and submits again.

The booking's total is unchanged (a free reservation stays `0.00`,
`payment_required: false`). Every booking item response gains
`menu_preorder` — `null`, or `{ lines: [{ menu_item_id (null once the dish
is deleted), title, section_title, language_code, quantity,
unit_price_amount, line_total_amount }], subtotal_amount, currency,
payment: "PAY_AT_VENUE" }` — an immutable snapshot taken at booking time.

**Optional extras (Phase B5, docs/MENU_SERVICE_CATALOG_EXCELLENCE.md):** an
item of any non-restaurant listing may request items of the listing's own
catalog (§38.4), settled at the venue and subject to the partner's
confirmation — never charged on the platform:

| Field | Rule (`422` when broken) |
|---|---|
| `items[].extraSelections` | optional; 1–30 lines of `{ catalogItemId: positive int, quantity: int 1–500 }`, no item twice |
| `items[].expectedExtrasSubtotalAmount` | required with `extraSelections`; the two-decimal string the customer saw |
| `items[].expectedExtrasCurrency` | required with `extraSelections`; 3-letter code |
| `locale` (top level) | optional `en`/`hy`/`ru`; the language the snapshot titles are stored in |

Each line is priced on the server: `unit price × quantity × multiplier`, the
multiplier being 1 (per item / per booking), the people (per person — a
departure's held seats), the checkout-exclusive nights (per night), people ×
nights, or the inclusive calendar rental days (per day). Per booking / per
person / per person per night fix the quantity at 1.

- `422 EXTRAS_NOT_SUPPORTED` — a restaurant table (its dishes are its pre-order).
- `422 EXTRA_UNAVAILABLE` (`catalogItemId` per detail) — display-only,
  hidden, paused, unpriced or another listing's item.
- `422 EXTRA_QUANTITY_INVALID` — above the partner's per-booking limit, or
  more than 1 on a fixed basis.
- `422 EXTRA_NOT_APPLICABLE` / `EXTRA_GUEST_COUNT_REQUIRED` — the basis does
  not apply to this booking, or a per-person basis without `guestCount`.
- `422 EXTRA_CURRENCY_MISMATCH` — items in different currencies.
- `409 EXTRAS_PRICE_CHANGED` — `details` is `{ lines: [{ catalog_item_id,
  title, pricing_basis, quantity, multiplier, unit_price_amount,
  line_total_amount, currency }], subtotal_amount, currency }`; holds stay.

The booking total is unchanged. Every booking item response gains `extras` —
`null`, or `{ lines: [{ catalog_item_id (null once deleted), offering_type,
title, section_title, language_code, pricing_basis, quantity, multiplier,
unit_price_amount, line_total_amount }], subtotal_amount, currency,
payment: "PAY_AT_VENUE" }` — an immutable booking-time snapshot.

**One hold, one winner (Step L6.2H4):** booking conversion, customer release
(`DELETE /booking-holds`) and the expiry sweep each row-lock the hold rows
(`SELECT … FOR UPDATE`, on the operation's own transaction) before acting, and
require every locked row to be deleted. Two simultaneous `POST /bookings` of one
hold create exactly one booking (the other is `409 HOLD_EXPIRED`); a release and
a booking racing on one hold serialize, so capacity is never both booked and
restored; the expiry sweep skips (`SKIP LOCKED`) a hold another operation is
acting on.

**Hourly hotel stay (Step L6.3B):** an item with `bookingMode: "HOURLY"` on a
room that offers hourly stays holds whole hours on one date
(`dateFrom === dateTo`, `startTime`, `endTime`, `quantity` = rooms), priced as
the hourly rate × hours × rooms. Its own contract — validation issues,
time-overlap inventory and release semantics — is §49.3. Every item without
it is the unchanged nightly stay; the response echoes `booking_mode`.

**Request (POST /booking-holds/{id}/confirm):** `payment_method_id` (or
`payment_token` for a not-yet-saved method), `coupon_code?`,
`wallet_amount?` (Section 8.3).
**Response:** the created `booking` (Section 47's shape), `status:
"confirmed"` (or `"reserved"` for delayed-capture policies, §8.2).
**Errors:** `HOLD_EXPIRED` (409 — the 15-minute window lapsed; client must
restart from Availability), `PAYMENT_FAILED` (402, with a nested
`payment_error` detail from Section 57), `COUPON_INVALID` (422).
**Business Rules:** this single endpoint executes the entire
Reserved/Pending → Confirmed transaction described in
`BOOKING_ENGINE_ARCHITECTURE.md` §3.3 and §15.3 — hold deletion, calendar
commitment, invoice generation, and notification enqueueing all happen
atomically as one API call's side effect; the client never orchestrates
these steps individually.

## 49. Availability

Base path: `/api/v1/availability`. Maps to `availability_calendar`,
`reservation_holds`. Read-only; the authoritative check described in
`BOOKING_ENGINE_ARCHITECTURE.md` §4.5 — distinct from, and never backed by,
the search index (Section 14).

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/availability?bookable_unit_id=&date_from=&date_to=` | Real-time availability check for one unit over a range | No | Public |
| POST | `/availability/batch` | Check multiple units at once (e.g., an entire hotel's room types for a date range) | No | Public |

**Response:** per date (or per slot, for time-grain units): `status`
(`available` | `booked` | `held` | `blocked`), and, for shared-capacity
units, `quantity_available`.
**Business Rules:** this endpoint is what backs the customer calendar
component's live availability rendering (`UI_UX_GUIDELINES.md` §9.2); it is
explicitly documented as **advisory at read time** — the only fully
authoritative check happens inside `POST /booking-holds` itself
(Section 5.5 of the Booking Engine doc), so a client must never assume a
green calendar day guarantees a subsequent hold will succeed.

### 49.1 Bookable units — listing type → unit model

`POST /availability/units` registers a unit; `PATCH /availability/units/{id}`
edits one; `PATCH …/{id}/description`, `PATCH …/{id}/amenities` and
`POST …/{id}/media` manage room details. The listing type decides the one
unit type it may register (`core/domain/listingTypeBookableUnitTypes.js`):

| Listing type | Unit type | Notes |
|---|---|---|
| `HOTEL` | `HOTEL_ROOM` | one unit per room type |
| `PROPERTY` | `PROPERTY_UNIT` | |
| `RESTAURANT` | `RESTAURANT_TABLE` | |
| `TOUR` | `TOUR_DEPARTURE` | |
| `ATTRACTION` | `TOUR_DEPARTURE` | attractions and entertainment venues |
| `CAR_RENTAL` | `VEHICLE` | exactly one unit; its capacity is the fleet size |

Type-specific fields follow the unit type
(`core/domain/bookableUnitFieldApplicability.js`): `maxGuests` and
`bedConfiguration` apply to `HOTEL_ROOM` and `PROPERTY_UNIT`;
`timeSlotStart`/`timeSlotEnd` to `TOUR_DEPARTURE`; `roomSizeSqm`,
`bathroomType`, `viewType`, `smokingPolicy`, `mealPlan` and room description,
amenities and photos to `HOTEL_ROOM` only. A unit's type never changes, so an existing
unit is judged by its own stored type. Every rejection is a `422
VALIDATION_FAILED` raised before any write:

| `details[].field` | `details[].issue` | When |
|---|---|---|
| `bookableUnitType` | `UNIT_TYPE_NOT_ALLOWED` | the unit type doesn't match the listing type |
| `bookableUnitType` | `ONE_VEHICLE_PER_LISTING` | a second, different active unit on a Car Rental listing (an identical re-registration still returns the existing unit; a retired unit doesn't count, so it can be replaced). Registration is serialized on the listing row, so concurrent requests can never create a second vehicle |
| the field sent | `NOT_APPLICABLE_FOR_UNIT_TYPE` | a type-specific field the unit type doesn't use |
| `bookableUnitType` | `ROOM_DETAILS_NOT_APPLICABLE` | adding a description, amenities or a photo to a non-`HOTEL_ROOM` unit (clearing or removing stays allowed) |

**Hotel room details (Step L6.3A).** What a guest compares rooms by, all
structured codes (never localized text), returned by the owner and public
unit DTOs (`null` when unstated, and always `null` on non-room units):

| Field (request → response) | Contract |
|---|---|
| `bedConfiguration` → `bed_configuration` | The room's sleeping setup: `[{ type, count }]`, one entry per type from `SINGLE`, `DOUBLE`, `QUEEN`, `KING`, `TWIN`, `SOFA_BED`, `BUNK`, `EXTRA_BED`, `CHILD_BED`, `CRIB` (`EXTRA_BED`, `CHILD_BED` and `CRIB` are separate options; age rules and charges stay hotel policy). `count` is a JSON integer 0–20 — strings, fractions, negatives, a repeated type or an unknown type are a `422`. Zero entries are dropped, and a setup with none left is stored as `null`. Bed counts never redefine `maxGuests`, which stays the occupancy limit |
| `mealPlan` → `meal_plan` | The room's board basis: `NO_MEALS`, `BREAKFAST_INCLUDED`, `BREAKFAST_AVAILABLE_EXTRA`, `HALF_BOARD`, `FULL_BOARD`, `ALL_INCLUSIVE` (`HOTEL_ROOM` only — a `PROPERTY_UNIT` is self-catering). Display only: it never changes the nightly charge. A breakfast price for `BREAKFAST_AVAILABLE_EXTRA` is not stored yet (that needs a rate plan) |
| `roomSizeSqm`, `bathroomType`, `viewType`, `smokingPolicy` | Unchanged (`DECIMAL(6,2)` up to 1000 m²; closed code sets) |

Shower, bathtub, hair dryer, toiletries, heating, coffee maker,
soundproofing, wardrobe, iron, balcony, step-free access, accessible
bathroom and the other comforts are room **amenities** from the shared
catalog (`PATCH /availability/units/{id}/amenities`), never extra columns.

`PATCH /availability/units/{id}` is a partial update: an omitted field keeps
its value; an explicit `null` clears `maxGuests`, `bedConfiguration`,
`roomSizeSqm`, `bathroomType`, `viewType`, `smokingPolicy` or `mealPlan`
(sending any of them — even `null` — for a unit type that doesn't use it is
`NOT_APPLICABLE_FOR_UNIT_TYPE`). Rooms created before this step keep `null`
details, with nothing guessed or backfilled, and stay bookable.

### 49.2 Calendar writes — partial updates and safe removal (Step L6.2H4)

`POST /availability` (a date range) and `PATCH /availability/{id}` (one date)
change **only the fields they carry**, each date under its row lock:

| Field omitted | Result |
|---|---|
| `status` | each date keeps its current status (a new date starts `AVAILABLE`) |
| `quantityAvailable` | remaining capacity untouched |
| `priceOverrideAmount` + `priceOverrideCurrency` | the date keeps its price — a status-only or quantity-only save never wipes it |

A price is removed only by sending **both** fields as `null`; one `null` and one
value is a `422`. A changed date price applies to bookings not yet converted:
an active hold's booking gets `PRICE_CHANGED` (§48), never a silent new charge.
Concurrent edits of one date (e.g. a price edit and a status edit) serialize on
the row lock and both survive. A capacity below what is already consumed stays
`409 CAPACITY_BELOW_CONSUMED`; blocking a held date keeps the hold and its
places (new holds are refused).

`DELETE /availability/{id}` resets a date to the unit's default (status, price
and capacity). It is allowed only while **nothing consumes the date**, decided
from the inventory ledger under the same row lock every hold, booking, block and
reservation takes (consumption = the date's non-`ADJUSTMENT` ledger entries).
With an active hold, booking, manual block or external/connector reservation it
is `409 CALENDAR_ENTRY_IN_USE` and nothing changes — sold or held places are
never restored. Change such a date's status or price instead.

### 49.3 Optional hourly hotel room booking (Step L6.3B)

Every `HOTEL_ROOM` is **nightly-only by default**. A Partner may additionally
enable same-day **hourly stays on one room** — that room then offers both
modes, `NIGHTLY` (unchanged) and `HOURLY`; there are no hourly-only rooms. No
other unit type can offer hourly stays. This is unrelated to the listing-level
`PER_HOUR` pricing model, which stays unsupported (§51.1): an hourly room's
listing keeps `PER_NIGHT`, and its nightly prices never change.

**Partner configuration** (`POST /availability/units`,
`PATCH /availability/units/{id}`; returned by the owner DTO as
`hourly_enabled`, `hourly_price_amount`, `hourly_price_currency`,
`hourly_min_duration_hours`, `hourly_max_duration_hours`,
`hourly_available_from`, `hourly_available_until`):

| Field | Contract |
|---|---|
| `hourlyEnabled` | JSON boolean, default `false` |
| `hourlyPriceAmount` + `hourlyPriceCurrency` | the rate per room per hour: a decimal ≥ 0 with at most 2 decimals, and an active currency code (`UNKNOWN_CURRENCY` otherwise). Sent together or not at all |
| `hourlyMinDurationHours` / `hourlyMaxDurationHours` | JSON integers 1–24; the maximum is never below the minimum |
| `hourlyAvailableFrom` / `hourlyAvailableUntil` | the daily window `[from, until)`: whole hours `HH:00`, from `00:00`–`23:00`, until up to `24:00` (end of day), after `from` and at least the minimum duration long |

The service validates the **effective** configuration — stored values merged
with the update — before any write (`422 VALIDATION_FAILED`):

| `details[].field` | `details[].issue` | When |
|---|---|---|
| each missing field | `HOURLY_CONFIG_INCOMPLETE` | enabled without a rate, currency, both durations and both window ends |
| `hourlyMaxDurationHours` | `HOURLY_DURATION_RANGE_INVALID` | maximum below minimum |
| `hourlyAvailableUntil` | `HOURLY_WINDOW_INVALID` | the window is empty, reversed, or shorter than the minimum duration |
| the field sent | `NOT_APPLICABLE_FOR_UNIT_TYPE` | any hourly field (even `false`/`null`) on a non-`HOTEL_ROOM` unit |

A database `CHECK` (`chk_bookable_units_hourly_config`, migration `0054`) backs
this up: an enabled room can never be stored incomplete.

**Disabling** (`{ "hourlyEnabled": false }`) keeps the stored settings, so
re-enabling restores them. From then on the public DTO and room page show the
room as nightly-only, and new hourly holds and availability reads are
`422 HOURLY_BOOKING_NOT_SUPPORTED`. An **active** hourly hold still converts to
a booking (re-quoted from the stored rate — `PRICE_CHANGED`, §48, if it
differs), and confirmed hourly bookings are never changed. Window and duration
edits apply to new holds only.

**Public read.** The public unit DTO carries the same seven `hourly_*` fields
only for an enabled room (otherwise `hourly_enabled: false` and the rest
`null`). One date's hourly slots:

| Method | URL | Auth |
|---|---|---|
| GET | `/availability/{listing_id}/units/{unit_id}/hourly-availability?date=YYYY-MM-DD` | Public |

Response: `bookable_unit_id`, `date`, and `slots[]` — one per window hour —
`{ start_time, end_time, status, remaining_count }`, `status` one of
`AVAILABLE`, `LOW` (with `remaining_count`; otherwise `null`, never the raw
capacity), `SOLD_OUT` (also every hour of a blocked/blacked-out date) and
`PAST` (started, Asia/Yerevan). Advisory only: the hold re-checks everything
under lock. A room that does not offer hourly stays is a `422`
`HOURLY_BOOKING_NOT_SUPPORTED`.

**Hourly hold** (`POST /booking-holds`, §48): an item with
`bookingMode: "HOURLY"`, `dateFrom === dateTo`, `startTime`, `endTime` and
`quantity` (rooms). Omitting `bookingMode` (or `"NIGHTLY"`) is the unchanged
nightly stay. Checked before anything is reserved (`422`, field `items`):

| `issue` | When |
|---|---|
| `HOURLY_BOOKING_NOT_SUPPORTED` | the unit is not a `HOTEL_ROOM`, or the room's hourly booking is off |
| `HOURLY_CROSS_MIDNIGHT_NOT_SUPPORTED` | `dateTo` differs from `dateFrom` — a stay ends on its own date (`24:00` at the latest) |
| `HOURLY_TIME_INVALID` | a start/end that is not a whole hour (`HH:00`; `24:00` only as an end), or an end not after the start |
| `HOURLY_DURATION_OUT_OF_RANGE` | fewer or more hours than the room allows (metadata `minimum`, `maximum`) |
| `HOURLY_TIME_OUTSIDE_WINDOW` | the stay starts before `availableFrom` or ends after `availableUntil` |
| `BOOKING_IN_PAST` | the start hour has begun (`<=` now, Asia/Yerevan business time on the DB clock) |
| `BOOKING_TOO_SOON` / `BOOKING_TOO_FAR_AHEAD` | the listing's advance rules (§48), measured to the exact start time. The nightly minimum/maximum stay never applies to an hourly stay — the room's own duration range does |

Then `409 BLACKOUT_DATE` for a blacked-out or `BLOCKED` date and
`409 AVAILABILITY_CONFLICT` when the rooms are not free for the whole interval.

**Inventory.** Hourly stays are half-open intervals `[start, end)`: 14:00–16:00
and 16:00–18:00 can use the same room; 14:00–16:00 and 15:00–17:00 cannot.
Each held or booked hourly room is one row in `hourly_inventory_reservations`
(the date's `quantity_available` is never changed by an hourly stay). The
rooms free for a request are the date's remaining nightly capacity minus the
**busiest hour** of the overlapping timed rows. Every write for the date
serializes on its `availability_calendar` row lock and then locks the active
timed rows (`SELECT … FOR UPDATE`), so concurrent hourly holds, nightly holds,
manual blocks and external reservations can never oversell. A nightly stay,
block or external reservation subtracts the date's hourly peak before taking
rooms, so an hourly stay's rooms are never sold twice. The public reads that
promise nightly availability count it the same way: search's date filter
(`GET /search?dateFrom&dateTo`), the availability summary badge, the room stay
preview and the day-status calendar never offer a night whose rooms hourly
stays already hold. Search remains a nightly filter; it has no hourly query.

| Event | Timed rows |
|---|---|
| hold created | one row per held room (`TRAVELHUB_HOLD`) |
| hold released / expired | released with the hold (`released_at`, `release_reason`) |
| booking created | transferred to the booking item (`TRAVELHUB_BOOKING`); a hold whose rows are gone is `HOLD_EXPIRED` |
| booking rejected / cancelled | released for that booking item |

**Price and persistence.** One room's price is the hourly rate × hours, and
the item total is that × rooms; guests never multiply it. The hold quote and
the booking use the same calculation (`AvailabilityService#quoteItem`), with
the H4 accepted-quote check (`expectedTotalAmount`/`expectedCurrency`,
`PRICE_CHANGED`, §51.4). The mode is stored as `reservation_holds.booking_mode`
and `booking_items.booking_mode` (`NIGHTLY`/`HOURLY` for lodging, `null`
otherwise; lodging items created before `0054` are backfilled `NIGHTLY`) and
returned as `items[].booking_mode`. An hourly booking item stores its date as
`date_from = date_to`, its hours as `start_time`/`end_time`, its rooms as
`quantity` and the optional `items[].guestCount` as `guest_count` (still
limited to `max_guests` × rooms, `GUEST_CAPACITY_EXCEEDED`). Booking views read
these stored values, never the room's current settings.

## 50. Calendar

Base path: `/api/v1/calendar`. Maps to `blackout_dates`, plus the iCal/Google
sync configuration described in `BOOKING_ENGINE_ARCHITECTURE.md` §6.2.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET / POST | `/calendar/{listing_id}/blackouts` | List / create partner-defined blocked dates | Required for POST | Owner |
| DELETE | `/calendar/{listing_id}/blackouts/{id}` | Remove a blackout | Required | Owner |
| GET | `/calendar/{listing_id}/export.ics` | Public iCal export feed URL | No (unguessable URL token) | Public |
| POST | `/calendar/{listing_id}/import` | Register an external iCal feed URL to poll | Required | Owner |
| DELETE | `/calendar/{listing_id}/import/{id}` | Remove an import source | Required | Owner |
| POST | `/calendar/{listing_id}/google-connect` | Begin Google Calendar OAuth connection | Required | Owner |

**Business Rules:** `export.ics` is intentionally unauthenticated but
protected by an unguessable, per-listing token embedded in the URL path
(consistent with standard iCal feed practice) rather than a bearer token,
since calendar client software cannot supply custom headers.

**Implemented contract — connections (Phase 2.2).** Connections live under
`/api/v1/inventory-connections`; managing one needs `MANAGE_CONNECTIONS` in
its company.

- A connection that reads a calendar names the unit it fills: create takes
  `bookableUnitId`, which must belong to the connection's listing, and the
  answer carries `bookable_unit_id`.
- The address of the other calendar opens it to anyone, so it is never sent
  back; `has_feed_url` says whether one is stored.
- Why a calendar could not be read is a code the client puts into words:
  `last_error_code` on the connection, `error_code` on a sync run, `code` on a
  test. Codes: `FEED_URL_MISSING`, `INVALID_FEED_URL`,
  `FEED_URL_UNRESOLVABLE`, `FEED_URL_BLOCKED`, `FEED_REDIRECTED`,
  `FEED_RESPONSE_TOO_LARGE`, `FEED_HTTP_ERROR`, `FEED_UNREACHABLE`,
  `FEED_NOT_A_CALENDAR`; `null` for anything else.
- A test answers `{ ok, message, code, events_count }` and changes nothing.
- A paused or disconnected connection, and one that only shares, is not read.

Importing reservations from a file
(`POST /availability/external-reservations/bulk-import`) answers per row with
`status` `CREATED`, `SKIPPED_DUPLICATE` or `FAILED`; a failed row carries the
`code` of its reason and leaves nothing behind.

## 51. Pricing

Base path: `/api/v1/pricing`. Maps to `rate_plans`, `rate_plan_prices`,
`price_rules`, `taxes`, `tax_rules`. The API surface over the full pipeline
in `BOOKING_ENGINE_ARCHITECTURE.md` §7.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| POST | `/pricing/quote` | Resolve a full price breakdown for a prospective booking, without creating a hold | No | Public |
| GET / POST | `/pricing/{listing_id}/rate-plans` | List / create rate plans | Required for POST | Owner |
| PATCH / DELETE | `/pricing/rate-plans/{id}` | Update / retire a rate plan | Required | Owner |
| GET / POST | `/pricing/rate-plans/{id}/prices` | List / create seasonal/holiday/special date-range overrides | Required for POST | Owner |
| GET / POST | `/pricing/{listing_id}/rules` | List / create length-of-stay and day-of-week rules | Required for POST | Owner |

**Request (POST /pricing/quote):** identical shape to a `booking-holds`
item (`bookable_unit_id`, dates/slot, `party_size`, `rate_plan_id?`,
`coupon_code?`). **Response:** the full itemized breakdown — every stage
of §7.1's pipeline as its own labeled line (`base_price`,
`seasonal_adjustment`, `dynamic_pricing_adjustment`, `discount`,
`coupon_discount`, `subtotal`, `taxes[]`, `service_fee`, `total`).
**Business Rules:** this is the exact same pipeline `POST /booking-holds`
runs internally to snapshot a price (§7.7) — exposing it as its own
endpoint lets the frontend show a live price breakdown *before* the
customer commits to creating a hold, without side effects and without
consuming inventory.

### 51.1 Pricing models — current implementation (Step L6.2H1)

A listing's pricing model (`listing_pricing.pricing_model_id`) must be one
its category offers (`category_pricing_models`); `PATCH /listings/{id}` with
any other `pricing.modelCode` is a `422` `pricing.modelCode` /
`UNKNOWN_PRICING_MODEL`. Booking charges every model the same way — the
per-date resolved price summed over the consumed dates, times the quantity —
so only models that formula actually bills are offered:

| Category | Customer-bookable model | Charge |
|---|---|---|
| Hotels, Apartments, Villas, Guest Houses | `PER_NIGHT` | nightly prices over the nights (checkout excluded) × rooms/units |
| Car Rentals | `PER_DAY` | daily prices over the inclusive rental days × vehicles |
| Tours, Attractions, Entertainment Venues | `PER_PERSON` | the departure/session date's price × quantity, where quantity is the number of people (§51.3) |
| Restaurants | `PER_PERSON` (optional) | never charged — average spend per person, display metadata only (§51.2) |

**`PER_HOUR` is not supported for customer booking.** There is no booked-hour
count and no hourly inventory (capacity is consumed per calendar day), so no
category offers it (migration `0051`). An existing legacy `PER_HOUR` listing
is never rewritten: it stays readable, its `pricing.is_model_supported` is
`false`, and until its Partner knowingly saves a supported model:

| Action | Result |
|---|---|
| `POST /booking-holds` / `POST /bookings` | `422` `pricingModel` / `UNSUPPORTED_PRICING_MODEL_FOR_BOOKING`, raised before any capacity, ledger or hold write; a multi-item request is rejected whole |
| Publish / republish | `422` `pricing.modelCode` / `UNSUPPORTED_PRICING_MODEL`; the readiness read (§38.3) lists `pricing.modelCode` as required |
| Public listing page | shows booking as unavailable instead of an hourly price |

This is the **listing-level** model only. A hotel's individual rooms may
additionally offer same-day hourly stays priced by the room's own hourly rate
(§49.3) — the listing stays `PER_NIGHT`, and `PER_HOUR` stays unsupported.

Listing detail exposes `pricing.is_model_supported`; search, favorites and
company-profile cards expose `pricing_model`, so cards label their price by
the listing's own model rather than its category.

### 51.2 Restaurant reservations — free (Step L6.2H2B)

A restaurant's `PER_PERSON` listing price is **average spend per person**:
display metadata, never charged, and optional — a restaurant with no price at
all is still publishable and bookable. Menu item prices are separate and never
affect a booking.

| Aspect | Contract |
|---|---|
| Reservation charge | Always 0: no listing price, dining-area base price, calendar override or menu price is resolved. Each item's `unit_price_amount` and the booking's `subtotal_amount`/`total_amount` are exactly `"0.00"` in `AMD` |
| Inventory | A `RESTAURANT_TABLE` unit's capacity counts concurrent reservations. One booking item is one reservation (hold `quantity` must be 1); the party size never consumes inventory. Search availability needs one free slot, whatever `guests` asks for |
| Party size | `items[].guestCount` is **required** at `POST /bookings` for a restaurant item (`422` `items` / `PARTY_SIZE_REQUIRED`); a whole number from 1 to 65535 (the SMALLINT UNSIGNED storage ceiling — there is no product maximum). It is given at checkout (never on the hold) and persisted as `booking_items.guest_count`, returned as `items[].guest_count` to the customer, the Partner and admins. `null` for every other item type and every booking created before migration `0052` — never 0 |
| Payment | Never: the booking's server-computed `payment_required` is `false`, its payment status stays `NOT_REQUIRED_ON_PLATFORM`, and `POST /payments` for it is a `409` `PAYMENT_NOT_REQUIRED` before any payment row, booking payment-status change or provider call — also when `PAYMENTS_ENABLED=true` |
| Lifecycle | Unchanged: `PENDING_VENDOR` → Partner confirm/reject, then the existing cancellation rules |
| History | Restaurant bookings created before this step keep their stored totals and any payment records; they never offer a new payment either |

`payment_required` (every booking) is `false` for a restaurant reservation or
any booking whose total is zero, `true` otherwise. A booking always has one
booking type (all items share one listing and one unit type), so it applies to
the whole booking.

### 51.3 Departures — one people count (Step L6.2H3B)

A `TOUR_DEPARTURE` unit's capacity counts **people**: seats per departure
(Tours), places per session (Attractions, Entertainment Venues). For a
supported `PER_PERSON` departure one number — the hold's `quantity` — is:

| Category | The people are | Same number is also |
|---|---|---|
| Tours | Travelers | places consumed (`quantity_available -= quantity`), `booking_items.quantity`, the price multiplier, and the count shown at checkout and in every booking view |
| Attractions | Visitors | same |
| Entertainment Venues | Participants | same |

- There is no second, detached guest count: `items[].guestCount` is optional for
  a departure and, when sent, must equal the held quantity
  (`TRAVELER_COUNT_MISMATCH`, §48). It is never stored —
  `booking_items.guest_count` stays restaurant-only (§51.2).
- A multi-item booking counts people per item (each departure's own quantity).
- Public search asks for `guests` places (`quantity_available >= guests`), and
  the reservation widget pre-fills the same `guests` as the held quantity, so
  search and booking consume the same number.
- Booking detail exposes `listing_category_slug` so views can name the people
  (Attractions and Entertainment Venues share the `ATTRACTION` listing type).
- **Private-group services** (one price per group, a group-size limit, a
  whole-day private guide) are **not supported** by the current product model
  and would need their own pricing model and group-size field.
- Historical departure bookings are unchanged: their `quantity` already is the
  people billed and places consumed. No migration.

### 51.4 Quote integrity (Step L6.2H4)

One canonical calculation prices a hold quote, a booking charge and the public
hotel stay total (`core/domain/unitRangePrice.js` via
`AvailabilityService#priceUnitRange` / `#quoteUnitRange`):

- per charged date (checkout-exclusive nights for lodging, inclusive days
  otherwise): calendar override → unit base price → listing base price;
- summed in integer minor units; one item never mixes currencies;
- × the held quantity (rooms/units, vehicles, people — §51.1, §51.3);
- a restaurant reservation is always `0.00 AMD` (§51.2): its average spend,
  table price and date prices are never read, so changing them never
  re-quotes.

| Aspect | Contract |
|---|---|
| Accepted quote | the hold's quote, echoed per item as `expectedTotalAmount` + `expectedCurrency`; compared at **item** level, so offsetting changes between items can't hide behind an unchanged booking total |
| Not a price lock | a Partner may still change prices during a hold; the customer sees and explicitly accepts the new quote (`PRICE_CHANGED`, §48) — never charged a changed price silently, cheaper or dearer |
| Persisted amounts | a successful booking stores the accepted quote exactly (`booking_items.unit_price_amount` × `quantity` = the item quote; `subtotal_amount` = `total_amount` = their sum, in the quote currency). Later price edits never rewrite them; a future payment intent uses this stored total |
| Zero prices | a non-restaurant listing priced at `0` quotes and books `0.00` in its currency, with `payment_required: false` |
| Non-AMD prices | a Partner's USD/EUR/RUB unit or calendar price quotes, books and persists in that currency. Display FX conversion exists only for AMD amounts, so such a booking stores no display snapshot (`display_currency: null`) and is shown in its own currency — never relabelled or converted, never a 500. Items in different currencies are `422 PRICING_CURRENCY_MISMATCH` |
| Concurrency | prices are read inside the booking transaction without long-lived locks on Partner rows: an edit committed before the read re-quotes; one committed after applies to later bookings only |
| Client state | checkout keeps the hold ids and accepted quote in its browser history entry (same-tab refresh and back/forward keep them; a stale one is caught by `PRICE_CHANGED` / `HOLD_EXPIRED`) |

## 52. Coupons

Base path: `/api/v1/coupons`. Maps to `coupons`, `coupon_redemptions`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/coupons` | List a partner's or platform's coupons | Required | Owner or `coupon.list` |
| POST | `/coupons` | Create a coupon | Required | Owner or `coupon.create` |
| PATCH / DELETE | `/coupons/{id}` | Update / deactivate a coupon | Required | Owner |
| POST | `/coupons/validate` | Check a code's validity for a given customer/cart, without redeeming it | Required | Public (any authenticated customer) |

**Request (POST /coupons/validate):** `code`, `listing_id?`, `subtotal`.
**Response:** `valid: boolean`, `discount_amount` (if valid),
`reason?` (if invalid — `expired`, `usage_limit_reached`,
`not_applicable_to_listing`, `already_redeemed_by_user`).
**Business Rules:** actual redemption (writing a `coupon_redemptions` row)
only ever happens as a side effect of `POST /booking-holds/{id}/confirm`
(Section 48) succeeding — this endpoint never redeems on its own, so a
customer can check a code's validity repeatedly without consuming its
usage limit.


## 53. Favorites

Base path: `/api/v1/favorites`. Maps to `favorites`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/favorites` | List own saved listings | Required | Owner |
| POST | `/favorites` | Save a listing | Required | Owner |
| DELETE | `/favorites/{id}` | Remove a saved listing | Required | Owner |

**Request (POST):** `favorable_type` (currently always `"listing"`, kept
generic per `DATABASE_ARCHITECTURE.md` §4.9's polymorphic design for future
favorable types), `favorable_id`.
**Errors:** `ALREADY_FAVORITED` (409 — the composite unique constraint
means a duplicate save is a conflict, not a silent no-op, so the client can
distinguish "already saved" in its own UI state).
**Business Rules:** favoriting is a lightweight, high-frequency toggle
action — this endpoint is explicitly excluded from the stricter rate-limit
tiers (Section 17) applied to sensitive actions.

## 54. Reviews

Base path: `/api/v1/reviews`. Maps to `reviews`, `review_replies`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/reviews?reviewable_id=` | List reviews for a listing/partner | No | Public |
| POST | `/reviews` | Submit a review | Required | Owner of a `Completed` booking for that listing |
| POST | `/reviews/{id}/reply` | Partner reply to a review | Required | Owner (of the reviewed listing/partner) |
| GET | `/reviews/mine` | The caller's own reviews, whatever their status | Required | Owner |
| GET | `/reviews/company?partnerId=` | A company's published reviews, to answer them | Required | `RESPOND_TO_REVIEWS` in the company |
| POST | `/reviews/{id}/moderate` | Hide/restore a review | Required | `review.moderate` (admin) |

**Public list shape (Listing Detail redesign):** `GET
/reviews?listingId=` returns each review as `id`, `rating`, `title`,
`content`, `vendor_response`, `vendor_responded_at`, `created_at` and
`customer_display_name`. The reviewer is shown as first name plus last
initial ("Anna K."). The list never carries the reviewer's user id, the
booking, or the moderation status. The reviewer's own view and the admin
views keep their fuller shapes.

**Company list (Phase 2.2):** `GET /reviews/company` takes `partnerId` and
optionally `listingId`, `rating`, `replyStatus` (`awaiting` | `replied`),
`sort`, `cursor` and `limit`. A row is the public review plus `booking_id`,
`listing_id`, `listing_title` and `can_reply` (`false` while the listing is
not public). `meta` adds `rating_average`, `review_count` and
`awaiting_reply` of the whole company, whatever the filters.

**Own list (Phase 2.6):** `GET /reviews/mine` lists what the caller wrote,
newest first, by `cursor` and `limit`. A row is the public review plus its
moderation `status`, `booking_id`, `booking_reference`, `listing_id`,
`listing_title`, `listing_slug` and `listing_is_public`.

**Validation (POST /reviews):** the caller must have at least one
`Completed` booking (`BOOKING_ENGINE_ARCHITECTURE.md` §3.4) against the
`reviewable_id` — enforced server-side, never trusted from the client;
one review per completed booking (not per listing overall — a repeat
guest may review each stay).
**Errors:** `NOT_ELIGIBLE_TO_REVIEW` (403), `ALREADY_REVIEWED` (409).
**Business Rules:** a review is soft-deletable (moderation) but never
hard-deleted by a partner disputing it — only `review.moderate`
(admin/moderator) can hide a review, and doing so is captured in
`audit_logs`. An approval or a rejection also closes the review's open
reports; confirming the status it already has is how a report is answered
without changing the review.

## 55. Notifications

Base path: `/api/v1/notifications`. Maps to `notifications`,
`notification_preferences`. The API surface over
`BOOKING_ENGINE_ARCHITECTURE.md` §10.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/notifications` | List own notifications (paginated, newest first) | Required | Owner |
| POST | `/notifications/{id}/read` | Mark one notification read | Required | Owner |
| POST | `/notifications/read-all` | Mark all read | Required | Owner |
| GET / PATCH | `/notifications/preferences` | Get / update per-channel, per-category opt-in settings | Required | Owner |

**Response (GET /notifications):** each item includes `type`,
`data` (event-specific payload, e.g. a `booking_id` for a confirmation
notification), `read_at`, `created_at`. **Business Rules:** this endpoint
is the durable record described in §10.2 — it always reflects every event
regardless of the customer's channel preferences elsewhere; `preferences`
only controls whether Email/SMS/Push are *additionally* sent, never
whether the in-app record is created. One email is sent whatever was chosen:
the suspension of a company, to its owner.

**Bookings and platform Managers:** the Managers assigned to a company are told
of its new requests, confirmations, rejections, cancellations and expired
requests, besides its owner and the customer. Such an item has `audience: "manager"`,
`partnerId`, `companyName`, `bookingReference` and `listingId` in its payload and
is about the page `/manager/bookings/{id}`. One event gives a person at most one
notification, whatever roles they hold; a Manager whose assignment has ended is
not told any more.

## 56. Messaging

Base path: `/api/v1/messaging`. Maps to `conversations`,
`conversation_participants`, `messages`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/messaging/conversations` | List own conversations | Required | Owner (participant) |
| POST | `/messaging/conversations` | Start a conversation (e.g., guest-to-partner inquiry) | Required | Owner |
| GET | `/messaging/conversations/{id}/messages` | List messages in a thread | Required | Owner (participant) |
| POST | `/messaging/conversations/{id}/messages` | Send a message | Required | Owner (participant) |
| GET | `/messaging/conversations/{id}/attachments/{attachmentId}` | Download one attachment (the file itself) | Required | Owner (participant) or `messaging.view_all` |

**Validation:** the caller must be a `conversation_participants` row for
the target conversation on every read/write — enforced independent of
general authentication, since a valid token alone does not imply
membership in a specific thread.
**Who may start a conversation (Phase 1.7,
`conversationAccessPolicy.js`).** Body: `participantUserIds` (up to 20),
optional `contextType` (`booking` | `listing`) with its `contextId` (both
or neither). Allowed only for:
- a booking context: the booking's customer and that company's staff
  (owner, staff, assigned Manager), and only those people as participants;
  a booking the caller cannot see answers `404`, exactly like a missing
  one;
- staff of the same company with each other (no context);
- callers with `messaging.view_all` (Admin, Super Admin, Support) with any
  user;
- a customer asking a company about a PUBLISHED listing (`contextType:
  listing`): `participantUserIds` may be omitted and the server picks the
  recipient (the company owner); any recipient given must be that
  company's staff. A draft or unknown listing answers `404`.

Anything else answers `403`; a malformed body answers `422`.
**What a conversation is about (Phase 2.2).** Every conversation carries
`company` (`{id, name}` of its booking's or listing's company, else `null`)
and `booking_reference` (else `null`), next to `context_type` and
`context_id`. They are for display only.
**Who keeps a conversation (Phase 1.7, TD-077).** A participant row alone is
not enough. Someone who joined as company staff or as platform support keeps
the conversation only while they still are: once removed from the company,
unassigned as its Manager, or without `messaging.view_all`, every read and
write answers `403` and the conversation leaves their list, search, unread
count and notifications. This is judged on live data at each request. A
customer keeps their own conversations.
**Attachments are private (Phase 1.7, TD-077).** A message's attachment
carries `url` (the endpoint above) and `requires_auth: true`; the client
sends its access token to fetch the file. The rules are those of reading the
conversation, checked at every download: signed out `401`; not allowed to
read the conversation `403`; no such file in this conversation, or its
message was deleted, `404`. A file uploaded but not sent yet can be read by
its uploader only. Responses are `Cache-Control: private, no-store`. The
storage location is never returned and has no public address.
**Business Rules:** sending a message enqueues a notification (Section 10)
to the other participant(s) via their preferred channel; message content is
never edited or hard-deleted once sent (a "delete" only removes it from
the sender's own view, preserving the record for the recipient and for
support/dispute review).


## 57. Payments

Base path: `/api/v1/payments`. Maps to `payments`, `payment_methods`,
`payment_transactions`. The API surface over
`BOOKING_ENGINE_ARCHITECTURE.md` §8.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/payments/{id}` | Get a payment's status and transaction log | Required | Owner or `payment.view` |
| GET | `/payments?booking_id=` | List payments for a booking (supports split/retry history) | Required | Owner or `payment.view` |
| GET / POST | `/payments/methods` | List / save a payment method (tokenized, PCI-scope stays with the gateway) | Required | Owner |
| DELETE | `/payments/methods/{id}` | Remove a saved method | Required | Owner |
| POST | `/webhooks/payments/{gateway}` | Inbound gateway webhook receiver (Section 23) | Gateway-signature verified, not user-authenticated | N/A |

**Business Rules:** this module never exposes a raw "charge a card"
endpoint directly — every payment is created as a side effect of
`POST /booking-holds/{id}/confirm` (Section 48) or a check-out extra
charge (Section 47); `payment_methods` stores only a gateway-provided
token reference, never raw card data, keeping PCI-DSS scope confined to the
gateway. `POST /payments/methods` request/response bodies pass through a
gateway-hosted tokenization step client-side before this endpoint is ever
called, consistent with Section 19's "never a direct binary/sensitive
payload through the main API tier" principle applied to payment data.

## 58. Refunds

Base path: `/api/v1/refunds`. Maps to `refunds`. The API surface over
`BOOKING_ENGINE_ARCHITECTURE.md` §8.5 and §9.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/refunds?booking_id=` | List refunds for a booking | Required | Owner or `refund.view` |
| GET | `/refunds/{id}` | Get refund detail and status | Required | Owner or `refund.view` |
| POST | `/refunds` | Issue a goodwill/manual refund (outside the standard cancellation flow) | Required | `refund.issue` (admin/support only) |

**Request (POST /refunds — manual only):** `payment_id`, `amount`,
`reason_code` (required, closed vocabulary — never free text alone).
**Business Rules:** the overwhelming majority of refunds are never created
through this `POST` directly — they are the automatic output of
`POST /bookings/{id}/cancel` (Section 47). This `POST` exists specifically
for the manual, `audit_logs`-tracked exception path
(`BOOKING_ENGINE_ARCHITECTURE.md` §8.5) and always requires a reason code
for accountability.

## 59. Invoices

Base path: `/api/v1/invoices`. Maps to `invoices`, `invoice_items`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/invoices?booking_id=` | Get the invoice for a booking | Required | Owner or `invoice.view` |
| GET | `/invoices/{id}` | Get invoice detail with full itemized breakdown | Required | Owner or `invoice.view` |
| GET | `/invoices/{id}/download` | Download a PDF rendering | Required | Owner |

**Response:** every `invoice_items` row from every pricing pipeline stage
(Section 51/7.1) individually — base price, each adjustment, each tax line,
service fee, and (on the partner-facing variant, gated by `invoice.view`
scoped to the owning partner) the commission deduction.
**Business Rules:** invoices are immutable once issued at confirmation
time (`BOOKING_ENGINE_ARCHITECTURE.md` §3.3) — a post-confirmation charge
(Section 47's check-out extra charges, or a manual refund) is always a
**new, additional** `invoice_items` entry referencing the same invoice,
never a rewrite of an existing line, preserving a fully honest historical
record.

## 60. Wallet

Base path: `/api/v1/wallet`. Maps to `payment_methods` (wallet type) and a
running balance derived from wallet-tagged `payments`/`refunds` entries.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/wallet` | Get current balance | Required | Owner |
| GET | `/wallet/transactions` | List wallet credit/debit history | Required | Owner |

**Business Rules:** the wallet is credited automatically by certain
refund outcomes (platform-initiated goodwill credit) and by promotional
grants (Section 68's Admin module); it is debited automatically at
`POST /booking-holds/{id}/confirm` time when a customer elects to apply
wallet balance (Section 8.3) — there is no direct "add funds to wallet"
consumer-facing endpoint at this stage of the platform's scope.

## 61. Payouts

Base path: `/api/v1/payouts`. Maps to `payouts`. The API surface over
`BOOKING_ENGINE_ARCHITECTURE.md` §8.6.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/payouts` | List a partner's payout batches | Required | Owner (`partner_owner`) |
| GET | `/payouts/{id}` | Get a payout's full underlying booking list for reconciliation | Required | Owner |
| POST | `/payouts/{id}/trigger` | Manually trigger an out-of-cycle payout (exception handling) | Required | `payout.trigger` (admin/finance) |

**Business Rules:** payouts are batch-generated by the scheduled job
described in `BOOKING_ENGINE_ARCHITECTURE.md` §16.2, not created via this
API in the normal course of business — `POST /trigger` exists solely for
finance-team exception handling and is always `audit_logs`-tracked.


## 62. Analytics

Base path: `/api/v1/analytics`. Read-only aggregation endpoints over
`invoice_items`, `availability_calendar`, and `booking_status_history` — the
API surface over `BOOKING_ENGINE_ARCHITECTURE.md` §14.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/analytics/revenue` | Revenue breakdown by period/module/rate-plan | Required | Owner (scoped) or `analytics.view.all` |
| GET | `/analytics/occupancy` | Occupancy rate by listing/period | Required | Owner or `analytics.view.all` |
| GET | `/analytics/adr-revpar` | ADR and RevPAR by listing/period | Required | Owner or `analytics.view.all` |
| GET | `/analytics/cancellation-rate` | Cancellation rate, split by type (§14.5) | Required | Owner or `analytics.view.all` |
| GET | `/analytics/conversion` | Funnel conversion (search → hold → confirmed) | Required | `analytics.view.all` (platform-wide only; not meaningful per-partner) |

**Business Rules:** every metric here is computed directly from the same
source tables the Booking Engine itself writes — never from a separate
event-tracking pipeline (`BOOKING_ENGINE_ARCHITECTURE.md` §14.6) — so
analytics numbers can never drift from the operational booking data a
support agent sees on an individual booking.

## 63. CMS

Base path: `/api/v1/cms`. Maps to `cms_pages`, `cms_page_translations`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/cms/pages/{slug}` | Get a published page's localized content | No | Public |
| GET | `/cms/pages` | List pages (admin view, all statuses) | Required | `cms.manage` |
| POST | `/cms/pages` | Create a page | Required | `cms.manage` |
| PATCH / DELETE | `/cms/pages/{id}` | Update / retire a page | Required | `cms.manage` |

## 64. Advertisements

Base path: `/api/v1/advertisements`. Maps to a dedicated `advertisements`
table (placements, target listing/partner, schedule, creative media)
introduced under `DATABASE_ARCHITECTURE.md` §4.3's Catalog domain pattern —
premium-listing and sponsored-placement records, distinct from organic
`listings`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/advertisements/active` | Get currently active placements for a page/context | No | Public |
| GET | `/advertisements` | List all campaigns | Required | Owner or `advertisement.manage` |
| POST | `/advertisements` | Create a campaign (premium listing / featured placement) | Required | Owner or `advertisement.manage` |
| PATCH / DELETE | `/advertisements/{id}` | Update / stop a campaign | Required | Owner or `advertisement.manage` |

**Business Rules:** partner-purchased placements are always
`admin`-approved before going live (`status: pending_review →
active`), consistent with `PROJECT_BIBLE.md`'s "Premium Listings /
Advertisements" business model — a paid placement is never shown until an
admin (or an automated content-safety check, at a later platform stage)
clears it.

## 65. Support

Base path: `/api/v1/support`. Maps to a `support_tickets` /
`support_messages` pairing, structurally analogous to Messaging (Section
56) but scoped to platform support staff rather than peer-to-peer
conversation.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/support/tickets` | List own tickets (customer/partner) or assigned queue (staff) | Required | Owner or `support.view` |
| POST | `/support/tickets` | Open a ticket, optionally linked to a `booking_id` | Required | Owner |
| GET | `/support/tickets/{id}` | Get ticket detail and thread | Required | Owner or `support.view` |
| POST | `/support/tickets/{id}/reply` | Add a message to a ticket | Required | Owner or `support.respond` |
| POST | `/support/tickets/{id}/close` | Close a resolved ticket | Required | `support.respond` |

**Business Rules:** a ticket linked to a `booking_id` surfaces that
booking's full status history (Section 47) directly in the staff view, so
support never has to separately query the Bookings module while assisting
a customer.

## 66. Reports

Base path: `/api/v1/reports`. Asynchronous, generated-file exports built on
top of the same data Section 62 (Analytics) exposes live, for cases needing
a downloadable, point-in-time artifact (finance reconciliation, compliance).

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| POST | `/reports` | Request a report generation job (type, date range, format) | Required | `report.generate` |
| GET | `/reports` | List previously generated reports | Required | Owner (scoped) |
| GET | `/reports/{id}/download` | Download a completed report file | Required | Owner |

**Business Rules:** report generation is always asynchronous
(Section 15.4-style queueing) — `POST /reports` returns
`202 Accepted` immediately with a `status: "processing"` report record;
the client polls `GET /reports/{id}` (or receives a notification, Section
55) when `status` becomes `"ready"`.

## 67. Settings

Base path: `/api/v1/settings`. Maps to `system_settings`, `feature_flags`.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/settings/public` | Get the subset of settings marked public (e.g., supported locales, hold duration) | No | Public |
| GET | `/settings` | Get all platform settings | Required | `settings.manage` (admin) |
| PATCH | `/settings/{key}` | Update a setting value | Required | `settings.manage` |
| GET | `/settings/feature-flags` | List feature flags and rollout state | Required | `settings.manage` |
| PATCH | `/settings/feature-flags/{key}` | Toggle / adjust rollout percentage | Required | `settings.manage` |

**Business Rules:** `GET /settings/public` is what a client reads to learn
platform-wide constants without hardcoding them — e.g., the 15-minute hold
duration (`BOOKING_ENGINE_ARCHITECTURE.md` §5.2) is sourced from here so a
future change to that value takes effect for clients without an app
release.

## 68. Admin

Base path: `/api/v1/admin`. A cross-cutting module composing capabilities
already defined in other sections under one privilege tier, plus a small
number of admin-only primitives not otherwise exposed.

| Method | URL | Description | Auth | Permission |
|---|---|---|---|---|
| GET | `/admin/dashboard` | Marketplace totals, waiting work and one period's figures — see "Dashboard" below | Required | Any admin-area role; each block by its own permission |
| GET | `/admin/audit-logs` | Search the audit log (`DATABASE_ARCHITECTURE.md` §4.10) | Required | `audit.view` |
| POST | `/admin/users/{id}/impersonate` | Start a support-impersonation session (time-boxed, fully audited) | Required | `user.impersonate` (senior support/admin only) |
| POST | `/admin/commission-plans` | Create/assign a commission plan to a partner | Required | `commission.manage` |
| DELETE | `/admin/users/{id}/purge` | Hard-delete a user's data (compliance/GDPR-style request) | Required | `user.purge` (super_admin only) |
| GET | `/admin/moderation/queues` | How much waits for a decision — see "Moderation" below | Required | Any admin-area role; each number by its own permission |
| GET | `/admin/moderation/decisions` | Moderation decisions already made | Required | At least one of `listing.moderate`, `partner.verify`, `partner.moderate`, `review.moderate` |
| GET | `/admin/moderation/decisions/summary` | The decisions of a period, counted | Required | The same |

**Dashboard.** Query: `range` = `today`, `7d`, `30d` (default), `90d` or
`custom`; `custom` needs `from` and `to` (`YYYY-MM-DD`, both included).
Days are business days (Asia/Yerevan). A value the caller's role may not
see is `null`, never `0`.

- `counts` and `pending_actions` describe the marketplace now, whatever
  the period. `pending_actions` holds `pending_partners`,
  `pending_listings`, `pending_bookings`, `refund_reviews`,
  `pending_reviews`, `new_inquiries`, `requested_promotions`,
  `paid_promotions`, `failing_connections` and `open_conflicts`. Each one
  equals the length of the Admin list it stands for.
- `period.<name>` is `{ current, previous }`: the chosen days and as many
  days before them.
- `users_by_day` and `bookings_by_day` contain every day of the period,
  the empty ones too.
- `booking_value_by_currency` is what the period's bookings are worth, one
  entry per currency, never added up into one sum. It is not income.
- `recent_activity` needs `audit.view` and leaves sign-ins out.

**Moderation (Phase 2.4).** Reads for whoever moderates; each decision is
made on the record's own endpoint (`/listings`, `/partners`, `/reviews`).

- `queues` answers `listings`, `companies`, `reviews` and
  `reported_reviews` (reviews with an open report). Each number equals the
  length of the list it stands for; `null` means that the role does not
  moderate it.
- `decisions` takes `subject` (`LISTING`, `COMPANY`, `REVIEW`), `targetId`
  (only with `subject`), `decision` (`APPROVED`, `REJECTED`,
  `NEEDS_CHANGES`, `FLAGGED`), `isOwn`, `dateFrom`, `dateTo` (business days,
  both included), `cursor` and `limit`. It is read from the audit log but
  shows only moderation decisions, and no network address. A subject the
  role does not moderate is `403`.
- `decisions/summary` takes the Dashboard's `range`, `from` and `to`, and
  answers `total`, `own` and, per subject, each result with its number.

**A decision about a record somebody else changed.** The bodies of
`PATCH /listings/admin/{id}/moderation-status`,
`PATCH /partners/admin/{id}/verification-status`,
`PATCH /partners/admin/{id}/moderation-status` and
`PATCH /reviews/admin/{id}/moderation-status` may carry `seenUpdatedAt`: the
`updated_at` of the record as the reviewer read it. If the record has changed
since, the answer is `409 RECORD_CHANGED` and nothing is written. Without it
nothing is checked.

**Admin lists.** Every list of the Admin Workspace is paged with `cursor`
(from the previous page) and `limit`. All but the blog and the audit log
take `sort` = `newest` (default) or `oldest`:

| List | Filters added to it |
|---|---|
| `GET /users` | `role`; `status` also accepts `PENDING_DELETION` |
| `GET /partners/admin` | every verification and moderation status; `keyword` is the public or legal name, the email or the slug; `updated_at` in each row |
| `GET /managers/admin`, `GET /contact/admin` | — (now paged) |
| `GET /listings/admin` | `categoryId`, `partnerId` |
| `GET /reviews/admin` | `keyword` (text, listing or guest), `rating`, `listingId`, `partnerId`, `hasReports`, `hasOpenReports`; rows carry `partner_id`, `partner_name`, `open_report_count` and `moderated_by_name` |
| `GET /payments?viewAll=true` | — |
| `GET /bookings?viewAll=true` | `keyword` (reference, customer or company), `createdFrom`, `createdTo` |
| `GET /advertising/admin` | `keyword`; rows carry `listing_title` and `partner_display_name` |
| `GET /blog/admin/posts` | `status` and `cursor`; rows carry `titles`, one per written language |
| `GET /admin/audit-logs` | `dateFrom` and `dateTo` are business days, both included |

`GET /bookings/{id}` adds `customer_display_name`, `partner_display_name`
and `listing_title` for staff with `booking.view_all`; what the company
and the customer get is described with the bookings. Rows of the platform-wide connection list carry `listing_title`.

**Business Rules (impersonation):** every impersonation session is itself
a distinct, time-boxed access token (max 30 minutes, single-use, cannot be
refreshed) that is flagged in every subsequent request's audit log entry
as `acted_as: <admin_user_id>` so no action taken during impersonation is
ever indistinguishable from the customer's own action.
**Business Rules (purge):** the one deliberate exception to
`DATABASE_ARCHITECTURE.md` §7's soft-delete-only default — reserved
exclusively for compliance-mandated erasure, requires `super_admin`, and is
itself logged in a *separate*, tamper-evident compliance log outside the
normal `audit_logs` table (since the whole point is that the underlying
record will no longer exist to audit against).

---

## Appendix A — Error Code Catalog

| Code | HTTP Status | Domain |
|---|---|---|
| `VALIDATION_FAILED` | 422 | Universal |
| `UNAUTHENTICATED` | 401 | Universal |
| `FORBIDDEN` | 403 | Universal |
| `NOT_FOUND` | 404 | Universal |
| `RATE_LIMITED` | 429 | Universal |
| `IDEMPOTENCY_KEY_REQUIRED` | 400 | Universal |
| `IDEMPOTENCY_KEY_CONFLICT` | 422 | Universal |
| `RECORD_CHANGED` | 409 | Moderation decisions |
| `INTERNAL_ERROR` | 500 | Universal |
| `EMAIL_ALREADY_EXISTS` | 409 | Authentication |
| `EMAIL_NOT_VERIFIED` | 403 | Authentication |
| `EMAIL_LIMIT_REACHED` | 429 | Authentication |
| `EMAIL_DELIVERY_UNAVAILABLE` | 503 | Authentication |
| `EMAIL_DELIVERY_FAILED` | 503 | Authentication |
| `VERIFICATION_LINK_INVALID` | 404 | Authentication |
| `REGISTRATION_OVER` | 404 | Authentication |
| `REGISTRATION_PASSWORD_INCORRECT` | 401 | Authentication |
| `TWO_FACTOR_SETUP_CODE_INVALID` | 401 | Authentication |
| `INVALID_CREDENTIALS` | 401 | Authentication |
| `ACCOUNT_SUSPENDED` | 403 | Authentication |
| `ACCOUNT_LOCKED` | 423 | Authentication |
| `AUTH_TOKEN_REUSE_DETECTED` | 401 | Authentication |
| `INVALID_REFRESH_TOKEN` | 401 | Authentication |
| `WEAK_PASSWORD` | 422 | Authentication |
| `COMPANY_APPLICATION_EXISTS` | 409 | Partners |
| `APPLICATION_NOT_EDITABLE` | 409 | Partners |
| `COMPANY_AI_NOT_AVAILABLE` | 403 | AI |
| `COMPANY_NOT_APPROVED` | 409 | Partners |
| `COMPANY_NOT_ACTIVE` | 409 | Listings |
| `PROMOTION_COMPANY_NOT_ACTIVE` | 409 | Advertising |
| `LAST_OWNER_CANNOT_BE_REMOVED` | 422 | Employees |
| `PROTECTED_ROLE` | 403 | Roles |
| `UNKNOWN_LISTING_TYPE` | 422 | Listings |
| `INVALID_TYPE_SPECIFIC_FIELDS` | 422 | Listings |
| `AVAILABILITY_CONFLICT` | 409 | Booking Holds |
| `BLACKOUT_DATE` | 422 | Booking Holds |
| `HOLD_LIMIT_EXCEEDED` | 429 | Booking Holds |
| `HOLD_EXPIRED` | 409 | Booking Holds |
| `PAYMENT_FAILED` | 402 | Payments |
| `PAYMENTS_DISABLED` | 503 | Payments |
| `COUPON_INVALID` | 422 | Coupons |
| `BOOKING_NOT_CANCELLABLE` | 409 | Bookings |
| `INVALID_OR_EXPIRED_CODE` | 401 | Check-In |
| `TOO_EARLY_FOR_CHECK_IN` | 409 | Check-In |
| `BOOKING_NOT_CONFIRMED` | 409 | Check-In |
| `LATE_CHECKOUT_CONFLICT` | 409 | Check-Out |
| `NOT_ELIGIBLE_TO_REVIEW` | 403 | Reviews |
| `ALREADY_REVIEWED` | 409 | Reviews |
| `ALREADY_FAVORITED` | 409 | Favorites |

## Appendix B — Permission Key Reference (Representative Set)

Permission keys follow `{module}.{action}` naming, matching Section 24's
conventions and `DATABASE_ARCHITECTURE.md` §4.1's `permissions` table.
Representative examples referenced throughout Part II:
`listing.create`, `listing.update`, `listing.delete`, `listing.publish`,
`booking.cancel`, `booking.check-in`, `booking.check-out`,
`booking.list.all`, `refund.issue`, `payout.trigger`, `role.manage`,
`role.assign`, `user.suspend`, `user.purge`, `user.impersonate`,
`audit.view`, `analytics.view.all`, `cms.manage`, `moderation.view`,
`settings.manage`, `commission.manage`. The full, exhaustive key list is
maintained as living data in the `permissions` table itself (Section 34)
rather than duplicated in this document, since it is queried directly at
runtime and this document would otherwise drift from it.

## Appendix C — HTTP Status Code Usage Summary

See Section 21 for the full table and rationale. In short: **2xx** always
carries a populated `data` field per Section 8; **4xx** always carries a
populated `error` field per Section 9 and indicates the caller can take a
corrective action; **5xx** indicates a platform-side fault the caller
cannot resolve and should retry (idempotently, Section 22) or report via
`request_id`.

---

*— End of API_SPECIFICATION.md —*
