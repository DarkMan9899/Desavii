# Menu & Service Catalog — Existing System Audit (Phase B5.1)

Status: **read-only audit, 2026-12-02**. No runtime code was changed.
Base: `main` @ `378e7e1` (A1 committed). Companion documents:
[MENU_SERVICE_CATALOG_BENCHMARK.md](MENU_SERVICE_CATALOG_BENCHMARK.md),
[MENU_SERVICE_CATALOG_IMPLEMENTATION_PLAN.md](MENU_SERVICE_CATALOG_IMPLEMENTATION_PLAN.md).

Classification keys: **COMPLETE** (works end to end, tested), **PARTIAL**
(works but with a named gap), **BROKEN** (observable wrong behaviour),
**NOT IMPLEMENTED**, **UNVERIFIED** (claimed or plausible, not proven here).

---

## 1. Evidence collected

| Evidence | Result |
|---|---|
| Git | `main`, HEAD = origin/main = `378e7e1`, ahead/behind 0/0, stash 0. Only the 3 protected Search files modified; checksums verified unchanged. |
| API integration suites | `restaurantMenu.test.js` + `restaurantMenuPreorder.test.js`: **2 suites, 37 tests passed** (`travelhub_test`). |
| API unit project | **121 suites, 1151 tests passed** (includes `restaurantPreorder.test.js`, `bookingDto.test.js`, `bookingPaymentRequirement.test.js`, `listingPublishReadiness.test.js`). |
| Web unit tests | PartnerMenuManager, ListingMenuSection, menuPreorder utils, BookingItemMenuPreorder, reservation widget (restaurant): **7 files, 42 tests passed**. |
| Runtime (api-test :4000, demo seed) | 3 published restaurants (ids 99/100/101), one menu each. `GET /api/v1/listings/99/menu` returns **one inactive dish to an anonymous caller**. No `Cache-Control` header on the menu read. |
| Graphify | 69-file corpus (menu, bookings, availability, web menu/booking UI): 739 nodes, 1337 edges, 41 communities. Chain trace below. |
| Playwright baseline | **Not captured** — port 5173 is held by another local project (PID 6632, `...\Lergo\...\vite.js --port 5173 --strictPort`); `playwright.config.js` hard-codes `baseURL` 5173. Prerequisite before any runtime implementation. |

### Graphify chain (partner → DB → public → booking → snapshot → partner ops)

- `PartnerMenuManager` → (HTTP only, no import edge) → `restaurantMenuController` → `RestaurantMenuService` → `MySqlRestaurantMenuRepository` → `restaurant_menus/sections/items`.
- `ListingMenuSection` (public) and `useMenuPreorder` → `ListingReservationWidget` (direct edge) → `MenuPreorderPicker` / `QuantityStepper`.
- `BookingService` → `pricePreorder()` (direct edge) and → `RestaurantMenuService#findOrderableItemsSystemInternal` → `findOrderableItems()`.
- `BookingService` → `MySqlBookingRepository.createMenuSelections()` → `booking_item_menu_selections`.
- `bookingDto.toMenuPreorderResponse` → `BookingItemMenuPreorder` on customer, partner and admin booking detail.
- God nodes: `AvailabilityService` (74), `BookingService` (32), `MySqlBookingRepository` (24), `ListingReservationWidget` (24), `InventoryConnectionService` (21), `RestaurantMenuService` (20). No import cycles.

---

## 2. Capability inventory

### 2.1 Data model

| Capability | Status | Evidence | Notes |
|---|---|---|---|
| Menus per listing, per language | COMPLETE | `0045_restaurant_menu.up.sql` `restaurant_menus(listing_id, language_id, name, description, is_active, sort_order)` | Multiple menus per listing (lunch/dinner); one language per menu row. |
| Sections | COMPLETE | `restaurant_menu_sections(menu_id, title, sort_order)` | No `is_active` on sections; hidden via item toggles only. |
| Items with price + currency | COMPLETE | `restaurant_menu_items(price_amount DECIMAL(12,2) NOT NULL, price_currency_id FK)` | Currencies AMD/USD/EUR selectable in partner UI. |
| Dietary markers | PARTIAL | `dietary_markers JSON`; validator enum `vegetarian, vegan, gluten-free, dairy-free, spicy, nuts` (max 10) | Partner-declared only; no allergen taxonomy; no "as declared by the venue" disclaimer on public UI. |
| Item image | PARTIAL | `media_id` FK → `media`; validator accepts `mediaId` | Not exposed by the partner form (`ItemForm.jsx` header: "Deliberately no photo upload") and not rendered publicly; DTO only returns `media_id`. |
| Variants / modifiers / options | NOT IMPLEMENTED | — | No schema. |
| Item availability windows (time of day, days) | NOT IMPLEMENTED | — | Only `is_active` toggles. |
| Stock / capacity of items | NOT IMPLEMENTED | — | Pre-order quantities are not inventory-checked (correct today: dishes are not capacity-constrained). |
| Pre-order snapshots | COMPLETE | `0057_booking_menu_preorder.up.sql` `booking_item_menu_selections` (title/section/language snapshot, quantity, unit price, currency; `menu_item_id ON DELETE SET NULL`; CHECK qty>0, price>=0) | Immutable; additive; legacy bookings have no lines. |

### 2.2 Partner catalog management

| Capability | Status | Evidence |
|---|---|---|
| Menu CRUD + active toggle | COMPLETE | `RestaurantMenuService#createMenu/updateMenu/deleteMenu`; `MenuForm.jsx`; `PartnerMenuManager.test.jsx` |
| Section CRUD | COMPLETE | `createSection/updateSection/deleteSection`; delete refuses non-empty (`SECTION_HAS_ITEMS`) |
| Item CRUD + active toggle | COMPLETE | `createItem/updateItem/deleteItem`; `ItemForm.jsx` client validation mirrors `decimalMoneyAmountSchema` |
| Destructive confirmations | COMPLETE | `useConfirm()` in `MenuPanel.jsx`, `PartnerMenuManager.jsx` |
| Authorization (owner / assigned manager / `listing.update`) | COMPLETE | `#assertOwnerOrPermission` on every write; integration tests cover cross-partner refusal |
| RESTAURANT-only menus | COMPLETE | `NOT_A_RESTAURANT_LISTING` |
| Under-review lock (A1) | COMPLETE | `assertNotUnderReview` on every menu write |
| Reordering | PARTIAL | API accepts `sortOrder`; **no reorder control in the partner UI** (no `sortOrder` usage in `PartnerMenuManager/*`) |
| Clearing a description / image | **BROKEN** (code-confirmed, runtime UNVERIFIED) | `updateMenu`/`updateItem` use `input.description ?? menu.description` and `input.mediaId ?? item.mediaId`; the validator accepts `null`, but `null ?? old` keeps the old value, so a partner cannot clear them. |
| `mediaId` ownership validation | **BROKEN (security, low)** | `createItem/updateItem` pass any existing `mediaId` through; no check that the media belongs to this listing/partner. No test references `mediaId`. Impact is low today because the URL is not rendered; becomes a real cross-tenant reference once images are shown. |
| Bulk import / duplication / translations copy | NOT IMPLEMENTED | — |

### 2.3 Public catalog

| Capability | Status | Evidence |
|---|---|---|
| Menu on Listing Detail | PARTIAL | `ListingMenuSection.jsx` renders active menus/sections/items, dietary badges. |
| Inactive content hidden | **BROKEN (disclosure, low)** | Server: `listMenuTreeForListing` returns inactive menus/items to every caller (same route serves partner authoring). Client filters them. Runtime: listing 99 returns 1 inactive dish anonymously. |
| Price currency on public menu | **BROKEN** | `ListingMenuSection` renders `<Money amountAmd={item.price_amount}>` — treats every price as AMD and converts. A USD/EUR-priced dish shows a wrong amount. The pre-order picker uses `PriceInCurrency` with the item currency (correct), so the two surfaces disagree for non-AMD dishes. |
| Section navigation, search, dish images | NOT IMPLEMENTED | — |
| Caching headers | PARTIAL | No `Cache-Control`; dual-use route (public + management) means it cannot simply be made `public`. |
| Locale | COMPLETE | `?locale=` → `language_id`; demo Toros has en/hy/ru menus. |

### 2.4 Optional pre-order at booking

| Capability | Status | Evidence |
|---|---|---|
| Picker in reservation widget (desktop dialog / mobile sheet step) | COMPLETE | `MenuPreorderPicker.jsx`, `QuantityStepper`, `useMenuPreorder.js`; `aria-live="polite"` subtotal; line limit 30, qty 1–20 |
| Server repricing from DB only | COMPLETE | `#resolvePreorder` → `findOrderableItems` (active item, active menu, **this listing**), one query inside the booking transaction |
| Stale price refusal | COMPLETE | `expectedMenuSubtotalAmount/Currency` required; `MENU_PRICE_CHANGED` (409) with fresh lines |
| Foreign / inactive / deleted dishes | COMPLETE | `MENU_ITEM_UNAVAILABLE` (422) naming each id |
| Mixed currency | COMPLETE | `MENU_CURRENCY_MISMATCH` |
| Non-restaurant items | COMPLETE | `MENU_PREORDER_NOT_SUPPORTED` |
| Duplicate ids / bounds | COMPLETE | Zod: unique `menuItemId`, `MAX_PREORDER_LINES=30`, `MAX_PREORDER_QUANTITY=20` |
| Payment semantics | COMPLETE | Table reservation free; `RESTAURANT_RESERVATION` payment-exempt (`bookingPaymentRequirement.js`); `PREORDER_PAYMENT.PAY_AT_VENUE`; subtotal never in booking total |
| Edit pre-order after booking | NOT IMPLEMENTED | — |
| Partner per-line accept/decline | NOT IMPLEMENTED | Booking-level confirm/decline only. |

### 2.5 Snapshots and details

| Capability | Status | Evidence |
|---|---|---|
| Immutable snapshot | COMPLETE | `booking_item_menu_selections`; DTO recomputes totals from snapshot only |
| Customer booking detail | COMPLETE | `BookingDetailPageContent` → `BookingItemMenuPreorder` |
| Partner booking detail | COMPLETE | `PartnerBookingDetailContent` → `BookingItemMenuPreorder` |
| Admin booking detail | COMPLETE | `AdminBookingDetailContent` → `BookingItemMenuPreorder` |
| Checkout summary | COMPLETE | `BookingCheckoutPageContent` → `MenuPreorderSummary`, `useCheckoutPreorder` |
| Notifications include pre-order | NOT IMPLEMENTED | No `preorder` reference outside `modules/bookings` (no email/notification template carries the lines). |

### 2.6 Other service models (non-restaurant)

| Model | Status | Evidence | Relevance |
|---|---|---|---|
| Listing amenities (taxonomy, category applicability) | COMPLETE | `listing_amenities`, `listing_amenity_listing`, `amenity_category_applicability` (0004/0005/0014) | Display-only, unpriced. |
| Unit (room) amenities | COMPLETE | `bookable_unit_amenity_listing` (0040) | Display-only. |
| Included / excluded items | COMPLETE | `listing_included_items(is_included)` (0026) | Display-only; tours/attractions. |
| Attribute options | COMPLETE | `attribute_options`, `listing_attribute_option` (0014) | Display/filter only. |
| **Priced optional extras for any non-restaurant category** | NOT IMPLEMENTED | No table, no booking line model | Main B5 gap. |
| Car rental extras (child seat, GPS, insurance) | NOT IMPLEMENTED | — | Calendar-day pricing rule must be reused if added. |
| Tour/attraction add-ons (audio guide, meal, transfer) | NOT IMPLEMENTED | — | — |

### 2.7 External connectivity

| Capability | Status | Evidence |
|---|---|---|
| Availability connectivity | COMPLETE (availability only) | `0025_inventory_connectivity` (`inventory_connections`, mappings, `external_reservations`, sync runs/conflicts, ledger); `InventoryConnectionService`; connectors `MANUAL`, `ICAL` (+ declared `CSV`, `GENERIC_API`, `GENERIC_WEBHOOK`); iCal SSRF unit test exists. |
| Catalog / menu sync (POS, channel managers) | NOT IMPLEMENTED | No catalog connector, no external ids on menu items. Document only (no POS compatibility is claimed). |

---

## 3. Category reality check

`categoryListingTypeMapping.js`: hotels→HOTEL; apartments, villas,
guest-houses→PROPERTY; restaurants→RESTAURANT; tours→TOUR;
car-rentals→CAR_RENTAL; attractions **and entertainment-venues→ATTRACTION**.
Unit types: HOTEL_ROOM, PROPERTY_UNIT, RESTAURANT_TABLE, TOUR_DEPARTURE
(TOUR and ATTRACTION), VEHICLE (single-unit). Demo published counts:
ATTRACTION 16, PROPERTY 18, HOTEL 12, TOUR 12, CAR_RENTAL 12, RESTAURANT 3.

Only RESTAURANT has a catalog of any kind today.

---

## 4. Security findings (existing code)

| # | Finding | Severity | Status |
|---|---|---|---|
| S1 | Public menu read returns inactive menus/items (partner-hidden dishes and prices) | Low — information disclosure | Runtime-confirmed (listing 99) |
| S2 | `mediaId` on menu items not checked for ownership | Low today → Medium once images render | Code-confirmed, untested |
| S3 | Dual-use menu read has no `Cache-Control`; management view and public view share a URL | Low | Runtime-confirmed (header absent) |
| S4 | `PAYMENTS_ENABLED` defaults to `true` in development (`config/index.js:232`, `devDefault: true`) | Informational — the B5 payment rule must not depend on the flag | Code-confirmed |
| — | Pre-order pricing, tenant isolation, bounds, stale-price, transactionality | No finding | Tested (37 integration tests) |

No Strix scan was run in this read-only stage.

---

## 5. Performance baseline (before any B5 change)

| Metric | Value |
|---|---|
| `GET /listings/99/menu?locale=en` | p50 **23.2 ms**, p95 **30.2 ms** (n=30, local api-test) |
| `GET /listings/99` | p50 24.9 ms, p95 35.3 ms |
| Menu payload | en 2,275 B (8 dishes); hy 2,616 B; ru 2,665 B |
| Menu read query shape | `ListingService#getListing` visibility (~21 SELECTs, known fixed cost) + locale resolve + 3 tree queries (menus, sections `IN`, items `IN`) — no N+1 |
| Pre-order validation | 1 query (`findOrderableItems`) inside the booking transaction |
| Web bundle | Public menu + pre-order picker live in the main `index` chunk (1,121 KB raw, build of 2026-12-02 01:37); partner editor is lazy `PartnerMenuManager` chunk 15.0 KB |

---

## 6. Summary of recommended actions

| Area | Action |
|---|---|
| S1, S3 | Split the read: public read returns active content only (`activeOnly` at the repository); management read stays owner-gated with `private, no-store`. |
| Public currency bug | Render dish prices with `PriceInCurrency` + item currency (same component the picker uses). |
| Null clearing | Distinguish `undefined` (keep) from `null` (clear) in `updateMenu`/`updateItem`. |
| S2 | Validate that `mediaId` belongs to this listing before enabling dish images. |
| Reorder | Add accessible move up/down using existing `sortOrder`. |
| Non-restaurant extras | New, separate model (see implementation plan) — do not stretch the restaurant menu. |
| Notifications | Owner decision: include pre-order lines in partner/customer booking emails. |

---

## 7. Phase B5 implementation update (2026-12-03)

Every BROKEN / PARTIAL restaurant finding above is resolved — see
[MENU_SERVICE_CATALOG_EXCELLENCE.md §4](MENU_SERVICE_CATALOG_EXCELLENCE.md):
S1 (public read visible-only, empty sections/menus dropped), S2 (`mediaId`
ownership, `MEDIA_NOT_OWNED`), S3 (public `private, no-cache`; management
`private, no-store`), currency display, null clearing, reorder, photos,
section navigation, pre-order lines in booking emails. "Priced optional
extras for any non-restaurant category" (§2.6, NOT IMPLEMENTED) is now the
listing catalog (migration 0058). S4 (dev `PAYMENTS_ENABLED` default) is
documented and unchanged; the product state remains disabled.
