# Menu & Service Catalog Excellence — Phase B5 closure report

Status: **implemented and verified, including both owner reviews**
(browsing-only menus and migration 0059; then the shared `Switch` and test
stability). The final full Playwright run gave 936 passed / 18 failed /
5 skipped of 959: the baseline's 17 with identical first errors, plus one
pre-existing Home accessibility scan that also failed before B5 (§17).
The second review found and fixed a real logout defect outside B5 (§17,
"Test stability"). 0 new regressions. Uncommitted, awaiting owner review.
Base: `main` @ `378e7e1`. Companion documents:
[audit](MENU_SERVICE_CATALOG_AUDIT.md) ·
[benchmark](MENU_SERVICE_CATALOG_BENCHMARK.md) ·
[implementation plan](MENU_SERVICE_CATALOG_IMPLEMENTATION_PLAN.md).

Payments: `PAYMENTS_ENABLED=false` remains the product state. Nothing in B5
charges, collects, prepays or confirms payment for any selection.

---

## 1. What existed

- Restaurant menus (0045), dish pre-order with server repricing, stale-price
  and mixed-currency protection, immutable snapshots (0057), customer /
  partner / admin booking detail. Kept and preserved.
- No offering catalog for any other category; no priced optional extras.
- Six defects in the restaurant menu (audit §2): hidden dishes served
  publicly, USD/EUR dishes shown as AMD, description/photo not clearable,
  unchecked photo references, no reorder, no photos or section navigation
  publicly, no pre-order in emails.

## 2. What was reused

| Reused | Where |
|---|---|
| `ListingService#getListing` visibility (published / owner preview / masked 404) | public catalog read |
| `ListingService#canManageListing` (owner / assigned manager / `listing.update`) | every catalog write and management read — no new authorization copy |
| `ListingService#assertNotUnderReview` (Phase A1 lock) | every catalog and menu write |
| `listingPublishReadiness.js` (one evaluator) | new `EXTRA_PRICE_INVALID` rule |
| `bookingQuote.isAcceptedQuoteCurrent`, `Money` | extras stale-price check, minor-unit arithmetic |
| `resolveConsumedRange` + `enumerateDates` | nights (checkout-exclusive) and rental days (inclusive) |
| `computeStayLength` (web) | the same semantics in the booking panel |
| 0057 snapshot pattern | `booking_item_catalog_selections` |
| `MenuPreorderSummary` | extras summaries (panel, checkout, booking details) |
| `QuantityStepper`, `PriceInCurrency`, `useConfirm`, `ApiErrorAlert` | picker, prices, deletes, errors |
| Restaurant pre-order step/dialog/sheet machinery in the widget | the same step hosts extras |
| `useCheckoutPreorder` | generalised into `useCheckoutSelections` (dishes and extras) |
| Notification listener + email templates | pre-order and extras lines |

## 3. What was implemented

See §§4–12. File list in §19.

## 4. The six restaurant issues — resolutions

| # | Issue | Resolution | Proof |
|---|---|---|---|
| 1 | Hidden dishes leaked through the public read | `listMenuTreeForListing(..., { visibleOnly: true })` for the public read; empty sections and menus dropped; separate owner-only `GET /listings/:id/menu/manage` (`private, no-store`) for the editor | integration `restaurantMenu.test.js` (B5 block) |
| 2 | USD/EUR dishes formatted as AMD | public menu renders through `PriceInCurrency` with the dish's own currency | web `ListingMenuSection.test.jsx` (B5) |
| 3 | Description / photo not clearable | `undefined` keeps, `null` clears (`keepOrClear`); editor sends `null` when emptied | integration B5 block, web `ItemForm` |
| 4 | Cross-listing / cross-tenant photo references | `MEDIA_NOT_OWNED` unless the media belongs to this listing; public join only resolves the listing's own non-deleted media | integration B5 block |
| 5 | No reorder controls | atomic `PUT …/sections/order` and `…/items/order` (exact id set) + accessible move up/down buttons with focus retention | integration + web tests |
| 6 | No photos / section navigation publicly; no pre-order in emails | shared `OfferingSections` (section links, "show all", photos, venue-declared note); booking-created and booking-confirmed emails list pre-order lines | web + unit `emailTemplates.test.js` |

**Closure addition — browsing-only menus (owner review, migration 0059).**
The owner review found that a restaurant could not publish its menu without
also accepting pre-orders: every active dish was orderable. Each menu now
has a switch, "Guests can pre-order dishes from this menu when reserving a
table" (`accepts_preorders`), which defaults to on so existing menus keep
their behaviour. When it is off:

- the menu stays public, with every dish, price and photo, and says "This
  menu is for browsing. Dishes are ordered at the restaurant.";
- the booking panel offers no pre-order for that menu (none at all when
  every menu is browsing-only);
- the server refuses its dishes (`422 MENU_ITEM_UNAVAILABLE`, the same path
  as a hidden dish);
- the table reservation is untouched.

A restaurant can mix the two, for example a pre-orderable dinner menu and a
browsing-only wine list. The A1 readiness count of orderable dish prices
follows the same set. In the partner editor, the badges on hidden menus and
dishes said "Active — visible to customers", the opposite of the truth.
This pre-existing defect was found while doing this work; they now read
"Hidden from customers", and a browsing-only menu shows "Browsing only —
no pre-orders".

Also preserved: table-only reservations, table + pre-order, late-night
opening hours, server repricing, stale-price and mixed-currency protection,
snapshots, booking concurrency protection (existing suites unchanged and
green; one boundary moved deliberately — §6).

## 5. Catalog capability matrix (all nine categories)

| Category (type / unit) | Offering types | Pricing bases | Page sections (heading) | Booking extras | Notes |
|---|---|---|---|---|---|
| Hotel (HOTEL / HOTEL_ROOM) | food & drinks, services, packages | item, booking, person, night, person × night | Dining · Services & extras · Packages | yes (nightly stays; per-night bases never on an hourly stay) | room price unchanged |
| Apartment (PROPERTY) | food & drinks, services, packages | same as hotel | Food & drinks · Services & extras · Packages | yes | whole-unit stay |
| Villa (PROPERTY) | same | same | same | yes | demo: barbecue sets |
| Guest House (PROPERTY) | same | same | **Meals** · Services & extras · Packages | yes | demo: breakfast, family dinner |
| Restaurant (RESTAURANT / TABLE) | **its menu** (unchanged model) | dish price × portions | Menu | dish pre-order from pre-order-accepting menus only; a menu can be browsing-only (0059); catalog extras refused (`EXTRAS_NOT_SUPPORTED`, `CATALOG_NOT_SUPPORTED`) | table stays free; reservations never depend on pre-order |
| Tour (TOUR / TOUR_DEPARTURE) | food & drinks, services, packages | item, booking, person | **Meal options** · **Add-ons** · Packages | yes; per person = held seats | seats untouched |
| Car Rental (CAR_RENTAL / VEHICLE) | services, packages (no food) | item, booking, **day** | **Extras & equipment** · Packages | yes; per day = inclusive calendar days | no guests, never per person |
| Attraction (ATTRACTION / TOUR_DEPARTURE) | food & drinks, services, packages | item, booking, person | Food & drinks · **Visit extras** · Packages | yes | only partner-stored facts |
| Entertainment (entertainment-venues → ATTRACTION) | same as attraction | same | Food & drinks · Services & extras · Packages | yes | demo: 24-item food & drinks menu |

Every item is **display-only** (no price, or not offered for pre-order) or
**display + optional pre-order** (priced). Display-only items cannot be
requested through the API (`EXTRA_UNAVAILABLE`). No catalog is ever required;
empty sections are never shown.

## 6. Exact pricing rules

`line total = unit price × quantity × multiplier` (integer minor units,
server-authoritative; the client sends ids and quantities only).

| Basis | Quantity | Multiplier |
|---|---|---|
| Per item | 1 … partner limit | 1 |
| Per booking | fixed 1 | 1 |
| Per person | fixed 1 | people on the item (guests; a departure's held seats) |
| Per night | 1 … partner limit | nights = checkout-exclusive (`resolveConsumedRange`) |
| Per person per night | fixed 1 | people × nights |
| Per day | 1 … partner limit | inclusive calendar rental days |

- A basis that already counts people or the whole booking fixes the
  quantity at 1 — people are never multiplied twice.
- Missing people for a per-person basis is refused (`EXTRA_GUEST_COUNT_REQUIRED`), never assumed.
- A basis that does not apply (per night on an hourly stay, per day on a
  stay) is refused (`EXTRA_NOT_APPLICABLE`).
- One subtotal per currency; mixed currencies are refused
  (`EXTRA_CURRENCY_MISMATCH`) and the panel blocks them before submit.
- A changed price is refused with the current lines (`EXTRAS_PRICE_CHANGED`,
  409) and must be accepted explicitly; the hold is kept.
- The extras subtotal is **never** added to the booking's charged total and
  is shown separately ("payable at the venue"). The base price, quote and
  booking total of every category are unchanged.

### Quantity limits — technical vs business (owner question 5)

| Limit | Value | Kind | Why |
|---|---|---|---|
| Restaurant dish portions per line | **500** (was 20) | technical abuse ceiling | 20 blocked a party of 40 ordering one dish each; 500 covers a banquet within SMALLINT and the 2-decimal subtotal contract. What a venue can serve is confirmed by the venue. |
| Distinct lines per pre-order / extras selection | 30 | technical (request size, one `IN (…)` query) | unchanged |
| Catalog item per booking | **partner-configured** (`max_quantity_per_booking`, default 1) | business limit | e.g. "2 child seats" — the partner's real stock |
| Ceiling of that partner limit | 500 | technical | DB CHECK `BETWEEN 1 AND 500` |
| Multiplier | 65 535 | technical (SMALLINT storage) | refused beyond (`EXTRA_QUANTITY_INVALID`) |

Large groups remain possible: per-person bases scale with the party size;
countable items go up to the partner's own limit.

## 7. Availability, capacity and confirmation semantics

- A per-booking maximum is **not** inventory. No capacity engine exists for
  extras, so every selection is a **request subject to partner
  confirmation** — never shown as guaranteed, prepared, fulfilled or paid.
- Partners can hide an item (public never sees it) or pause it (shown as
  "Currently unavailable", not requestable).
- Selections have no status of their own; they follow the booking:
  PENDING_VENDOR → "Requested — waiting for the partner's confirmation";
  CONFIRMED / COMPLETED → "The partner confirmed this booking. Settle these
  extras at the venue."; REJECTED / CANCELLED → "Not provided — nothing to
  pay". No new status transitions were introduced.

## 8. Payment hard stop

- `PAYMENTS_ENABLED=false` remains the product state (production default
  `false`). Finding S4: the development default is `true`
  (`config/index.js`, `devDefault: true`) — documented, unchanged in B5
  (an unrelated production configuration change was out of scope); B5 does
  not depend on the flag.
- Proven in isolation, with the payment-enabled path forced on in a test
  (`payments/catalogExtrasPaymentIsolation.test.js`):
  - A booking carrying a 15 000 AMD extra produces a payment request for
    the booking total only (30 000), with no extra in it.
  - When the partner confirms, the payment is captured at 30 000. Every
    payment transaction is 30 000 (or has no amount).
  - Both payment confirmations (`payment.succeeded`, to the customer and to
    the partner) carry 30 000 and no extra title or amount.
- Menu pre-orders (`payments/restaurantPaymentNotRequired.test.js`, same
  forced path): a reservation with a 24 000 AMD dish pre-order has a
  booking total of 0 and is not payment-required.
  - `POST /payments` is refused with `409 PAYMENT_NOT_REQUIRED`, writing no
    payment and no transaction.
  - The partner's confirmation keeps it `NOT_REQUIRED_ON_PLATFORM` and
    `PAY_AT_VENUE`.
  - No `PAYMENT` notification exists for that booking.
- With the product state (`PAYMENTS_ENABLED=false`), `POST /payments` is
  refused with `503 PAYMENTS_DISABLED` before any booking is read
  (`payments/paymentsDisabledGate.test.js`).
- Every surface says "payable at the venue · subject to the partner's
  confirmation · nothing is charged online"; no prepaid wording anywhere.

## 9. Historical data integrity

- Restaurant tables (0045) and 0057 snapshots are not moved, rewritten or
  read differently; migration 0058 is additive.
- `booking_item_catalog_selections` stores title, section, language, basis,
  quantity, multiplier, unit price and line total as accepted;
  `catalog_item_id` is `ON DELETE SET NULL`. A later price change, rename or
  deletion never rewrites a booking (integration test).

## 10. Email notification behaviour

- `booking.created` (to the partner), `booking.requested` and
  `booking.confirmed` (both to the customer) append the requested dishes / extras: quantity × title (basis),
  line total and currency, then "Payable at the venue and subject to the
  partner's confirmation. Nothing was charged online." — HY/EN/RU.
- Payload carries titles, quantities, amounts only — no guest names, contact
  details or notes (integration + unit tests). Emails are plain text, so a
  partner-authored title cannot inject markup. No test email reaches a real
  customer (console/test providers only).

## 11. Phase A1 compatibility

- One evaluator: new blocking rule `EXTRA_PRICE_INVALID` (section
  `catalog`, field `catalog.items`) for visible pre-orderable items with an
  unusable price; display-only items and the catalog itself stay optional.
- Wizard readiness lists catalog items under "Menu & services" with a link
  to the catalog page; menu items keep "Menu".
- Under-review lock on every catalog write (integration test: 409
  `LISTING_UNDER_REVIEW`); private preview works through the public read
  for the owner only (anonymous 404 until published).
- No published listing is unpublished or rewritten.

## 12. Security

| Threat | Control | Test |
|---|---|---|
| Cross-listing / cross-tenant item ids | orderable query filters by the booked unit's listing (`lci.listing_id = ? AND lcs.listing_id = ?`) | extras suite |
| Display-only / hidden / paused injection | only visible, available, pre-orderable, priced items are orderable | extras suite |
| Client price / title manipulation | ignored; server reads the catalog | extras suite |
| Quantity abuse | Zod bounds + partner limit + fixed bases + multiplier ceiling | unit + integration |
| Mixed currencies, stale prices | refused, hold kept | extras suite |
| Unauthorized catalog read/write | owner / assigned manager / `listing.update` only; 401/403 | catalog suite |
| Cross-tenant photos | `MEDIA_NOT_OWNED`; public join resolves only the listing's own media | catalog + menu suites |
| Hidden content / draft leakage | visible-only public reads; unpublished listing = masked 404 except owner preview | catalog + menu suites |
| Shared-cache leakage | public reads `private, no-cache` (+ `Vary: Authorization`); management `private, no-store`; no public cache (D6) | catalog + menu suites |
| Under-review bypass | A1 lock on every write path | catalog suite |
| XSS | text stored/served as data, rendered as React text; emails plain text | catalog suite |
| Notification data exposure | no PII in payload | extras suite |
| Concurrent submits | one booking, one snapshot | extras suite |
| Restaurant flow regression | existing pre-order suite green | restaurant suite |
| Ordering from a browsing-only menu | orderable query requires `rm.accepts_preorders = 1`; the dish is refused with `MENU_ITEM_UNAVAILABLE` | restaurant pre-order suite |
| Unauthorized pre-order switch | menu PATCH is owner-only (other owner and customer 403, anonymous 401); Zod accepts only a boolean | restaurant pre-order suite |
| Extras or dishes reaching a payment | payment request, capture, transactions and `payment.succeeded` payloads carry the booking total only; a restaurant with a dish pre-order is refused payment (`PAYMENT_NOT_REQUIRED`) | payment isolation suites |

Strix: no configured session was available in this environment; not run,
no scanner result is claimed.

## 13. Migrations 0058 and 0059 — upgrade, rollback, data preservation

Additive only: five new tables (`listing_catalog_sections`,
`listing_catalog_section_translations`, `listing_catalog_items`,
`listing_catalog_item_translations`, `booking_item_catalog_selections`), no
change to any existing table. The down migration drops the five tables in
reverse dependency order.

Verified twice:

1. **Real data** (`travelhub_test` right after the pre-change Playwright
   baseline, at schema 0057, holding the demo data plus everything the e2e
   suite created, including restaurant pre-order snapshots): `CHECKSUM TABLE`
   of all 153 pre-existing tables taken before 0058, after it, after its
   rollback and after re-applying it — **identical at every step**. Row
   counts unchanged throughout: 5 restaurant menus, 14 sections, 32 dishes,
   2 historical pre-order snapshots, 166 bookings / booking items, 177
   listings.
2. **Clean database** (integration suite, `migrations.test.js`): tables,
   CHECK constraints (price ≥ 0; price and currency both set or both empty;
   pre-orderable implies priced; per-booking maximum 1…500), three foreign
   keys on the selections table, rollback keeps the restaurant tables,
   re-apply succeeds.

**0059** (closure) adds one column, `restaurant_menus.accepts_preorders
TINYINT(1) NOT NULL DEFAULT 1`. Its down migration drops only that column.

- **Real data** (`travelhub_test` after the B5 full runs: 158 tables, 34
  menus, 9 historical pre-order snapshots): roll back to 0058 (the
  reference), apply, roll back, re-apply. At every step, every other table's
  `CHECKSUM TABLE` was identical to the reference, and so was the content of
  every original `restaurant_menus` column (per-row CRC fingerprint). After
  each rollback `restaurant_menus` itself was checksum-identical to the
  reference. After each apply, all 34 menus had `accepts_preorders = 1`.
- **Clean database** (`migrations.test.js`): the column is NOT NULL with
  default 1; the rollback removes only that column; re-apply succeeds.

## 14. Performance

Measured on the local test API (60 sequential requests per endpoint after 5
warm-ups):

| Endpoint | p50 | p95 | Payload |
|---|---|---|---|
| Restaurant menu (EN / HY / RU) | 6.5–8.0 ms | 8.1–11.2 ms | 2.3 / 2.6 / 2.7 KB (unchanged) |
| Hotel catalog | 7.4 ms | 10.6 ms | 4.0 KB |
| Entertainment venue catalog (24 food & drink items) EN / RU | 8.4 / 8.7 ms | 12.2 / 12.1 ms | 6.9 / 7.2 KB |
| Car rental catalog | 7.8 ms | 9.6 ms | 1.5 KB |
| Listing without a catalog | 6.4 ms | 8.4 ms | 92 B |

The pre-change menu figure recorded in the audit (p50 23.2 ms, p95 30.2 ms)
was taken while the full e2e baseline was loading the machine, so the two
latency figures are not a like-for-like comparison; the payload comparison
is (unchanged). The catalog tree is one query per table (sections, section
translations, items, item translations) — no N+1. Public reads send
`Cache-Control: private, no-cache` and `Vary: Authorization`.

Bundle (production build):

| Chunk | Before | After |
|---|---|---|
| Main `index` JS | 1,138.55 KB (330.65 KB gzip) | 1,159.45 KB (335.12 KB gzip) — **+4.47 KB gzip (+1.4%)** |
| Main `index` CSS | 160.64 KB (27.74 KB gzip) | 162.88 KB (28.15 KB gzip) |
| `PartnerMenuManager` | 15.35 KB | 16.02 KB (reorder, photos) |
| `PartnerCatalogManager` (new, lazy) | — | 14.54 KB (4.59 KB gzip) |
| `ListingDetailPage` | 10.70 KB | 11.17 KB |

The main-bundle growth is the public catalog sections and the booking-panel
extras step. They join the Listing Detail sections that already lived in
the main bundle before B5; moving Listing Detail sections out of the main
bundle is an existing, separate optimisation and was not started here.

## 15. HY / EN / RU

- Every new string exists in all three languages (locale parity: 4,119 base
  keys in each file, no empty value, every Russian plural has its `_few`
  form). Partner-authored titles and descriptions live in their own
  translation table; a missing language falls back to English, then to any
  written language, and the page marks that text with its real `lang`.
- Verified in the browser in all three languages at every width (§16),
  including long Armenian and Russian titles (wrapping, no overflow).
- Category headings follow the category: hotel "Dining", guest house
  "Meals", tours "Meal options" / "Add-ons", car rental "Extras &
  equipment", attractions "Visit extras", venues "Food & drinks".

## 16. Viewports, keyboard, touch, screen reader, motion

Automated (`tests/e2e/listingCatalog.spec.js`, screenshots in
`apps/web/test-results/visual-qa/b5-*`):

- Hotel (food menu, services, packages) and entertainment venue (24-item
  food & drinks menu) × HY / EN / RU × 390, 430, 768, 1024, 1280, 1440,
  1920 px = 42 runs: headings, section links, "show all" / "show fewer",
  no horizontal overflow, no console error, reduced motion emulated.
- Villa, apartment, guest house, tour, car rental and attraction catalogs ×
  HY / EN / RU × the same seven widths = 126 runs: the category's own
  heading, a real item in that language, no horizontal overflow, no console
  error, reduced motion emulated. (The first closure covered 390 and
  1440 px only; the second owner review completed the other five widths.)
- Restaurant menu × HY / EN / RU × the seven widths = 21 runs (second owner
  review): the localized "Menu" heading, dishes listed, a section link that
  moves to its section, no overflow, no console error.
- Guest house meals and car-rental extras × HY / EN / RU at 390 px (heading,
  no food section on the car, no overflow).
- Restaurant menu with section links; its hidden dish never served.
- Restaurant menu switched to browsing-only by its owner in the partner
  editor (1280 px, axe), then on the public page: the menu and the "for
  browsing" note are shown, a table can be reserved, and no pre-order is
  offered (closure addition). The switch is operated with the mouse on its
  drawn track and on its label text, saved, and still off after a reload.
- The same switch on a phone (390 px, touch): a tap on the track and on the
  label text flips it, and Cancel keeps the saved value.
- Listing without a catalog: no catalog section, no extras block.
- axe: no serious or critical violation in the catalog sections (390 and
  1440 px) or on the partner catalog page.
- End-to-end booking with an optional extra (2 guests × 2 nights breakfast
  = 16,000 AMD) through panel, checkout, guest and partner views.

Manual browser review (built-in browser), with the fixes it produced:

| Finding | Fix |
|---|---|
| Section links targeted the `<section>`, not its title (the page convention) — caught by the existing Listing Detail spec | anchor id on the heading, `aria-labelledby` on the section, `scroll-margin-top` from the page's layout token |
| Extras summaries said "Pre-order subtotal" | own label "Extras subtotal" (HY/EN/RU) |
| Partner tag "Requestable · up to 1" on per-person / per-night items | plain "Requestable" when the basis already counts people or the booking |
| Phone: checkbox rows squeezed name and price into a narrow column | the checkbox sits under the name and price |
| Dialog listed fewer extras before dates, without saying why | the panel's "Choose your dates and party to see every extra" note inside the dialog |
| Demo seed attached venue pictures (building illustrations) to dishes | removed — a venue image never poses as an item |

Keyboard: the extras dialog moves focus to its title, Tab reaches each
control and "Done" (visible focus ring), focus stays in the dialog;
reorder buttons keep focus when they reach the end of a list; "show all" is
a real button with `aria-expanded` / `aria-controls`; section links are real
links. Touch: checkboxes have the design system's 44 × 44 px target;
countable extras reuse the booking panel's existing quantity stepper, whose
buttons are 36 px (`$button-height-sm`) — above the WCAG 2.2 AA minimum
(24 px, 2.5.8), below the 44 px AAA target; that shared stepper was not
changed in B5. Reduced motion: the page's section reveal and the section
links' transition are disabled under `prefers-reduced-motion` (the
screenshot matrix runs with it emulated); nothing else in the catalog
animates.

## 17. Verification results

Final results after the second owner review (every run below includes the
final runtime code: 0059, the menu switch, the badge fix and the logout
fix):

| Check | Result |
|---|---|
| API unit (Jest) | **123 suites, 1,185 / 1,185 passed** |
| API integration (Jest, `travelhub_test`) | **145 suites, 2,179 / 2,179 passed** (full rerun) |
| API contract project | no contract tests exist (`tests/contract` holds only a placeholder at `378e7e1`); Jest exits 1 with "No tests found" — pre-existing |
| Web unit (Vitest), final | 447 files: **4,005 / 4,005 passed**, 0 skipped, 224 s, nothing else running (the closure run's 4 failures and `App.test.jsx`'s skipped file are explained under "Test stability") |
| UI package (`packages/ui`, Vitest) | **45 files, 311 / 311 passed** |
| `packages/shared` (`node --test`) | the package has 0 tests |
| Lint | 0 errors in every workspace; web 153 and ui 87 warnings, all in code B5 did not write (the one warning in a B5-touched test file is a mock line already present at `378e7e1`); API 0 |
| Prettier (B5 source, tests, styles, locales; SQL has no Prettier parser) | 144 files clean |
| Locale parity HY / EN / RU | 4,124 keys each (plural forms normalised), none missing, none empty |
| Production build + prerender | exit 0 |
| Migrations 0058 and 0059 | upgrade, rollback and re-apply verified on real data and a clean database (§13) |
| Playwright — pre-change baseline | **737 passed / 17 failed / 5 skipped of 759** |
| Playwright — after B5, before the closure (post4) | **788 / 17 / 5 of 810** |
| Playwright — closure run (post7) | 820 / 22 / 5 of 847: the baseline's 17, plus 5 explained under "Test stability" |
| Playwright — final full run (second owner review) | **936 passed / 18 failed / 5 skipped of 959**, fresh seed, nothing else running: the baseline's 17 with identical first errors, plus `accessibility.spec.js:92` (below) |
| Playwright — `listingCatalog.spec.js` | **200 / 200 passed** in the final run and in a separate run |
| Playwright — the specs this review changed or explained | `partnerProfile`, `partnerStaff`, `reviewReply`, `partnerListingWizard`, `priceIntegrity`, `inventory`, `inventoryAccessibility`: all passed; `phase18` 5 / 6 (the baseline's `:112`) |
| New regressions | **0** |

The one failure outside the baseline, `accessibility.spec.js:92` (Home at
390 px, search sheet open, axe), is not a B5 regression and its root cause
is narrowed but not reproduced on demand:

- It failed in 3 of 8 full runs, including baseline run 1 on the pre-B5
  tree, always among the first tests of a run. B5 changed none of Home, the
  shared `Modal` or this spec.
- Each time axe flagged a text colour washed toward white by a different
  amount (`#707a85` at 4.36, `#717b86` at 4.3, a link at `#3b75dc` 4.4),
  while the settled colour, `$color-gray-600` `#5b6773`, is about 5.9 : 1 on
  white. That is the real colour seen through an overlay that was not yet
  fully painted.
- Settled, the subtitle lies under the sheet's opaque white panel and its
  50 % backdrop, the page behind is `aria-hidden`, no animation runs, and
  axe never measures it.
- 5 runs against a freshly restarted dev server and 15 repeats of the exact
  scan under CPU load all passed. Without a reproduction no fix was
  applied; the next step is to keep a trace of the failing moment
  (`--trace retain-on-failure`) in a future full run.

### Shared Switch (second owner review)

`packages/ui` `Switch` renders a `<label>` holding a visually hidden native
`<input type="checkbox" role="switch">` (1 × 1 px, clipped), the drawn
track (`aria-hidden`) and the label text. Driven in Chromium with real
input on the visible parts (mouse at 1280 px, touchscreen at 390 px):

| Consumer | Mouse: track / label text | Touch: track / label text | Keyboard Space | Persisted after reload |
|---|---|---|---|---|
| Menu editor "Guests can pre-order…" | flips / flips | flips / flips | flips both ways | yes (saved menu reopens off) |
| Search filters drawer (policy toggles) | flips / flips | flips / flips | — | URL gains `policy_pets_allowed=true` |
| Admin Feature Flags (admin) | flips / flips | — | — | yes, and reverted |
| Notification preferences (customer) | — | flips / flips | — | yes, and reverted |
| Admin CMS new page "Published" | flips / flips | — | — | not saved (form only) |
| Partner catalog section and item switches | flips / flips | — | — | not saved (form only) |
| Restaurant dish and menu "visible" switches | — | flips / flips | — | not saved (form only) |
| Feature Flags as a MODERATOR (disabled) | unchanged / unchanged | unchanged / unchanged | never focused by Tab; Space does nothing | no write request sent |

The event chain is the native one: a click on the track or text is a
click on the `<label>`, which clicks the input and fires `change`. **Root
cause:** a locator defect, not a pointer defect. `getByRole('switch').click()`
aims at the hidden input's 1 × 1 px box, which the drawn track covers, so
Playwright refuses the click ("intercepts pointer events"); people never
click there. The component was not changed. The B5 tests now click and tap
the track and the label text. Not driven: the wizard's
`MetadataFieldRenderer` and `ContentStep` switches (same component, same
markup).

### Test stability (second owner review)

Every failure below was traced to a cause; none was accepted because its
file was unchanged.

**Post7's five extra Playwright failures.** From 21:16 to 21:24 local time,
every test in post7 ran 2–4× slower than the same test in the baseline,
passing tests included. Before and after that window, tests ran at or below
baseline time. All five extra failures fall inside the window:

- `partnerProfile.spec.js:61` and `partnerStaff.spec.js:58`: **a real logout
  defect, now fixed.** UserMenu navigated home and then awaited `logout()`.
  With React Router's `v7_startTransition` the navigation is a transition,
  while the session clear was an urgent update, so React rendered the clear
  first, against the protected page still on screen. That page's
  `RequireAuth` then redirected to `/en/auth/login?redirect=…`. A browser
  script with no load and no delay reproduced it on **8 / 8** logouts from
  `/en/partner` and `/en/partner/staff`, and again with the home page
  already loaded (4 / 4). The tests passed when the machine was fast only
  because `toHaveURL(/\/en$/)` caught the URL during the ~25 ms it was
  briefly `/en`; under load the check ran after the redirect. Fix:
  `logout({ navigateAway })` runs the navigation and the session clear in
  one `startTransition`, so the next page and the signed-out state commit
  together (`AuthProvider.jsx`, `UserMenu.jsx`). After the fix: **12 / 12**
  logouts end on `/en` (including a 1.5 s delay on the home page module),
  4 / 4 with the home page loaded, and the login page never appears, not
  even briefly. New unit tests reproduce the defect and fail without the fix.
- `reviewReply.spec.js:121`: the test logs in six times inside one
  30-second budget; in the slow window its last login ran out of time
  (`Test timeout of 30000ms exceeded` while waiting for `/en/partner`).
- `partnerListingWizard.spec.js:243` (30 s timeout; 8.6 s in the baseline)
  and `phase18.spec.js:57` (`h1` not found within 10 s; 1.9 s in the
  baseline): slowed past their own timeouts inside the same window.
- A controlled reproduction (14 CPU-burning threads beside the five specs)
  failed `partnerProfile:61` and `partnerStaff:58` at the logout redirect,
  `reviewReply:121` on its time budget, and the baseline `phase18:112`.
  `partnerListingWizard:243` and `phase18:57` passed under that load.

**The four web Vitest failures** (closure run, 355 s, against 224–234 s for
clean runs):

- `SearchFiltersDrawer.test.jsx` (2 tests, a protected Search file, not
  edited): the drawer commits typing through a real 400 ms debounce
  (`useDebouncedCommit`), and the tests assume consecutive `user.type`
  keystrokes land within 400 ms of each other. When a jsdom render took
  longer, the debounce fired mid-typing and the spy saw an extra call.
  Wall-clock sensitive by design; it passes on a quiet machine.
- `ListingGallery.test.jsx`: the lightbox is `React.lazy`. Its first cold
  transform runs through the one transformer every test file shares, and it
  can outlast `findByRole`'s 1 s default when another file is transforming
  a large graph at the same time: 0 / 10 failures alone, **1 / 8** paired
  with `App.test.jsx`, 1 / 3 with the four files together. Fixed by warming
  the lightbox module once in `beforeAll`, the approach `App.test.jsx`
  already documents: **0 / 12** paired after the fix. No assertion changed.
- `PartnerApplicationPageContent.test.jsx`: one test types about 50
  characters into four fields; it took 7.1 s for the file in the slow run
  (1.6 s quiet) and hit the 5 s test timeout. Passes on a quiet machine;
  not changed.
- `App.test.jsx` (reported as 7 skipped): its `beforeAll` cold-imports the
  whole HomePage graph, which takes 5–9 s here, under Vitest's 10 s default
  hook timeout. It overran even with only one other file in the run. The
  warm-up now has its own named 30 s budget; it asserts nothing, and every
  test keeps its own timeouts.

**`priceIntegrity.spec.js:290` (409 on the USD hold).** The guide walk's one
departure unit is shared: `inventoryAccessibility.spec.js` sells one day in
175–194 out entirely, and `inventory.spec.js` reserves places on days
155–344 (one flow takes the final place). The USD test held 2 places on
day 175 plus a random 0–119, so on some runs it landed on a sold-out day
and the API rightly refused it. Fixed by isolation: that test now books on
days 350–364, which no other spec writes to; assertions unchanged.

How the full runs were isolated: web on port 5183, API on 4000
(`NODE_ENV=test`, `travelhub_test`), and env overrides with no `.env` edits.
The baseline ran from a frozen copy of the pre-change tree. The other local
project on port 5173 was never stopped or changed.

The arithmetic: 759 + 51 new tests = 810 (post4). The closure added 37
more: 36 catalog runs for six categories × three languages × two widths,
and 1 browsing-only menu run, for 847. The second owner review added 112:
the phone touch test for the pre-order switch, 90 catalog runs (the six
categories' other five widths) and 21 restaurant menu runs, for 959.

Run history:

- Baseline run 1 had a CORS misconfiguration in the harness (731 / 23 / 5).
- Baseline run 2 was interrupted.
- Baseline run 3 is authoritative.
- After B5, run "post2" (before the final design fixes) gave
  787 / 18 / 5. Its one extra failure was the known `accessibility.spec.js:92`
  flake, which passed 5/5 on rerun.
- Run "post3" was cut short by a Windows restart at 23:43. Its extra
  failures are all "worker process exited unexpectedly", so it is kept as
  evidence only.
- Run "post4", on a fresh seed, was the authoritative run before the
  closure.
- Run "post5" (closure code) gave 823 / 19 / 5 of 847. The first of its two
  extra failures was the new browsing-only test, whose locator clicked the
  switch's visually hidden 1 × 1 px input; Playwright refused, because the
  drawn track covers that pixel. It was a locator defect, not a component
  defect (§17, "Shared Switch"). The second was `priceIntegrity.spec.js:290`,
  a 409 caused by another spec selling the same day out (§17, "Test
  stability").
- A Windows restart at 18:50 stopped the test servers. Run "post6" started
  shortly after and ran in a degraded environment: from the first test,
  throughput was 1–5 tests a minute, and the timeouts cascaded into state
  left behind (132 failed, 233 skipped). It is kept as evidence only, like
  post3.
- Run "post7", on a fresh seed, was the closure's final full run.
- Second owner review: a first final run was stopped during its build so
  the extended catalog matrix could join it. Run "final", on a fresh seed
  with no other process running, is the authoritative full run
  (936 / 18 / 5 of 959).

## 18. Pre-existing defects in the baseline

The pre-change baseline (frozen copy of `378e7e1` plus the owner's
uncommitted Search work, isolated on web 5183 / API 4000 / `travelhub_test`)
finished **737 passed, 17 failed, 5 skipped of 759**. None of the 17 touch a
B5 surface; every one fails after B5 with the same first error:

| Spec | Test | First error |
|---|---|---|
| `accessibility.spec.js:239` | Admin Listing Detail axe | timeout |
| `admin.spec.js:212` | approving a rejected listing leaves the REJECTED filter | timeout |
| `adminListingDetail.spec.js:71` | reachable from the moderation list | timeout |
| `adminListingDetail.spec.js:164` | approve and reject-with-notes from the detail page | timeout |
| `hotelStayAvailability.spec.js:241` | full stay flow | element not visible |
| `partnerBookableUnits.spec.js:84` | two room types, then edit one | timeout |
| `partnerBookableUnits.spec.js:149` | single-unit property | timeout |
| `partnerCalendarMobile.spec.js:116` | time-sliced departure persists times | timeout |
| `partnerRoomAuthoringAccessibility.spec.js:113` | HOTEL_ROOM authoring axe | timeout |
| `payments.spec.js:186` | SUCCESS simulated payment summary | timeout |
| `phase18.spec.js:112` | mobile price + CTA bar | element not visible |
| `public.spec.js:60` | gallery, pricing, amenities, location (looks for `֏`/AMD) | element not visible |
| `public.spec.js:80` | 5 demo partner organizations | element not visible |
| `publicRoomsAccessibility.spec.js:298` | stay-aware Rooms axe | "Rooms" heading not visible |
| `publicRoomsAccessibility.spec.js:318` | sold-out Select Room by keyboard | "Rooms" heading not visible |
| `publicRoomsAccessibility.spec.js:373` | selected-room badge | "Rooms" heading not visible |
| `reviewModeration.spec.js:91` | report a review, admin rejects it | timeout |

Known flakes seen in either tree and green on rerun:
`accessibility.spec.js:92` (failed in baseline run 1, 5/5 on rerun) and
`adminNavigation.spec.js:257`.

## 19. Files

158 files, all uncommitted: 150 B5 files (63 new source and test files,
4 new documents, 83 modified) and 8 changed in the second owner review
outside the catalog feature, listed last below. The closure added 7 of the
150 to the 143 first reported: the
two 0059 migration files and `MenuForm.module.scss` (new), and
`MenuForm.jsx`, `menuPreorder.test.js`,
`ListingReservationWidget.restaurant.test.jsx` and
`restaurantPaymentNotRequired.test.js` (modified). The three Search files in the working tree
(`SearchFiltersDrawer.test.jsx`, `SearchResults.jsx`,
`SearchResults.test.jsx`) were already modified before B5. They are not
B5's and were not touched; their SHA-256 values are unchanged.

- **API domain and errors:** `core/domain/listingCatalog.js` (new),
  `listingPublishReadiness.js`, `restaurantPreorder.js`, `errors/AppError.js`.
- **Database:** `migrations/0058_listing_catalog.{up,down}.sql`,
  `migrations/0059_restaurant_menu_preorders.{up,down}.sql`,
  `seeds/demo/seedDemoListingCatalogs.js` (new; test/demo seed only),
  `cli/seedDemo.js`.
- **Listings module (API):** catalog controller, DTO, repository, service,
  validators and `cacheHeaders.js` (new); restaurant menu controller, DTO,
  repository, service and validators; `listingController.js`,
  `listingService.js`, `module.container.js`, `module.routes.js`,
  `routes/v1.js`.
- **Bookings module (API):** `optionalSelectionsSummary.js` (new),
  `bookingDto.js`, `bookingService.js`, `bookingValidators.js`,
  `mysqlBookingRepository.js`, `module.container.js`.
- **Notifications:** `emailTemplates.js`, `notificationListener.js`.
- **API tests:** `listingCatalog` (unit + integration),
  `listingCatalogExtras`, `catalogExtrasPaymentIsolation`,
  `optionalSelectionsSummary` (new); `restaurantMenu`,
  `restaurantMenuPreorder`, `restaurantPaymentNotRequired`, `migrations`,
  `listingPublishReadiness`, `emailTemplates` (extended).
- **Web — public Listing Detail:** `ListingCatalogSection`,
  `OfferingCatalog/*`, `ExtrasPicker`, `OptionalExtrasField` (new); the
  reservation widget, restaurant menu section, section navigation and
  headings.
- **Web — partner:** `PartnerCatalogManager/*`,
  `PartnerListingCatalogPageContent` (since Phase 2.3
  `PartnerListingSectionContent`), `OfferingManagement/*`
  (`ReorderControls`, `ListingMediaPicker`), partner and manager catalog
  pages (new); `PartnerMenuManager/*` (with `MenuForm.module.scss`, new),
  wizard readiness, listing row
  actions and list.
- **Web — bookings:** `BookingItemExtras`, `useCheckoutExtras`,
  `useCheckoutSelections` (new); checkout, booking detail, partner and
  admin booking detail, `MenuPreorderSummary`, `useCheckoutPreorder`.
- **Web — data and utilities:** catalog queries and mutations, menu
  reorder mutation and management query, `catalogTranslations`,
  `listingCatalog`, `moveInOrder`, `priceAmountValidation` (new, each with
  tests); `api/listings.js`, query keys, menu mutations, `menuPreorder.js`,
  `publishReadiness.js`, `categoryPresentation.js`,
  `listingDetailSections.js`, `listingSectionHeadings.js`,
  `apiErrorFeedback.js`, `routes/index.jsx`.
- **Locales:** `en`, `hy`, `ru` `common.json`.
- **E2E:** `tests/e2e/listingCatalog.spec.js` (new, 200 tests).
- **Docs:** this report, the [audit](MENU_SERVICE_CATALOG_AUDIT.md),
  [benchmark](MENU_SERVICE_CATALOG_BENCHMARK.md),
  [implementation plan](MENU_SERVICE_CATALOG_IMPLEMENTATION_PLAN.md) (new);
  `API_SPECIFICATION.md` (catalog endpoints, extras on bookings).
- **Second owner review, outside the catalog feature (8, modified):**
  - logout fix: `apps/web/src/providers/AuthProvider.jsx`,
    `apps/web/src/components/UserMenu/UserMenu.jsx`, with tests in
    `AuthProvider.test.jsx` and `UserMenu.test.jsx`;
  - test stability: `apps/web/src/modules/listings/components/ListingDetailPageContent/ListingGallery/ListingGallery.test.jsx`
    (lightbox warm-up), `apps/web/tests/unit/App.test.jsx` (warm-up
    budget), `apps/web/tests/e2e/priceIntegrity.spec.js` (own guide days);
  - `docs/FRONTEND_ARCHITECTURE.md` §11.3 (the logout order).
  These can be committed apart from B5 (§22).

## 20. Deploy requirements

1. Run migrations 0058 and 0059 (`npm run db:migrate`) **before** the new
   API starts. Both are additive (five new tables; one defaulted column),
   so the current API keeps working on the migrated schema.
   Rollback is `npm run db:migrate:down` twice (0059, then 0058), after
   rolling the API back. Rolling back 0059 forgets which menus were
   browsing-only. Rolling back 0058 drops the five catalog tables, and with
   them every catalog and every extras snapshot recorded since the release.
   Take a backup (`npm run db:backup`) before rolling back.
2. Deploy the API and the web build together. The web build calls the
   catalog endpoints and the owner-only menu read (`…/menu/manage`); the API
   accepts optional `extraSelections` on bookings.
3. Production starts with empty catalogs; partners write them.
   `seedDemoListingCatalogs` runs only through `db:seed:demo`, which forces
   `NODE_ENV=test`. Never run it against production.
4. Keep `PAYMENTS_ENABLED=false`. No new environment variable, secret or
   third-party service is introduced.
5. No CDN or shared-cache rule needs changing. Catalog and menu responses
   already send `private` cache headers.

## 21. Deferred (not started; outside B5 scope or needing an owner decision)

- **Stock and inventory for extras.** Availability is a partner on/off
  switch, and every request is confirmed by the partner. There are no
  counted stock levels.
- **Online payment for extras.** This waits on the payments go-live
  (`PAYMENTS_ENABLED`). B5 never charges, prepays or marks extras paid.
- **Partner editing of extras after booking.** The guest's snapshot is
  immutable; a change today means a new request.
- **POS or menu import.** No POS integration exists, so none is claimed.
- **AI translation or description writing.** None is used; missing
  languages fall back truthfully.
- **Allergen statements beyond the six venue-declared dietary markers
  (D5).**
- **44 px stepper buttons** in the shared booking-panel quantity stepper
  (36 px today, AA but not AAA). This is a design-system change affecting
  every vertical.
- **Code-splitting Listing Detail sections** out of the main bundle. This
  optimisation predates B5.
- **Strix scan.** Not run: no configured session was available.

## 22. Suggested commit message

```
feat(listings): unify menus and service catalogs with optional extras

Phase B5. Restaurants keep their menu with six fixes (hidden dishes no
longer public, each dish in its own currency, clearable description and
photo, own-listing photos only, reorder, public photos / section links /
pre-order in emails); every other category gets a listing catalog of
food & drink, services and packages in HY/EN/RU, display-only or
requestable. A restaurant can publish a menu for browsing only, with
table reservations unaffected.

- migration 0058: five additive catalog tables, verified upgrade,
  rollback and re-apply with unchanged checksums on real data
- migration 0059: per-menu accepts_preorders switch (default on, so
  existing menus are unchanged), verified the same way
- server-priced extras on bookings: per item / booking / person /
  night / person-night / day, partner maximum (≤500), one currency,
  stale price needs explicit acceptance, immutable snapshot
- extras subtotal shown apart from the booking total; requested,
  confirmed by the partner, paid at the venue (PAYMENTS_ENABLED=false)
- partner and manager catalog editor; A1 review lock on every write
- private cache headers, tenant-scoped media, no PII in notifications
- extras and menu pre-orders never enter a payment request, a capture
  or a payment confirmation
- unit, integration and 200 Playwright tests across all nine categories,
  seven widths and three languages
```

The eight files of the second owner review are separable (§19). If they
are committed on their own:

```
fix(auth): land on the home page after logging out of a protected page

UserMenu navigated home and then awaited logout(). With React Router's
v7_startTransition the navigation is a transition while the session
clear was urgent, so RequireAuth on the still-mounted protected page
redirected to /auth/login?redirect=… (8/8 logouts from /en/partner).
logout({ navigateAway }) now runs both in one startTransition.
```

```
test: isolate the USD guide booking and steady two cold-import waits

- priceIntegrity: the USD hold books days 350–364, which no other spec
  sells out
- ListingGallery: warm the lazy lightbox before its 1 s findByRole
- App: give the HomePage warm-up hook its own 30 s budget
```
