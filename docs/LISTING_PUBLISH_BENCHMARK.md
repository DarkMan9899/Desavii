# Listing Publish — International Benchmark (Phase A1)

This benchmark covers how comparable marketplaces take a listing from draft to live, and what Desavii takes from each. Design record: `docs/LISTING_PUBLISH_VALIDATION_EXCELLENCE.md`.

Research was done 2026-12-01 and extended 2026-12-02 (A1 closure: pricing, TheFork, Tripadvisor, Vrbo, Expedia). Only public help centres, partner hubs and developer docs were used. Third-party guides are labelled as such.

- No private partner dashboard was opened.
- No login, access restriction or paywall was bypassed.
- Nothing was copied.

Anything not confirmed by a primary source is **UNVERIFIED** and drove no requirement on its own.

## 1. Platform evidence

### Booking.com
- **Sources:** [developers.booking.com — preparing a property to be open/bookable](https://developers.booking.com/connectivity/docs/preparing-a-property-to-be-open-bookable); [connect.booking.com — property page score](https://connect.booking.com/user_guide/site/en-US/property-scores-api/property-scores/)
- **Confirmed:**
  - A property needs minimum content.
  - It needs inventory **with a price** for at least one date (within about 18 months) before it is bookable.
  - A "Ready to open" state can be read through the API.
  - A separate page score gives actionable content advice.
- **Desavii already supports:** minimum content rules (server-enforced); per-unit and calendar pricing; readiness through the API.
- **Desavii was missing:** a priced-inventory requirement; a readable readiness state that matches enforcement.
- **Selected:** a priced-inventory gate, adapted per category; readiness the API exposes and enforces identically.
- **Rejected:** a numeric content score (it would be a fake metric); the 18-month calendar window (Desavii prices with standing unit and listing prices as well as calendar overrides).
- **Implemented in A1:** `UNIT_PRICE_REQUIRED` — every active paid unit needs a standing price, its own or the listing's. Readiness is enforced on submission, admin publish and moderator approval.
- **Later:** content score → no destination (rejected); partner analytics → another phase.

### Airbnb
- **Sources:** [help/article/1336](https://www.airbnb.com/help/article/1336); [help/article/3887](https://www.airbnb.com/help/article/3887); [help/article/4084](https://www.airbnb.com/help/article/4084); [help/article/883](https://www.airbnb.com/help/article/883); [help/article/52 — nightly price](https://www.airbnb.com/help/article/52); [Listings tab](https://www.airbnb.com/resources/hosting-homes/a/introducing-the-listings-tab-638)
- **Confirmed:**
  - Listing creation is step by step and ends in a publish step.
  - The nightly price is set during creation (help/article/52).
  - "Action required" states explain what to do.
  - Some activations wait on host identity verification.
  - The Listings tab lets a host view each listing.
- **UNVERIFIED:** whether publishing is technically blocked without a price; previewing a listing that has never been published.
- **Desavii already supports:** step-by-step creation; a price in the flow (Booking & pricing).
- **Desavii was missing:** an "action required"-style explanation when a moderator returns a listing.
- **Selected:** returned-for-changes status with the moderator's note on every step; clear next action.
- **Rejected:** a host identity gate at listing level (identity belongs to partner onboarding).
- **Implemented in A1:** `ListingSubmissionStatus` (under review / returned with the note / live); the "Next step" action on Final check.
- **Later:** partner identity → partner moderation UX (roadmap M4).

### Vrbo
- **Sources:** [help.vrbo.com — How do I list my property](https://help.vrbo.com/articles/How-do-I-list-my-property); [Expedia Group partner guide — listing on Vrbo](https://partner.expediagroup.com/en-us/resources/blog/step-by-step-guide-how-to-list-your-property-on-vrbo); [help.vrbo.com — integrated property managers](https://help.vrbo.com/articles/Integrated-Property-Managers-Add-additional-properties)
- **Confirmed (official):**
  - Onboarding collects amenities, rooms, photos and **rates**, then "Go live".
  - Integrated listings need minimum content before going live: photos, headline, description, **rates**, policies and local laws.
  - Most listings go live within about 24 h.
- **UNVERIFIED (third-party):** the minimum photo count is quoted as 5 or 6 (Guesty, Avantio); paid-plan "Preview" status (Guesty).
- **Desavii already supports:** photos, a description and policies required by the domain; rates per unit and listing.
- **Desavii was missing:** rates as a go-live requirement.
- **Selected:** rates as a requirement for paid categories.
- **Rejected:** a mandatory photo minimum — the owner decision keeps "5+ photos" optional.
- **Implemented in A1:** the standing-price rule; "5+ photos" stays an optional, never-counted suggestion.
- **Later:** local-law registration fields → another phase (integrations/compliance).

### Expedia Partner Central
- **Sources:** [developers.expediagroup.com — property status intro](https://developers.expediagroup.com/supply/lodging/docs/property_mgmt_apis/property_status/getting_started/intro); [requirements and best practices](https://developers.expediagroup.com/supply/lodging/docs/property_mgmt_apis/property/getting_started/requirements-best-practices); [rooms, rates & availability](https://welcome.expediagroup.com/en/tools/manage-rates-and-availability-in-expedia-partner-central/manage-rates-and-availability-in-expedia-partner-central); [content score tool](https://welcome.expediagroup.com/en/tools/improve-the-visibility-of-your-property/hotel-listing-content-and-rates-tool)
- **Confirmed:**
  - Minimum content is checked before a property goes live: inventory (at least one room type with availability in the next 365 days), the number of bookable units, and check-in/check-out times and policy.
  - Rates and availability are loaded per room type.
  - A content score comes with recommendations.
- **UNVERIFIED:** the term "quality score" (third-party only).
- **Desavii already supports:**
  - lodging check-in and check-out as required policies;
  - at least 1 bookable unit;
  - per-room base prices.
- **Desavii was missing:** per-room price verification.
- **Selected:** per-unit standing price for lodging; recommendations kept separate from requirements.
- **Rejected:** the 365-day availability requirement (Desavii units are open by default unless blocked); the score.
- **Implemented in A1:** a per-unit `UNIT_PRICE_REQUIRED` that names the room; Fix focuses that room's Edit control.
- **Later:** availability-calendar completeness → Calendar phase (already closed; no change).

### GetYourGuide
- **Sources:** [supply guide — activity standards and approval](https://www.getyourguide.supply/articles/the-essential-guide-to-activity-standards-and-approval-on-getyourguide); [supply FAQ](https://getyourguide.supply/components/sectionfaq)
- **Confirmed:**
  - A product is submitted for review, followed by an approval email.
  - Rejected products can be fixed and resubmitted.
  - Pricing and capacity are validated automatically.
- **UNVERIFIED:** whether a zero-price (free) product is accepted.
- **Desavii already supports:** submit-for-review in the domain (Step M2B).
- **Desavii was missing:** a UI path to submit (partners got a 403); pricing validated before review.
- **Selected:** a partner "Submit for review" action; server-confirmed success; resubmission after return.
- **Rejected:** —
- **Implemented in A1:** the action semantics fix; pricing truth before submission.
- **Later:** approval notifications → Booking ops + notifications phase.

### Viator and Tripadvisor Experiences
- **Sources:** [Viator product status definitions](https://help.supplier.viator.com/en/articles/253); [operatorresources.viator.com — new product review](https://operatorresources.viator.com/?p=43087); [Viator product standards](https://partnerresources.viator.com/?p=357)
- **Confirmed:**
  - Partners **submit for review** rather than publish.
  - Incomplete required fields are flagged before submission.
  - New products get a manual review within about 7 days.
  - Products must meet the Product Acceptance Criteria, then Quality Standards ("good"/"excellent"); listings below "good" may be removed.
  - Tripadvisor Experiences products are managed through Viator's Management Center, and reviews count across both.
- **Reported:** a per-product submission fee (Viator posts; amounts and terms vary).
- **Desavii already supports:** moderation review (M2B).
- **Desavii was missing:** flagging incomplete fields before submission; a correct action label.
- **Selected:** the pre-submission checklist; acceptance (blocking) kept separate from quality (optional).
- **Rejected:** a submission fee (a commercial decision, not A1); quality tiers (no data model behind them).
- **Implemented in A1:** the Final check checklist with blocking vs optional; Fix-to-field navigation.
- **Later:** quality tiers → not planned; moderation turnaround SLA → roadmap M4.

### Klook
- **Sources:** [Klook partner sign-up guide](https://www.klook.com/en-AU/blog/how-to-sign-up-klook-partner-guide); [Rezdy — connecting to Klook](https://support.rezdy.com/hc/en-us/articles/19867708629660-How-To-Connect-to-Klook) (third-party)
- **Confirmed:** products are created in the Merchant Portal and submitted for review and approval; an account manager follows up on commercial terms.
- **UNVERIFIED:** which price fields the portal validates before submission.
- **Desavii already supports:** submission and moderation.
- **Desavii was missing:** —
- **Selected:** nothing specific beyond the shared submit-for-review pattern.
- **Rejected:** an account-manager commercial step (not a product feature).
- **Implemented in A1:** covered by the shared patterns.
- **Later:** —

### OpenTable
- **Sources:** [OpenTable restaurant solutions](https://www.opentable.com/restaurant-solutions/); [restaurant.opentable.ca](https://restaurant.opentable.ca)
- **Confirmed:**
  - Diners reserve through the site and app.
  - Restaurants manage their own profile (location, **menu**, photos).
  - Reservations from the restaurant's own website are free on the listed plans.
- **UNVERIFIED:** per-market menu-upload terms.
- **Desavii already supports:** free table reservations (payment-exempt by contract); optional menus with dish prices.
- **Desavii was missing:** a check that pre-orderable dishes carry chargeable prices.
- **Selected:** keep the table free; require valid prices only on pre-orderable dishes; keep the menu optional (suggested, never required).
- **Rejected:** a reservation price or deposit; a mandatory menu.
- **Implemented in A1:** `MENU_ITEM_PRICE_INVALID` (only when the menu has dishes); the `ADD_MENU` and `ADD_AVERAGE_PRICE` suggestions; a link to the menu page.
- **Later:** —

### TheFork
- **Sources:** no official help or merchant documentation found publicly. Third-party: [Capterra — TheFork Manager](https://www.capterra.co.uk/software/1085063/TheFork-Manager); [Lightspeed partner page](https://www.lightspeedhq.com/uk/partners/thefork/)
- **Confirmed:** none from a primary source.
- **UNVERIFIED (third-party only):** a restaurant page with a booking widget; menus with prices on profiles; offers updated from the restaurant's system.
- **Implemented in A1:** nothing derived from TheFork. The restaurant rules above rest on OpenTable's evidence and Desavii's own contracts.

### Turo
- **Sources:** [help.turo.com — listing a vehicle](https://help.turo.com/listing-a-vehicle-ryVXrEeVq); [help.turo.com — pricing your vehicle](https://help.turo.com/setting-your-vehicle-price-S12VrVlVc); [Turo getting-started guide](https://turo.com/car-rental/united-states/host-hub/resources/getting-started-guide)
- **Confirmed:**
  - Hosts set a **daily price** (or automatic pricing), availability and pickup during listing.
  - A review (24–48 h) happens before going live.
  - A duplicate VIN blocks a listing.
  - Mileage terms are set at creation.
- **Desavii already supports:** daily pricing (PER_DAY; calendar days, inclusive — unchanged); one vehicle per listing; review.
- **Desavii was missing:** a daily price requirement before submission.
- **Selected:** a car rental needs a standing daily price (vehicle or listing).
- **Rejected:** VIN uniqueness (no VIN field — that would invent a requirement); dynamic pricing.
- **Implemented in A1:** the standing-price rule for VEHICLE units.
- **Later:** dynamic pricing → not planned.

### Eventbrite
- **Sources:** [Eventbrite help — creating ticket types](https://www.eventbrite.com/support/articles/en_US/How_To/how-to-create-custom-ticket-types); [Eventbrite — create an event](https://support.eventbrite.com/hc/it/articles/34824366421522-Create-an-event); [Eventbrite UK pricing](https://www.eventbrite.co.uk/pricing)
- **Confirmed:**
  - A ticket is explicitly **Paid, Free or Donation** — "free" is a deliberate choice, never an absence.
  - Free events publish at no cost.
  - "Save draft" and "Publish now" are separate, and there is a preview.
- **Desavii already supports:** an explicit listing price of 0 (the existing contract); a draft and a preview.
- **Desavii was missing:** a rule that missing price data is not "free".
- **Selected:** a free service must be stated (explicit 0); missing data blocks.
- **Rejected:** donation pricing; scheduled publishing.
- **Implemented in A1:** the standing-price rule (a price of 0 passes, a missing price blocks); the private preview banner.
- **Later:** —

### Fever
- **Sources:** [Fever partners — Event Creation (new flow)](https://feverpartners.zendesk.com/hc/en-us/articles/36036178418194-Event-Creation-new-flow)
- **Confirmed:** three modules must be complete before an event can be submitted for review; drafts can be saved at any time; preview on desktop, mobile and app.
- **Implemented in A1:** checklist completion by section; the preview.

### Trip.com and Rentalcars.com
- **Sources:** [Trip.com list-your-property FAQ](https://uk.trip.com/list-your-property/faq.html); [Rentalcars.com — how we work](https://integrate.rentalcars.com/en/how-we-work)
- **Status:** a completeness score (Trip.com) and a self-serve publish flow (Rentalcars.com) are **UNVERIFIED**. They drove nothing.

## 2. Cross-platform patterns adopted

1. **Submit for review ≠ publish** (GetYourGuide, Viator/Tripadvisor, Klook, Fever, Turo).
2. **Blocking requirements are kept apart from quality advice** (Booking.com, Expedia, Viator acceptance vs quality).
3. **Priced inventory before going live** (Booking.com, Vrbo, Expedia, Turo), adapted per category; a free service is explicit (Eventbrite).
4. **Each item is named with a way to fix it**, and returned listings explain why (Airbnb, Viator, GetYourGuide).
5. **Preview before going public** (Eventbrite, Fever, Klook).

## 3. Feature gap matrix

Classifications: IMPLEMENT IN A1 · ALREADY SUPPORTED · IMPROVE EXISTING · DEFER TO A2/A3/A4 · DEFER TO ANOTHER PHASE · REJECT WITH REASON · OWNER PRODUCT DECISION REQUIRED.

| # | Finding (source) | Classification | A1 outcome |
|---|---|---|---|
| B-01 | Partner action is "Submit for review" (Viator, GetYourGuide, Fever, Klook) | IMPLEMENT IN A1 | Done (it was a P0 bug: partners got 403) |
| B-02 | Blocking items listed before submission (Viator, Booking.com) | IMPLEMENT IN A1 | Done — one server evaluator |
| B-03 | Optional advice apart from requirements (Agoda, Expedia, Booking.com) | IMPROVE EXISTING | Done — % counts required rules only |
| B-04 | Numeric content score | REJECT | It would be a fake metric |
| B-05 | Items grouped by section, with a fix link (Fever, Resy) | IMPLEMENT IN A1 | Done — step and field focus, unit-level focus |
| B-06 | Returned reason shown (GetYourGuide, Viator, Airbnb) | IMPLEMENT IN A1 | Done |
| B-07 | Under-review state is read-only (Viator) | IMPLEMENT IN A1 | Done — lock on every content API path |
| B-08 | Preview before going live (Eventbrite, Fever, Klook) | IMPLEMENT IN A1 | Done — private, `no-store`, `noindex`, not bookable |
| B-09 | Save draft any time (Eventbrite, Fever) | ALREADY SUPPORTED / DEFER TO ANOTHER PHASE | Per-step save; field-level autosave deferred |
| B-10 | Priced inventory before opening (Booking.com, Vrbo, Expedia, Turo) | **IMPLEMENT IN A1** (owner decision 2026-12-02) | Done — category-aware standing price |
| B-11 | Identity before activation (Airbnb) | DEFER TO ANOTHER PHASE | Partner moderation M4 |
| B-12 | Duplicate-asset uniqueness (Turo VIN) | REJECT | No VIN field; it would invent a requirement |
| B-13 | Photo minimum and description length (Vrbo, third-party) | REJECT as requirements; **kept optional** (owner decision) | Reworded to discourage filler; never counted |
| B-14 | Menu not required for a table reservation (OpenTable) | ALREADY SUPPORTED + IMPLEMENT IN A1 (dish prices) | Done |
| B-15 | Automatic pricing validation (GetYourGuide) | IMPLEMENT IN A1 | Done |
| B-16 | Decision notifications and SLA (GetYourGuide, Viator) | DEFER TO ANOTHER PHASE | Booking ops + notifications; M4 |
| B-17 | Multi-device preview (Fever) | ALREADY SUPPORTED | Responsive Listing Detail |
| B-18 | Readiness status via API (Booking.com) | IMPROVE EXISTING | Done — §38.3 |
| B-19 | Scheduled publishing (Eventbrite) | REJECT | The publication period exists |
| B-20 | AI content suggestions | REJECT for readiness | AI is never the source of truth |
| B-21 | Explicit free vs paid (Eventbrite) | IMPLEMENT IN A1 | An explicit 0 passes; missing blocks |
| B-22 | Submission fee (Viator, reported) | REJECT | A commercial decision, outside A1 |
| B-23 | Quality tiers (Viator) | REJECT | No data model behind them |
| B-24 | Local-law registration (Vrbo, Expedia) | DEFER TO ANOTHER PHASE | Integrations/compliance |

There is no A2/A3/A4 item in this matrix: the roadmap's A-series content was not specified to me, and nothing here was assigned to it.
