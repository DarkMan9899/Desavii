# Menu & Service Catalog — Architecture Proposal & Implementation Plan (Phase B5.3)

Status: **PROPOSAL — awaiting owner approval. Implementation NOT STARTED.**
Inputs: [MENU_SERVICE_CATALOG_AUDIT.md](MENU_SERVICE_CATALOG_AUDIT.md),
[MENU_SERVICE_CATALOG_BENCHMARK.md](MENU_SERVICE_CATALOG_BENCHMARK.md).

Non-negotiables carried into every option below:
- `PAYMENTS_ENABLED=false` semantics. Nothing in B5 is charged, collected, prepaid, deposited or presented as paid. Prices are displayed and calculated only; payment happens outside Desavii.
- The restaurant table reservation stays free; the menu pre-order subtotal stays separate; the online booking charge stays zero; selections stay subject to partner confirmation.
- Every other category keeps its booking-price semantics: extras never change the unit/room/departure/vehicle price or the booking total.
- Existing menus, pre-orders, `booking_item_menu_selections` snapshots and migration 0057 are preserved unchanged.

---

## 1. Category capability matrix (B5.3)

"Display-only" = shown on Listing Detail, never selectable. "Pre-orderable" =
optional, selectable at booking, snapshot on the booking, **pay at venue,
subject to partner confirmation**.

| Category (listing type / unit) | Existing today | Proposed item types | Display-only | Pre-orderable | Pricing bases | Availability semantics | Booking relationship | Partner operations | Category-specific rules |
|---|---|---|---|---|---|---|---|---|---|
| **Hotel** (HOTEL / HOTEL_ROOM) | Amenities, room amenities, policies | Breakfast, airport transfer, late check-out request, parking, baby cot | Amenities (unchanged) | Extras | `PER_BOOKING`, `PER_NIGHT`, `PER_PERSON`, `PER_PERSON_PER_NIGHT` | Always "on request"; no stock in B5 | Lines on the room booking item; never alter room price/total | Create/edit/toggle/reorder extras; see lines on booking detail; confirm/decline booking as today | Nights = the stay's night count already used by the quote |
| **Apartment** (PROPERTY / PROPERTY_UNIT) | Amenities, house rules | Cleaning on request, linen set, transfer, early check-in request | Amenities | Extras | Same as Hotel | On request | Same | Same | Whole-unit stay; `PER_PERSON` uses booking guest count |
| **Villa** (PROPERTY) | Same as Apartment | Chef dinner request, transfer, firewood | Amenities | Extras | Same as Hotel | On request | Same | Same | Same as Apartment |
| **Guest House** (PROPERTY) | Same as Apartment | Home-cooked breakfast, transfer | Amenities | Extras | Same as Hotel | On request | Same | Same | Same as Apartment |
| **Restaurant** (RESTAURANT / RESTAURANT_TABLE) | **Full menu + pre-order (COMPLETE)** | Dishes (unchanged); no "extras" | Menu (fixed: currency, active-only) | Dishes via existing pre-order | Unit price × quantity (unchanged) | Active toggle | Existing `booking_item_menu_selections` | Existing editor + reorder + images | Table stays free; pre-order separate; never reuse "extras" here |
| **Tour** (TOUR / TOUR_DEPARTURE) | Itinerary, included/excluded, highlights | Lunch, hotel pickup, photo package, equipment rental | Included/excluded (unchanged) | Extras | `PER_BOOKING`, `PER_PERSON` | On request; `maxQuantityPerBooking` | Lines on the departure booking item; seats untouched | Same as Hotel | Extras never add seats or change departure capacity |
| **Car Rental** (CAR_RENTAL / VEHICLE) | Vehicle specs, pickup/return | Child seat, GPS, additional driver, full-tank return | Specs | Extras | `PER_BOOKING`, `PER_DAY` | On request; `maxQuantityPerBooking` (e.g. 2 child seats) | Lines on the rental item | Same | **`PER_DAY` uses the existing calendar-day rental count**, never 24-hour periods; no "guests" |
| **Attraction** (ATTRACTION / TOUR_DEPARTURE) | Visit info, included items | Audio guide, guided tour request, souvenir pack | Visit info | Extras | `PER_BOOKING`, `PER_PERSON` | On request | Lines on the ticket item | Same | Only verified, partner-stored facts; no invented history |
| **Entertainment** (entertainment-venues → ATTRACTION) | Same as Attraction | Drinks package, reserved seating request | Venue info | Extras | `PER_BOOKING`, `PER_PERSON` | On request — a capacity-constrained service (e.g. VIP table) is **never** shown as unlimited: it is a request with a per-booking cap until stock exists | Lines on the ticket item | Same | Same as Attraction |

Capacity-constrained services (limited VIP tables, a single chef, a fixed
number of child seats) are modelled in B5 only as **requests with
`maxQuantityPerBooking`, labelled "subject to partner confirmation"**. True
stock/capacity per date is deferred (see §7).

---

## 2. Architecture options

### A — Extend the restaurant menu to every category
Reuse `restaurant_menus/sections/items` for hotel breakfast, car seats, etc.
- Reuse: maximal table reuse.
- Problems: forces restaurant concepts (menus, sections, dishes, per-language menu rows, dietary markers) onto hotels and cars; pricing is only `unit × qty`, so per-night/per-day/per-person bases would be bolted on; `RESTAURANT`-only guard, A1 `MENU_ITEM_PRICE_INVALID` and the pre-order validator would all need category branches; per-language duplication of every extra.
- Migration: rename/repurpose tables — risk to the 0057 FK and snapshots.
- **Rejected** — violates "never force restaurant concepts onto other categories".

### B — Generalise into one shared catalog primitive
Migrate restaurant menus into a generic `catalog_items` table used by all nine categories; one selection snapshot table.
- Reuse: one model, one editor.
- Problems: data migration of live restaurant menus and a rewrite of `booking_item_menu_selections` (or a dual-write period); changes a COMPLETE, 37-test-covered flow for no customer benefit; the generic model still needs category-specific pricing and display rules, so the "generic" layer becomes a switch statement.
- Migration: high (move rows, preserve FKs, rewrite snapshot reads); backward compatibility for historical bookings requires a view or dual reader.
- **Rejected** — highest risk to restaurant data and booking snapshots.

### C — Separate service models, unified presentation (**RECOMMENDED**)
Keep the restaurant menu exactly as the restaurant's catalog. Add **one**
small, additive model for non-restaurant optional extras. Present both
through a shared, category-aware presentation layer (shared UI primitives
and a shared "selected lines" summary), not a shared table.

- Reuse: restaurant tables, service, repository, pre-order validator and snapshots untouched; `QuantityStepper`, `PriceInCurrency`, `useConfirm`, the A1 readiness evaluator, the under-review lock, authorization helpers, `Money` domain type, the snapshot pattern of 0057.
- Extension: new `listing_extras` + `booking_item_extra_selections` (mirrors 0057's proven snapshot shape); new `ListingExtrasService` / `MySqlListingExtrasRepository`; `BookingService#resolveExtras` beside `#resolvePreorder`.
- Category-specific: pricing basis allow-list per listing type (matrix above); car rental per-day uses the calendar-day count; restaurant listings cannot create extras (their catalog is the menu).
- Migration: one additive migration (`0058_listing_extras`), no data movement, no change to existing tables.
- Backward compatibility: every existing booking has no extra lines; DTO adds an optional `extras` field (`null` when absent); old clients ignore it; request field optional.
- Restaurant data & snapshots: unchanged.
- A1: readiness gains `EXTRA_PRICE_INVALID` (same shape as `MENU_ITEM_PRICE_INVALID`) and only for active extras; under-review lock applied to extras CRUD; moderator APPROVE re-run unchanged.
- External integrations: `listing_extras.external_ref` is **not** added now (YAGNI); a future catalog connector maps to it additively.
- Performance: one extra indexed query on Listing Detail (or embedded in the existing detail payload — decided in implementation by measurement); one query inside the booking transaction.
- Security: same server-repricing contract as pre-order (client sends ids + quantities only).

**Recommendation: C.**

---

## 3. Proposed scope (for approval)

### Slice S1 — Restaurant menu correctness and premium presentation (no migration)
1. Split the menu read: public read returns **active menus and active items only** (repository `activeOnly`); management read (owner/`listing.update`) keeps everything and sends `Cache-Control: private, no-store`. Public read sends a short public cache header only if measured safe (owner decision D6).
2. Public menu prices via `PriceInCurrency` with each dish's currency (fixes the AMD assumption).
3. `updateMenu`/`updateItem`: `null` clears, `undefined` keeps (fixes non-clearable description/image).
4. Validate `mediaId` belongs to the same listing (listing media) — refuse with `MEDIA_NOT_OWNED`; then expose dish image URL in the DTO and render it (lazy, sized, alt = dish title); add the image picker to `ItemForm` from the listing's existing media.
5. Partner reorder: accessible move up / move down for sections and items using existing `sortOrder` (no drag-only interaction).
6. Public menu: section navigation chips, dish rows with leader + price, declared dietary badges with "as declared by the venue" note, empty/partial states, HY/EN/RU.
7. Optional (owner D4): pre-order lines in booking notification emails.

### Slice S2 — Optional extras for non-restaurant categories (migration 0058)
1. `listing_extras` (listing_id, language-neutral? see D3, title, description, price_amount, price_currency_id, pricing_basis ENUM, max_quantity_per_booking, is_active, sort_order, audit columns).
2. `booking_item_extra_selections` (booking_item_id, listing_extra_id NULL ON DELETE SET NULL, title/description snapshot, pricing_basis snapshot, quantity, multiplier snapshot (nights/days/persons), unit price, line total, currency, sort_order) — immutable.
3. Service + repository + validators + routes (`/listings/:id/extras`, `/listings/extras/:extraId`), authorization identical to the menu service, under-review lock, category allow-list.
4. Booking: `items[].extraSelections` + `expectedExtrasSubtotalAmount/Currency`; server reprices; `EXTRA_UNAVAILABLE` (422), `EXTRAS_PRICE_CHANGED` (409), `EXTRAS_NOT_SUPPORTED`, `EXTRA_QUANTITY_EXCEEDED`, `EXTRA_CURRENCY_MISMATCH`. Extras subtotal never added to the booking total; `bookingPaymentRequirement` unchanged.
5. Partner editor (`PartnerExtrasManager`, lazy route `partner/listings/:id/extras`), Listing Detail "Optional extras" section, reservation-widget extras step (checkbox/stepper, live subtotal), checkout + customer/partner/admin booking detail lines.
6. A1 readiness rule `EXTRA_PRICE_INVALID`.

### Out of scope (deferred)
Stock/capacity per date, lead times, modifiers/variants, structured allergens, post-booking edits/upsells, per-line partner accept/decline, age-band extra pricing, catalog connectors.

---

## 4. Migration assessment

| Slice | Migration | Data movement | Rollback |
|---|---|---|---|
| S1 | None | None | Code revert only |
| S2 | `0058_listing_extras.up/down.sql` — two new tables, FKs to `listings`, `booking_items`, `currencies`; indexes `(listing_id, is_active, sort_order)`, `(booking_item_id, sort_order)`; CHECKs qty>0, price>=0, max_qty 1..20 | None | `down` drops both tables (only safe before any production booking carries extras — documented) |

Verification: apply/rollback/re-apply on `travelhub_test_migration_check`;
integration suite on `travelhub_test`. Production deploy note: run migration
0058 before the API release (same pattern as 0057).

---

## 5. A1 compatibility

- Readiness evaluator remains the single source: add `EXTRA_PRICE_INVALID` (blocking, section `extras`) for active extras with negative price or unknown currency; restaurant rule `MENU_ITEM_PRICE_INVALID` unchanged.
- `assertNotUnderReview` on every extras write; calendar stays open.
- Moderator APPROVE re-runs readiness (already).
- Wizard readiness link (`ReadinessMenuLink` pattern) gets an extras counterpart only for categories that allow extras.
- `publishFixtureListing` helper reused by new integration suites.

---

## 6. Security assessment (planned controls)

| Threat | Control |
|---|---|
| Price tampering | Client sends ids + quantities only; server reads price/basis/multiplier; expected subtotal must match exactly (string compare, as pre-order) |
| Cross-tenant ids (extras, media) | Repository filters by `listing_id` of the booked unit; media ownership check (S1.4) |
| Hidden/inactive leakage | Public reads `activeOnly`; management read `private, no-store` |
| Quantity abuse / DoS | Zod bounds: ≤ 30 lines, qty ≤ `max_quantity_per_booking` ≤ 20; unique ids |
| Mass assignment | Explicit DTO-in schemas; `is_active` edit-only |
| XSS | Text rendered as React text only; snapshot strings never as HTML |
| Authorization | Owner / assigned manager / `listing.update`, identical to menu service; under-review lock |
| Transactionality | Selections inserted inside the booking transaction; any refusal rolls back holds |
| Payment rule | No provider calls; no total change; copy says "pay at venue · subject to partner confirmation"; `PAYMENTS_ENABLED` value irrelevant to extras (dev default is `true` — tests assert extras never reach a payment intent) |
| Strix | Run only if available locally; otherwise reported as not run |

---

## 7. Performance plan

Baseline (audit §5): menu p50 23.2 ms / p95 30.2 ms, payload 2.3–2.7 KB;
public menu UI inside the 1,121 KB main chunk; partner editor 15 KB lazy.
Targets: menu endpoint within noise of baseline after `activeOnly`; extras
read ≤ 1 indexed query; booking adds ≤ 1 query per item with extras; move
the public menu + pre-order picker out of the main chunk only if measured
(lazy section) — kept or reverted by the performance-ledger rule.

---

## 8. Test plan

- Unit: pricing per basis (incl. car rental calendar days, per-person-per-night), stale subtotal, currency mismatch, bounds.
- Integration (`travelhub_test`): CRUD + authz + under-review lock; cross-listing extra/media refusal; inactive hidden publicly; booking with extras; snapshot immutability after extra edit/delete; legacy booking without extras; restaurant pre-order regression suite unchanged and green.
- Web: components + hooks; accessibility (axe) for public menu, extras step, partner editors.
- E2E: HY/EN/RU × 7 widths (390, 430, 768, 1024, 1280, 1440, 1920) for public menu and extras step; full suite compared to a **clean pre-change baseline** with first-error signatures; partner-dashboard 404 tracked separately.

---

## 9. Prerequisite before implementation

Capture the uncontaminated pre-change Playwright baseline. Blocked today:
port 5173 is held by another local project (PID 6632, Lergo Vite dev
server), and `playwright.config.js` hard-codes `baseURL` 5173. The owner
frees the port (or authorises stopping that process) before S1 starts.

---

## 10. Owner decisions requested

| # | Decision | Recommendation |
|---|---|---|
| D1 | Architecture | **C** (separate models, unified presentation) |
| D2 | Scope | S1 + S2 in B5; deferrals as listed |
| D3 | Extras language model | One row per extra with per-locale title/description columns? or per-language rows like menus? → recommend **translation table** `listing_extra_translations` (consistent with amenities), +1 table in 0058 |
| D4 | Pre-order/extras lines in notification emails | Include (read-only lines, "pay at venue") |
| D5 | Dietary markers | Keep the 6 partner-declared markers, add "as declared by the venue"; no allergen taxonomy in B5 |
| D6 | Public menu caching | `Cache-Control: public, max-age=60` on the active-only public read; management read `private, no-store` |
| D7 | Category allow-list for extras | Matrix §1 (all non-restaurant categories) |
| D8 | Playwright baseline | Free port 5173 (stop the Lergo dev server) so the clean baseline can run |

---

## 11. Owner decisions and implementation (2026-12-03)

Owner GO with refinements (binding): D1 option C; D2 S1 + S2; D3 separate
translation tables (HY/EN/RU, truthful fallback); D4 pre-order and extras in
existing booking emails; D5 six venue-declared markers; **D6 modified — no
public cache** (public reads `private, no-cache`, management `private,
no-store`); D7 all nine categories by actual offerings; **D8 modified — the
owner's Lergo server was never touched**: the pre-change baseline ran from a
frozen copy of the tree on an isolated web port (5183).

Implemented as planned, with these refinements of §3:

- The catalog has three offering types (food & drinks, services &
  equipment, packages), sections with ordering, items with optional price
  (missing = display-only; 0 = free), pricing basis, pre-order flag,
  partner per-booking limit, visibility (hidden) and availability (paused),
  venue-declared food markers (food only) and listing-owned photos.
- Migration 0058 has five tables (sections, items, two translation tables,
  booking selections) instead of the two sketched in §3.
- Booking request: `items[].extraSelections` + `expectedExtrasSubtotalAmount`
  / `expectedExtrasCurrency` and an optional top-level `locale` (snapshot
  language). Errors: `EXTRA_UNAVAILABLE`, `EXTRA_QUANTITY_INVALID`,
  `EXTRA_NOT_APPLICABLE`, `EXTRA_GUEST_COUNT_REQUIRED`,
  `EXTRA_CURRENCY_MISMATCH`, `EXTRAS_NOT_SUPPORTED`, `EXTRAS_PRICE_CHANGED`.
- Restaurant dish portions per line: technical ceiling raised 20 → 500
  (owner question 5); the catalog's business limit is the partner's own.

Results and evidence: [MENU_SERVICE_CATALOG_EXCELLENCE.md](MENU_SERVICE_CATALOG_EXCELLENCE.md).
