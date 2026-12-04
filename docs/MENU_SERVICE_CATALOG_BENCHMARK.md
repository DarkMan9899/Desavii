# Menu & Service Catalog — International Benchmark (Phase B5.2)

Status: **research, 2026-12-02**. Sources are public help centres, developer
documentation and vendor pages found by web search on this date. Where only
a third-party page (integrator, reseller, scraper vendor) was available, or
a capability could not be confirmed, it is marked **UNVERIFIED**. Private
dashboards were not accessed; nothing here describes unseen private
behaviour.

Decision keys: **SELECT** (in proposed B5 scope), **DEFER** (valuable, later
phase), **REJECT** (does not fit Desavii or the payment rule).

---

## 1. Restaurant platforms

### OpenTable
- Sources: [Experiences feature](https://opentable.com/restaurant-solutions/products/features/experiences), [Experiences setup guide (AU)](https://restaurant.opentable.com.au/content/experiences-setup-guide), [Experiences explainer](https://restaurant.opentable.com/resources/?p=11138)
- Confirmed: bookable "Experiences" (set menus, tastings, classes) sold prepaid or paid at the restaurant; optional **add-ons** (e.g. wine pairing) with a name, description and base price; fees vary by region.
- Desavii equivalent: restaurant menu pre-order (pay at venue).
- Gap: no "experience" product type; no add-ons for other categories.
- Value high · complexity medium.
- Decision: **SELECT** the add-on *shape* (name, description, price, optional) for non-restaurant extras; **REJECT** prepaid experiences (payment rule); **DEFER** set-menu experiences.

### SevenRooms
- Sources: [Events, Experiences and Add-ons](https://sevenrooms.com/en/platform/acquire/events-experiences/), [Online payments blog](https://sevenrooms.com/en/blog/drive-revenue-online-payments/), [Upsell automation (London)](https://sevenrooms.com/en/blog/how-london-restaurants-are-increasing-sales-with-upsells-automation/)
- Confirmed (vendor marketing): "Upgrades" place prepaid add-ons and pre-order items inside the reservation flow (cakes with 48-hour notice, pairings, chef's menus); pre-purchase helps kitchen forecasting.
- UNVERIFIED: performance figures (vendor-reported).
- Desavii equivalent: pre-order inside the reservation widget — already matches the "inside the flow, not an afterthought" placement.
- Gap: **lead-time per item** (e.g. 48 h notice) does not exist.
- Decision: **DEFER** lead-time per item; **REJECT** prepayment.

### TheFork
- Sources: [App Store listing](https://apps.apple.com/us/app/-/id424850908); menu structure only from third-party scraper docs ([apify](https://apify.com/parsebird/thefork-scraper.md)) — **UNVERIFIED**.
- Reported: à la carte and fixed-price menus with sections and dish prices on the restaurant page; offers as short labels.
- Desavii equivalent: public menu with sections and prices — matches.
- Decision: **SELECT** nothing new (parity); public menu fixes (currency, inactive leakage) keep parity honest.

### Toast
- Sources: [Modifier groups (platform guide)](https://doc.toasttab.com/doc/platformguide/adminAddingModifierGroupsAndModifiers.html), [Menu hierarchy](https://doc.toasttab.com/doc/platformguide/adminMenuHierarchy.html), [Configure allergens on menu items](https://support.toasttab.com/en/article/Configure-Allergens-on-Menu-Items)
- Confirmed: menu → groups → items; **modifier groups** shared across items with inheritance; 86 (out-of-stock) per item cascades to modifiers created from items; allergen configuration on menu items.
- Desavii equivalent: menu → sections → items; `is_active` ≈ 86.
- Gap: modifiers; structured allergens.
- Decision: **DEFER** modifiers (POS ordering complexity, not needed for reservation pre-orders); **DEFER** structured allergens (must not invent claims — needs owner-approved taxonomy and legal wording).

### Square for Restaurants
- Sources: [Modifiers and categories](https://squareup.com/help/us/en/article/6426-modifiers-and-categories-with-square-for-restaurants), [Allergen and dietary info per seat](https://squareup.com/help/ie/en/article/8638-add-allergen-and-dietary-information-to-seats), [Item modifiers in Square Online](https://squareup.com/help/article/6869)
- Confirmed: modifier sets per channel, sold-out status per modifier; online items may show dietary designations (dairy-free, gluten-free, halal, kosher); in-store allergens captured per seat.
- Desavii equivalent: dietary markers (partner-declared).
- Decision: **SELECT** "declared by the venue" framing for dietary markers; **DEFER** per-guest dietary notes on the reservation (personal data — needs privacy review).

### Lightspeed Restaurant
- Sources: [Order Ahead](https://www.lightspeedhq.com/uk/pos/restaurant/order-ahead/), [Order Anywhere](https://www.lightspeedhq.com/uk/pos/restaurant/order-anywhere/), [O-Series Deliverect menu settings](https://o-series-support.lightspeedhq.com/hc/en-us/articles/31329329756315-Advanced-Deliverect-menu-settings)
- Confirmed: back office adds modifiers, allergens, descriptions and images to items; item availability can be paused/reactivated.
- UNVERIFIED: modifier-level allergen display online.
- Decision: **SELECT** dish images (already in schema, gated on ownership validation); **DEFER** modifiers.

## 2. Accommodation platforms

### Booking.com
- Sources: [Connectivity — managing room rates](https://developers.booking.com/connectivity/docs/room-type-and-rate-plan-management/managing-roomrates), [Meal plan codes](https://developers.booking.com/connectivity/docs/codes-mpt), [Demand API — prices](https://developers.booking.com/demand/docs/accomodations/prices-accommodations)
- Confirmed (developer docs): a room rate links a room type and rate plan with optional meal plan (breakfast / half board / full board) and value-added services; charge mode `per_person_per_night = unit_amount × guests × nights`.
- UNVERIFIED: exact extranet labels.
- Desavii equivalent: none for meals/extras.
- Decision: **SELECT** pricing bases (`PER_BOOKING`, `PER_PERSON`, `PER_NIGHT`, `PER_PERSON_PER_NIGHT`) for accommodation extras; **REJECT** meal plans as rate plans (would change room price semantics).

### Airbnb
- Sources: [Help article 251 — extra fees](https://www.airbnb.com/help/article/251), [Host fees topic](https://www.airbnb.com/help/topic/1476)
- Confirmed: optional extras must be disclosed in the listing before booking; built-in fees (pet, extra guest, cleaning); collecting fees off-platform is restricted with limited exceptions.
- UNVERIFIED: a 2026 "services" product (third-party claim only).
- Desavii lesson: **disclose extras before booking** and keep the price visible on the listing.
- Decision: **SELECT** "shown on Listing Detail before booking"; **REJECT** host-side post-booking charge requests (payment rule).

### Cloudbeds
- Sources: [Create and configure add-ons](https://myfrontdesk.cloudbeds.com/hc/en-us/articles/360004338693), [Add-ons FAQ](https://myfrontdesk.cloudbeds.com/hc/en-us/articles/8860304844955-Add-Ons-FAQ)
- Confirmed: seven charge types including **Per Guest** and **Per Guest Per Night**; **Stock Inventory** option limits how many add-ons sell; an add-on may not be offered on some dates.
- UNVERIFIED: per-night stock semantics.
- Decision: **SELECT** charge types; **DEFER** stock inventory (capacity-constrained extras must not be shown as unlimited — until stock exists, such services are "on request, subject to partner confirmation" with a per-booking maximum).

### Rental-management platforms (Guesty, Hostaway)
- Sources: [Guesty Guest App upsells](https://help.guesty.com/hc/en-gb/articles/33469764321693), [Guest App vs Booking Engine upsells](https://help.guesty.com/hc/en-gb/articles/38659478074909-Understanding-the-difference-between-Guest-App-Upsells-and-Booking-Engine-upsells), [Hostaway upsells blog](https://www.hostaway.com/blog/short-term-rental-upsell/)
- Confirmed (Guesty): upsell **requests require manager approval**; early check-in with chosen arrival time; refunds manual on cancellation (beta).
- UNVERIFIED: Hostaway approval step.
- Decision: **SELECT** "requested, subject to partner confirmation" semantics; **DEFER** post-booking upsells (guest portal).

## 3. Tours and activities

### GetYourGuide
- Sources: [Supplier FAQ](https://getyourguide.supply/connectivity/supplier-faqs), [Bókun — GYG add-ons sync](https://docs.bokun.io/docs/otas-online-travel-agencies/getyourguide/gyg-addons-sync), [Rezdy — GYG extras](https://support.rezdy.com/hc/en-us/articles/24196140006812-GetYourGuide-How-to-manage-product-Extras-in-your-GetYourGuide-product)
- Confirmed: add-ons (drinks, audio guides, helmets) imported from the reservation system; per-booking add-ons **not supported** on GYG (per person only, per Bókun); pricing categories (Adult/Child/…).
- Decision: **SELECT** `PER_PERSON` and `PER_BOOKING` for tours/attractions; **DEFER** age-band pricing of extras.

### Viator
- Sources: [Partner API (2.0)](https://docs.viator.com/partner-api/technical), [Implementing booking questions](https://partnerresources.viator.com/travel-commerce/merchant/implementing-booking-questions/)
- Confirmed: tour grades (product options — meals, transport) with per-age-band pricing matrix; booking questions; freesale vs on-request.
- Desavii lesson: options that change the base product are **product variants**, not extras. B5 keeps extras additive and never alters the base departure price.
- Decision: **REJECT** tour grades in B5 (would change booking-price semantics); **DEFER** booking questions.

### FareHarbor
- Sources: [Tour add-ons blog](https://fareharbor.com/blog/how-to-use-tour-add-ons-to-increase-bookings-and-customer-satisfaction), [Hawaiʻi add-on strategies](https://fareharbor.com/blog/make-every-booking-count-hawai%CA%BBi-add-on-strategies-powered-by-fareharbor)
- Confirmed: add-ons via custom fields in checkout (gear rental, sunscreen, dry bags); warns too many choices cause booking fatigue.
- UNVERIFIED: per-booking vs per-customer setting.
- Decision: **SELECT** a small cap on active extras per listing and a compact, collapsible extras step.

### Bókun
- Sources: [How to add extras to experiences](https://docs.bokun.io/docs/products/product-settings-experience/how-to-add-extras-to-experiences)
- Confirmed: extra priced **per person** toggle; **maximum quantity per booking** or uncapped.
- Decision: **SELECT** `maxQuantityPerBooking`.

### Klook
- Sources: [Klook Pass Seoul](https://www.klook.com/en-SG/activity/74595-seoul-pass/) (consumer page only)
- Confirmed (consumer view): optional premium add-on chosen from a dropdown, default "None".
- UNVERIFIED: merchant configuration.
- Decision: **SELECT** "none selected" default (extras always opt-in).

## 4. Car rental

### Turo
- Sources: [How Extras work — hosts](https://help.turo.com/en_us/how-extras-work-hosts-rkKLHExEc.md), [Offering Extras](https://help.turo.com/en_us/offering-extras-rkKLHExEc.md), [Adding Extras to a trip](https://help.turo.com/en_us/adding-extras-to-your-trip-r1Fb44eVc.md)
- Confirmed: host-set extras priced **per day or per trip**, $0–$999; quantity "if applicable"; examples: prepaid refuel (per trip), unlimited mileage (per day), child seat.
- UNVERIFIED: unlimited quantity.
- Decision: **SELECT** `PER_DAY` (using Desavii's existing **calendar-day** rental count) and `PER_BOOKING` for vehicles.

## 5. Events and attractions

### Eventbrite
- Sources: [Organizing an event — add-ons](https://www.eventbrite.com/help/en-us/articles/624500/[slug]/), [Sell more than tickets with add-ons](https://www.eventbrite.com/blog/solutions/ticket-add-ons/)
- Confirmed: add-ons with variations, hidden when withdrawn; sold without reducing ticket inventory.
- Decision: **SELECT** "hidden" = inactive extra keeps existing booking snapshots; **REJECT** add-ons purchasable without a booking.

### Attraction ticketing (Tiqets, Fever)
- Sources: [Tiqets travel guide (third party)](https://www.thetraveler.org/tiqets-travel-guide-for-booking-attractions-and-experiences/) — **UNVERIFIED**; [Fever immersive ticketing](https://business.feverup.com/industries/immersive-ticketing-software/)
- Reported: audio guide / free cancellation chosen on the attraction page before checkout; Fever offers checkout upsells (merch, F&B).
- Decision: **SELECT** extras on attraction/entertainment listings (audio guide, F&B) as pay-at-venue requests.

---

## 6. UX reference pass (21st.dev, 2026-12-02)

Searched: restaurant menu blocks, quantity steppers, add-on selectors, order
summaries. References studied: "Restaurant Menu Block" (dotted leaders,
dietary note), "Menu Item Card", "Quantity Stepper" / "Quantity" (min/max,
press-and-hold), "Plan Add-on Selector" (checkbox rows + live total),
"Order Summary Separator", "Seat Picker" (removable selection chips,
animated subtotal).

Design contract derived (rebuilt in Desavii tokens, nothing copied):
- Public menu: section chips that scroll to sections (horizontal, scrollable at 390), dish row = title · leader · price, description below, declared dietary badges; no cards-per-dish grid.
- Extras step: checkbox row for quantity-1 extras, stepper only where `maxQuantityPerBooking > 1`; live subtotal in an `aria-live="polite"` region; selections summarised as removable chips in the booking summary.
- Reject: rolling-digit animations and shake-on-limit (motion noise, reduced-motion conflicts), glass/pricing-card styling, emoji markers.

---

## 7. Selected feature set (summary)

| Feature | Source pattern | Decision |
|---|---|---|
| Public menu correctness (currency, active-only) | parity with TheFork/OpenTable | SELECT |
| Dish images (owned media only) | Lightspeed, Square Online | SELECT |
| Partner reorder | all POS | SELECT |
| Section navigation | TheFork (reported), common menu UX | SELECT |
| Optional extras for HOTEL/PROPERTY/TOUR/ATTRACTION/CAR_RENTAL | Cloudbeds, Bókun, Turo, OpenTable add-ons | SELECT (pay at venue, subject to confirmation) |
| Pricing bases incl. per day (calendar days) and per person per night | Booking.com, Cloudbeds, Turo | SELECT |
| Max quantity per booking | Bókun | SELECT |
| Disclose before booking | Airbnb | SELECT |
| Stock / capacity inventory for extras | Cloudbeds | DEFER |
| Lead time per item | SevenRooms | DEFER |
| Modifiers / variants / tour grades | Toast, Square, Viator | DEFER / REJECT |
| Structured allergens | Toast, Square | DEFER (owner + legal) |
| Prepaid experiences / deposits | OpenTable, SevenRooms | REJECT (payment rule) |
| Post-booking upsells | Guesty, Hostaway | DEFER |
| Catalog sync with POS / channel managers | GYG/Bókun/Rezdy sync | DEFER (document only) |

---

## 8. Phase B5 implementation update (2026-12-03)

Owner refinement: the catalog is not only priced extras — any applicable
category may publish a full browsable food & drinks menu, services and
packages, each item display-only or display + optional pre-order. Selected
features above were implemented as decided; the per-booking maximum is a
partner-configured business limit (technical ceiling 500), and capacity-
constrained services remain requests subject to partner confirmation
(stock per date stays DEFERRED). The 21st.dev "dotted leader" candidate was
kept from tablet width up only (phones stack the price under the title).
