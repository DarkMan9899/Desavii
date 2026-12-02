# Listing Publish / Validation Error Excellence (Phase A1)

Phase A1 takes a listing from draft to submitted. The goal is that a partner always knows what still blocks submission, where to fix it, and what happens next. The UI never claims a listing is ready when the server would refuse it.

Base: `main` at `f41ebb6` (= `origin/main`). Benchmark: `docs/LISTING_PUBLISH_BENCHMARK.md`.

## 1. Gate

| Tool | What it inspected | Compared / selected / rejected | Implementation impact |
|---|---|---|---|
| Graphify | An AST graph of the publication chain. API: the listings, availability, media and admin modules, `core/domain`, routes, errors and middleware. Web: the partner, listings, admin listing/moderation, availability and api modules. 453 files, 2,958 nodes, 6,968 edges, 137 communities. | Traced `submitForReview`, `publishListing` and `renewListing`, each into `#checkPublishReadiness`. Traced `ReviewStep` and `PartnerListingsList` into `usePublishListingMutation` and then `publishListing()`. `getListingCompleteness` has no edge to `#checkPublishReadiness`: it is a separate copy of the rules. | The UI calls the admin-only endpoint (B-01, B-02 below). The two rule sets have drifted (B-03). One pure evaluator now sits in `core/domain`, and all three server paths read it. |
| Context7 | react-hook-form `setError` / `shouldFocus` / `root.server`. TanStack Query v5 mutation `scope`, `useIsMutating`, and `onSettled` returning the invalidate promise. | `shouldFocus` cannot focus custom-registered or disabled controls (`Select`, map picker, stepper), so navigation owns focus and targets a stable `data-readiness-field` wrapper. `useIsMutating` is a cross-step "a save is still running" signal that works without rewriting every step mutation. | Submission is held while any write is in flight, and readiness is re-read after it settles (B-09). |
| 21st.dev | Six searches: multi-step wizard, onboarding checklist, error summary / form validation, autosave status, review & submit, stepper status. | **Adopted:** a stepper with complete / current / attention states (the "Steps" and "Stepper" patterns); a checklist split into required and optional items with clickable rows (the "Onboarding Checklist" and "Onboarding Steps with Progress" patterns); field validation with `aria-invalid` / `aria-describedby`; "send back to the conflicting step" (the "Cross-Question Validation Form" pattern); focusing the invalid field (the "Multi Step Form" pattern). **Rejected:** progress rings and scores (a fake metric), celebration animation, slide transitions, "mark as complete" toggles, and confirmation dialogs before a submission that can be undone (a pending review can be withdrawn by the moderator returning it). | The readiness panel, the error summary, and stepper attention markers. |
| desavii-frontend-design | Before implementation. | Navy and royal blue with restrained gold; no chips for status (text plus an icon); HY/RU wrapping; transform/opacity-only motion; reduced motion. | The panel is a plain sectioned list: an icon plus text for every state, never colour alone. |
| frontend-ui-engineering | Before implementation. | A container/presentation split (`usePublishReadiness` → `PublishReadinessPanel`); focus management on failure; announced status; mobile sticky actions are kept as they are. | — |
| Strix | See §9. | — | — |

## 2. Category requirement matrix (live metadata, test DB)

No category has a required attribute (`is_required` is false everywhere). Required policies come from the taxonomy seed. The common rules apply to every category, and A1 adds none.

| Category | Pricing model | Required policies | Common rules |
|---|---|---|---|
| Hotels, Apartments, Villas, Guest Houses | PER_NIGHT | cancellation_policy, check_in_time, check_out_time | ≥1 translation · ≥1 image that isn't rejected · location coordinates · city · ≥1 active bookable unit · a supported pricing model, if a price is set · a publication period at the first publish |
| Restaurants | PER_PERSON | — | same (**a menu is never required**) |
| Tours | PER_PERSON | cancellation_policy | same |
| Car Rentals | PER_DAY (calendar days, inclusive — unchanged) | cancellation_policy | same |
| Attractions | PER_PERSON | cancellation_policy | same |
| Entertainment Venues | PER_PERSON | cancellation_policy | same |

## 3. Architecture before

```
Wizard (URL-per-step, saves on Continue)
  ReviewStep ── usePublishListingMutation ── POST /listings/:id/publish   (admin-only: listing.publish)
            └─ ListingCompletenessWidget ── GET /listings/:id/completeness (second copy of the rules)
Partner list row "Publish" ── POST /listings/:id/publish                  (admin-only)
Server:
  submitForReview ─┐
  publishListing  ─┼─ #checkPublishReadiness → ValidationError(details[{field, issue}])
  renewListing    ─┘ (frozen path only)
  getListingCompleteness → {is_publish_ready, percent_complete (70% required + 30% optional), required_missing, recommended_missing}
```

## 4. Pre-change bug ledger

All of these were observed in the code and confirmed against the running local stack (API on `localhost:4000`, test DB).

| ID | Severity | Where | Defect |
|---|---|---|---|
| A1-01 | **P0** | `ReviewStep` → `usePublishListingMutation` → `POST /:id/publish` | The partner's final action calls an admin-only endpoint. Every partner (and every assigned manager) gets 403 `FORBIDDEN`, so a listing can never be submitted from the UI. There is no client for `submit-for-review` anywhere in the web app. |
| A1-02 | **P0** | `PartnerListingsList` row action "Publish" | Same 403 for partners and managers. The toast then shows the server's raw English `error.message`. |
| A1-03 | P1 | `getListingCompleteness` vs `#checkPublishReadiness` | The rules drifted. Completeness ignores a missing longitude, combines the coordinate and city checks into one `location` code, and never reports the publication period. A listing could show as "ready" in the widget and still be refused. |
| A1-04 | P1 | Completeness percentage | 30% comes from optional suggestions, so a listing with every requirement met shows less than 100%, and a blocking gap reads as "70% done". |
| A1-05 | P1 | `useListingWizardState.completedStepIds` | A check mark means "visited", not "valid". A step with a missing requirement still shows as complete. |
| A1-06 | P1 | `WizardProgress` | When a draft is resumed at an early step, the later steps are disabled, so a fix link can't reach them through the stepper. |
| A1-07 | P1 | `ApiErrorAlert` issue actions | "Go to step" navigates to the step but focuses nothing. Keyboard and screen-reader users land at the top of the page with no pointer to the field. |
| A1-08 | P1 | Wizard while `PENDING_REVIEW` | The server refuses every edit (`LISTING_UNDER_REVIEW`). The wizard still offers editing and a "Publish" button, so each save fails with a generic conflict. |
| A1-09 | P1 | Returned for changes (`PENDING_REVIEW:REJECTED` → DRAFT) | `moderation_notes` reaches the owner DTO, but the wizard never shows it. The partner can't see why the listing came back. |
| A1-10 | P2 | `useRegisterBookableUnitMutation` / `useUpdateBookableUnitMutation` | They don't invalidate listing readiness. With the app's 60 s default `staleTime`, readiness still says "add a bookable unit" right after one was added. |
| A1-11 | P2 | `PartnerListingsList` pending state | It compares `publishMutation.variables === listing.id`, but `variables` is `{id, publicationPeriodDays}`. The row never shows as pending, so a double click sends two requests. |
| A1-12 | P2 | Submission vs in-flight saves | If a step save is still running when the partner jumps to Review through the stepper, submission can run against data from before that save. |
| A1-13 | P2 | Owner preview | The owner can already open their draft on Listing Detail (owner gate plus `noindex`). But nothing links to it, nothing says it is a preview, and the booking panel looks live even though a hold returns 404. |
| A1-14 | P2 | Copy | The button says "Publish" for what is, for a partner, a submission. The success toast says "published". |
| A1-15 | P3 | Recommendations | The "<5 photos" and "<200-character description" hints read like requirements in the widget. A1 keeps them optional and words them as suggestions (benchmark B-13). |

## 5. Architecture after

```
core/domain/listingPublishReadiness.js — evaluateListingReadiness(listing, {definitions, hasBookableUnit, period})
   ├─ ListingService#checkPublishReadiness → submitForReview · publishListing (admin) · renew (frozen) → 422 details[]
   └─ ListingService#getListingCompleteness → GET /:id/completeness (additive structured read, §38.3 of API_SPECIFICATION.md)

Wizard (PartnerListingWizard)
   usePublishReadiness(listingId) — one read, refreshed on every step change (staleTime 0)
   ├─ WizardProgress: navigableStepIds (a saved draft opens every step), attentionStepIds (blocking, once passed / on Final check / fixing / returned)
   ├─ ListingSubmissionStatus — under review · returned (moderator note as text) · live
   ├─ StepReadinessNotice — while fixing (?returnTo=review): this step's items, "Show", "Back to final check"
   ├─ useReadinessFocus(?focus=<field>) → [data-readiness-field] → first focusable control, else the step heading
   └─ ReviewStep "Final check"
        ├─ error summary (focus on refusal, Fix per item)        ← mutation.error (server-confirmed)
        ├─ ListingCompletenessWidget — status, required-rule meter, next action, blocking by step, complete, optional
        ├─ publication period (only when the submission needs one), private preview link
        └─ useListingSubmission — submit for review (partner/manager) | publish (listing.publish); waits for in-flight writes
Partner list row: "Submit for review" (partner) | "Publish" (admin), translated toasts, correct pending row
Listing Detail: ListingPreviewBanner + booking off for any non-PUBLISHED listing (owner/manager/staff only — server rule)
```

## 6. Decisions

| Topic | Decision | Why |
|---|---|---|
| Single source of truth | One pure evaluator in `core/domain`, reused by the read and every enforcing path | A1-03: two copies had drifted. The read and the refusal are now asserted equal in integration for all 9 categories. |
| Contract | Additive `section`/`severity`/`blocking`/`params`; `field`/`issue` unchanged | Existing consumers (RenewListingModal, ApiErrorAlert, admin) keep working. |
| Percentage | Required rules only, `floor` (never rounds a blocked listing to 100) | A1-04. Benchmark B-03/B-04 (no fake score). |
| Publication period in the read | Reported (`requires_publication_period`), not evaluated | It is a submission parameter chosen on Final check, not listing content. |
| Action semantics | `listing.publish` holder → "Publish"; everyone else → "Submit for review" | A1-01/02/14. The server already enforced it (403); the UI now says what it does. |
| Pending saves | `useIsMutating` guard + readiness re-read on step change; mutations `onSettled` return their invalidation | A1-10/A1-12 (Context7: the TanStack Query v5 `isPending` lasts until the returned promise settles). A shared mutation `scope` was considered and rejected: it would have to be added to every step mutation across three modules for the same effect. |
| Focus | `data-readiness-field` wrappers plus a bounded rAF lookup, heading fallback | Context7: `setError(..., {shouldFocus})` can't reach custom controls (Select, map, stepper). |
| Optional suggestions | Kept the five existing deterministic hints, worded as suggestions, never counted | Benchmark B-13: no new minimums. AI is not used for readiness. |
| Preview | Reuse Listing Detail. Banner plus booking off for non-PUBLISHED | The server's visibility rule (404 for everyone else) and `noindex` already existed (B-08). |
| Locked states | Final check disables the action under review / live, and the banner explains it | The server refuses edits in those states (`LISTING_UNDER_REVIEW`, `LISTING_PUBLISHED_EDIT_BLOCKED`). |

## 7. Owner product decisions (resolved 2026-12-02 — see §13)

1. **Pricing truth before publication:** decided — category-aware, implemented (§13.1).
2. **"5+ photos" and "~200 characters":** decided — kept as optional guidance only, reworded so they don't invite filler (§13.3).
3. **Armenian stepper labels:** decided — fixed in A1 (§13.4).

## 8. Security

| Threat | Control | Evidence |
|---|---|---|
| Partner bypasses moderation via direct API | `POST /publish` requires `listing.publish` (admin) | Integration: a 403 for a complete listing in each of the 9 categories; the listing stays DRAFT |
| Invalid listing reaches review | Submission runs the evaluator on the row-locked stored listing | Integration: 422 issues equal the read for all 9 categories; deleting the only photo after a "ready" read is refused |
| Admin publishes an invalid listing | The same evaluator on `/publish` | Integration: the admin 422 issues equal the read |
| Double submit / race | Row lock + transition check | Integration: two parallel submits → exactly `[200, 409 INVALID_STATUS_TRANSITION]`, one audit row |
| Edit during review | `LISTING_UNDER_REVIEW` 409 | Integration |
| Readiness read by a non-owner (IDOR) | Owner / Manager / `listing.update` only | Integration: anonymous 401, another user 403, unknown 404 |
| Private preview leak | The server returns 404 for non-owners. The page is `noindex`. Prerender excludes non-published listings. | E2E checks the robots meta. The prerender check is in §10. |
| XSS through the moderator note | Rendered as React text, never HTML | Unit: an `<img onerror>` note renders as text, with no `img` element |
| Raw server messages shown | Every surface uses translated keys (no `error.message`) | Unit: the list toast and the Final check summary |

Strix 1.7.0 and Docker are installed. No LLM provider key is configured and the Strix cloud account is not signed in, so **Strix was not run**. Secrets were not requested. These are targeted tests, not a scanner result, and they do not claim the system cannot be attacked.

## 9. Tests

- API unit: `tests/unit/core/domain/listingPublishReadiness.test.js` (15).
- API integration: `tests/integration/listings/listingPublishReadiness.test.js` (38). For each of the 9 categories: read/refusal parity, the bypass, and the complete-submit path. Also: a restaurant without a menu, the contract shape, longitude, revalidation, the period, double submit, edits under review, admin publish, and permissions. The pre-existing exact-detail assertions in `listingWizardFlow` and `pricingModelSupport` were updated to the full contract, which makes them stronger.
- Web unit:
  - `publishReadiness.test.js`, `ListingCompletenessWidget.test.jsx`, `ListingSubmissionStatus.test.jsx`, `useListingSubmission.test.jsx`, `useSubmitListingForReviewMutation.test.jsx`;
  - `ReviewStep.test.jsx` (rewritten: semantics, double submit, saving, locked, preview, error summary and focus);
  - `PartnerListingWizard.test.jsx` (+9: stepper, Fix and focus, notice, returned, under review, toast);
  - Listing Detail (+4 preview), the partner list and row actions, and `WizardProgress` (+2).
- E2E `tests/e2e/listingPublishReadiness.spec.js` (196): the 189 Final check matrix (9 categories × HY/EN/RU × 390/430/768/1024/1280/1440/1920). Each case checks the server-backed meter, the action label, no horizontal overflow and no console errors, plus axe at 390 and 1440. Then 7 flows: keyboard Fix and focus, refused submit and focus, submit and lock, returned note (RU), private preview (noindex, no booking), reduced motion, and visual evidence.
- `phase18.spec.js` was updated to the readiness meter. `bookingWidget.spec.js` had a date-dependent defect: Toros is closed on Mondays, and "today + 41" became a Monday. It now skips the closed weekday, with assertions unchanged.

Closure additions (2026-12-02):

- **API unit:** the evaluator suite grew to 23 tests (the pricing matrix, the restaurant dish rule, the unit list).
- **API integration:**
  - `listings/listingPublishSecurity.test.js` (44 tests): per-category pricing parity for read and submit; a unit base price; an explicit 0 as free; a restaurant with and without a menu; an invalid dish price; 6 manipulated-price refusals; approval re-check; the under-review lock on 9 paths plus operational inventory; tenant and staff refusals; preview privacy, caching, booking and discovery; plain-text notes; sanitized errors.
  - `listingPublishReadiness.test.js` fixtures now carry category prices.
- **Web unit:** menu items and unit labels in the checklist, `parseApiError` params, and readiness util mapping.
- **E2E:** the stepper audit (3 locales × 7 widths) and the keyboard/focus test.

## 10. Performance

| Measure | Before (HEAD `f41ebb6`) | After (A1) |
|---|---|---|
| Main JS chunk that holds the wizard (`index-*.js`), raw / gzip | 1,127,984 B / 322,552 B | 1,145,904 B / 328,003 B (+17.9 KB / +5.4 KB, +1.6 %) |
| `GET /listings/:id/completeness`: database reads | listing, category metadata, units (3) | the same 3 reads — the evaluator is pure |
| `GET /listings/:id/completeness`: latency, 30 sequential calls, local test API | not measured separately | p50 9.4 ms · p90 12.7 ms · max 17.9 ms |
| Readiness requests in the wizard | once, on reaching Review | once on mount, plus once per step change (each step saves before navigating) |

How these were measured:

- The "before" bundle was built from a `git archive HEAD` export in the scratchpad. `@desavii/ui` resolves to the working tree, so the small `WizardProgress` delta is not part of the difference.
- The latency figures come from the local API on Windows, so they are relative numbers, not a production SLO.
- The motion is a `transform: scaleX()` meter only (no layout animation), with a reduced-motion fallback that is covered by E2E.

## 11. Gates (final, 2026-12-02 — after all runtime changes)

| Gate | Result |
|---|---|
| UI package (Vitest) | 45 files, 311 tests passed |
| Shared package (`node --test`) | 0 tests defined, 0 failed |
| Web unit (Vitest) | 437 files, 3,927 tests passed |
| API unit (Jest) | 121 suites, 1,151 tests passed |
| API integration — one complete clean canonical run (`npm run test:integration --workspace apps/api`) | **142/142 suites, 2,122/2,122 tests** |
| Lint (all workspaces) | 0 errors; warning counts unchanged from before A1 (153 web, 87 API) |
| Prettier (124 changed code files; docs and protected files excluded) | clean; no CRLF |
| Locale parity HY/EN/RU | 3,997 keys each, 0 missing |
| Build (`VITE_PUBLIC_SITE_URL=https://desavii.com`) | succeeds |
| Prerender | 387/387 routes; sitemap 387 URLs. A DRAFT probe listing appeared **0** times in `dist/` (it was deleted afterwards). |
| A1 E2E (`listingPublishReadiness.spec.js`) | **200/200** — 189 matrix cases (9 categories × HY/EN/RU × 7 widths, axe at 390 and 1440), the stepper audit (3 locales × 7 widths), keyboard, and 7 flows |
| Full Playwright | 759 tests: 736 passed, 18 failed, 5 did not run. The 18 are the 17 established failures (first errors identical; `payments:186` differs only by runtime booking id) plus `p22bCustomerRoomSelection:373`, a fixture hit by the A1 pricing rule. That fixture was fixed (its legacy-shaped unit now carries a price; assertions unchanged) and reran 3/3. **Effective result: 737 passed / 17 baseline failures / 5 did not run.** |
| Compared with the Booking-phase baseline (537 passed / 17 / 5 of 559) | +200 new A1 tests all pass; the same 17 failures; `bookingWidget:335` (date-dependent) fixed. **New regressions: 0.** |
| Axe serious/critical on A1 surfaces | 0 |

**The pre-change Playwright run (2026-12-01) is not a fully clean baseline.** The API dev server auto-reloaded with the first A1 API change at about test 240 of 559. It is used only for first-error signatures, and every signature matches the recorded Booking-phase baseline.

Integration fixtures were updated for the pricing rule:

- Post-publication suites publish through `tests/integration/helpers/publishFixtureListing.js`, which mirrors `markPublished`.
- Publication suites give their units a real base price.
- Renewal tests use `setFixtureUnitPrices`.

No assertion was weakened. One tenant test accepts 403 **or** 404, because the API deliberately hides a listing's existence, and it now also asserts that the unit row is unchanged.

## 12. Deployment notes

- There is no migration in A1. The production requirements from earlier phases are unchanged: booking migration `0057`, and review the taxonomy `db:seed` path before running it.
- `GET /listings/:id/completeness` changed shape additively, plus two semantic changes (§38.3 of API_SPECIFICATION.md). The only consumer is this web app.
- `PAYMENTS_ENABLED=false` is unchanged. No AI provider is activated.

## 13. Closure (2026-12-02)

### 13.1 Category-aware pricing readiness

How Desavii charges (audited, unchanged):

- `resolvePriceForDate` resolves each date's price in three rungs: a calendar override, then the unit's base price (positive only), then the listing's base price. A listing price of 0 is allowed.
- A date with no price is refused at booking (`PRICING_INCOMPLETE`).
- A restaurant table is free by contract (`restaurantReservationCharge`; `RESTAURANT_RESERVATION` is payment-exempt). A restaurant's listing price is average-spend information only.
- A pre-order charges the dish prices: active dishes of active menus. Each dish price is `NOT NULL`, its currency is a foreign key, and the write schema is non-negative.

Rule (shared by the read, submission, admin publish, moderator approval and frozen renewal):

| Category (unit type) | Requirement | Satisfied by | Not required |
|---|---|---|---|
| Hotels (HOTEL_ROOM) | every active room has a standing price → `UNIT_PRICE_REQUIRED` per room, naming it | the room's base price, or a listing price (PER_NIGHT) | calendar completeness |
| Apartments, Villas, Guest Houses (PROPERTY_UNIT) | same | the unit's base price, or a listing price (PER_NIGHT) | — |
| Tours, Attractions, Entertainment (TOUR_DEPARTURE) | same | the departure's base price, or a listing price (PER_PERSON) | — |
| Car Rentals (VEHICLE) | same | the vehicle's base price, or a listing price (PER_DAY — calendar days, inclusive, unchanged) | — |
| Restaurants (RESTAURANT_TABLE) | none for the table; pre-orderable dishes must carry a chargeable price → `MENU_ITEM_PRICE_INVALID` (only when the menu has dishes) | — | a reservation price, a menu, a listing price (it is suggested as an average spend) |

How the rule treats edge cases:

- **Free services:** an explicit listing price of 0 passes — a truthful free service, as Eventbrite and Desavii's existing contract both treat it.
- **Missing data:** a missing price never passes, and missing data is never read as "free".
- **Calendar overrides:** these are date-specific, so they are not a standing price.
- **Pricing models:** no pricing model was added or changed. A legacy unsupported model still blocks (`UNSUPPORTED_PRICING_MODEL`).
- **Manipulated input:** it is refused at the write boundary. This covers a negative listing amount, a model the category doesn't offer, an unknown currency, a non-numeric amount, a unit base price without a currency, and a negative dish price. All of these are covered by integration tests.

### 13.2 Existing listings — compatibility impact

- Nothing is unpublished, rewritten or priced automatically. The rule runs only when a listing is read for readiness, submitted, published or approved. No production data was touched; no migration.
- Demo-seeded test database (`travelhub_test`, seeded demo plus e2e residue), measured 2026-12-02. Listings the new rule would block:
  - **published: 0**
  - pending review: 0
  - drafts: 0
  - active dishes with an invalid price: 0 of 29
- A listing that went to review before A1 and is unpriced would now be refused at **approval** (422; it stays PENDING_REVIEW for the moderator to return).
- Production can be checked read-only with the query in §13.8 before deploying.

### 13.3 Optional recommendations

These are kept and are never counted. `percent_complete` counts required rules only; this is unit-tested.

| Suggestion | Categories | Wording |
|---|---|---|
| `EXPAND_DESCRIPTION` | all | about the guest's decision ("the place, what's included, who it suits — around 200 characters is usually enough"), not a character quota |
| `ADD_MORE_PHOTOS` | all | "around 5 showing different views" |
| `ADD_PRICE` | paid categories, only when every unit is already priced and the listing has no price (for a "from" price) | never shown when a price is missing and blocking |
| `ADD_AVERAGE_PRICE` | restaurants | an average spend per person, never a reservation price |
| `ADD_MENU` | restaurants without pre-orderable dishes | optional |
| `ADD_HIGHLIGHTS`, `ADD_FAQS` | all | unchanged |

### 13.4 Armenian stepper

- **Cause:** in the fitted 10-column stepper, a grid item's minimum width was its longest word. Browsers have no Armenian hyphenation dictionary, so "Հարմարություններ" kept its full width and ran into "Մանրամասներ".
- **Fix (`WizardProgress.module.scss`, fitted mode):**
  - the column and the button get `min-width: 0`;
  - the label gets `max-width: 100%` and `overflow-wrap: anywhere`, after `hyphens: auto` (EN and RU still hyphenate).
- **Unchanged:** the scrolling row below the fitted width.
- **Verified by `listingPublishReadiness.spec.js` → "wizard stepper audit":** HY/EN/RU × 390/430/768/1024/1280/1440/1920. It checks that labels on one row never touch (gap above 2 px) or overlap, that no label is clipped, that there is exactly one current step, and that blocking steps are named "needs attention". A separate keyboard test checks Tab and visible focus outline, then Enter opens the step.
- **21st.dev refinement (2026-12-02), compared:**
  - "Steps" (adit-firdaus) and "Stepper" (originui, with labels): equal columns with labels below — kept, this is our fitted layout.
  - "Vertical Titled Stepper": rejected, it takes the step content's space.
  - Dot-only indicators (Reshaped): rejected, they lose the names and the attention state.
  - "Animated Progress Stepper": rejected, motion for its own sake.
  - The error-state step ("Stepper", ebnsina) matches our attention marker.

### 13.5 Security closure

Each control is listed with its evidence: an integration test in `listingPublishSecurity.test.js` unless stated otherwise.

| Requirement | Control | Evidence |
|---|---|---|
| A partner can't publish directly | `listing.publish` (admin only) | a 403 for the owner, another tenant, a moderator and support; the listing stays DRAFT |
| Admin can't publish an invalid listing | the evaluator runs on `/publish` **and now on moderator APPROVE** (new — previously approval didn't re-check) | approval of a listing whose price was removed while pending → 422, stays PENDING_REVIEW; a valid one → PUBLISHED |
| Another tenant can't read readiness or the preview | owner/manager/`listing.update` gate; non-visible listings are 404 | readiness 403, preview 404, submit 403, edit 403, unit edit 403/404 with the row unchanged |
| Staff without the capability can't bypass | the permission matrix | a moderator and support get 403 on readiness, submit and publish |
| Under-review lock on direct API paths | **new** `ListingService#assertNotUnderReview` on all content writes (see below); calendar, blackouts and blocks stay operational | each path → 409 `LISTING_UNDER_REVIEW`; a calendar write still succeeds |
| Concurrent submissions | row lock and transition check | exactly [200, 409] and one audit row (`listingPublishReadiness.test.js`) |
| Submission uses current data | evaluated inside the locked transaction on the same connection, including the unit and dish reads | deleting the only photo after a "ready" read → refused |
| Malicious moderator notes | stored and returned as JSON text; rendered as React text | API returns it byte-for-byte; web unit shows no `<img>` created |
| Preview not public or indexable | 404 for the public; `noindex`; prerender excludes it | API test; E2E robots meta; prerender grep 0 |
| Preview not bookable | `assertBookable` requires PUBLISHED; the UI hides booking | a direct hold → 404; E2E: no Reserve button |
| Preview not in shared caches | **new** `Cache-Control: private, no-store` and `Vary: Authorization` on the management read and on readiness | asserted on both responses |
| Draft and returned listings absent from discovery | public search and company listing filter on PUBLISHED | neither appears in either |
| No stack traces or internals | error handler: documented message only, generic for 5xx in production | refusal bodies contain no stack, path, SQL or driver text |

The under-review lock covers these content writes (previously only `PATCH /listings/:id` was locked):

- listing media: attach, update, remove;
- highlights, itinerary, included items, guest notes and FAQs;
- restaurant menus, sections and dishes (create, update, delete);
- opening hours;
- bookable units: register, update, retire, description, amenities, media.

Result counts:

- KNOWN CRITICAL: **0**
- KNOWN HIGH: **0**
- Two **Medium** gaps were found and fixed during closure: the under-review direct-API paths, and approval without a re-check.
- AUTHORIZATION LEAKS: **0**
- TENANT LEAKS: **0**
- PRIVATE PREVIEW LEAKS: **0**
- NEW SECURITY REGRESSIONS: **0**

Strix was not run: no LLM provider key is configured and the cloud account is not signed in. These are targeted tests, not a scanner result.

### 13.6 API contract compatibility (`GET /listings/:id/completeness`)

Consumers audited in `apps/web/src`:

- `useListingCompletenessQuery` → `usePublishReadiness` → Final check (the partner, manager and admin editors all use this one wizard);
- the stepper and the per-step notice.

No admin page, listing row, card or other module reads it (it is admin-routed only through the shared wizard).

Compatibility-sensitive changes and their coverage:

| Change | Covered by |
|---|---|
| `percent_complete` is required-only and floored | API unit; integration `percent_complete === floor(passed/total·100)`; E2E meter |
| `pricing.modelCode` and `location.cityId` fields; new `bookableUnits.<id>.price` and `menu.items` | integration parity tests; web unit mapping each to its step (or the menu page) |
| `section`, `severity`, `blocking`, `params` | an integration contract test; web `parseApiError` keeps scalar `params` only (unit) |
| New `section: "menu"` | the web shows a "Menu" group with a link (partner/manager) or plain text (admin) — unit-tested |

### 13.7 Process-gate evidence

Times are UTC, taken from the session transcript.

| Tool | Invoked | Before the first implementation write (2026-12-01 12:17:52)? | Inspected / compared | Impact |
|---|---|---|---|---|
| Graphify | 12:02:37–12:02:39 (skill plus 7 pipeline commands) | yes | §1 | the single evaluator; drift found |
| Context7 | 12:05:45 (2 resolve, 2 query) | yes | RHF `setError`/`shouldFocus`; TanStack v5 scope, `useIsMutating`, `onSettled` | owned focus; saving guard |
| 21st.dev | 12:06:02–12:06:06 (6 searches); refinement 2026-12-02 (2 searches) | yes | §1, §13.4 | checklist, error summary, stepper states and stepper layout |
| desavii-frontend-design | 12:06:21 and re-invoked 2026-12-02 for the closure | yes | palette, HY/RU wrapping, motion, QA widths | icon+text states, no chips, transform-only meter |
| frontend-ui-engineering | 12:06:23 and re-invoked 2026-12-02 | yes | composition, focus, 200-line ceiling | the checklist split into 5 components; focus ownership |

**No process-gate blocker.** All five tools ran before the first implementation write.

### 13.8 Production read-only check (run by the owner, before deploy)

```sql
SELECT ls.code AS status, lt.code AS type, COUNT(DISTINCT l.id) AS would_block
FROM listings l
JOIN listing_statuses ls ON ls.id = l.status_id
JOIN listing_types lt ON lt.id = l.listing_type_id
LEFT JOIN listing_pricing lp ON lp.listing_id = l.id
WHERE l.deleted_at IS NULL AND lt.code <> 'RESTAURANT' AND lp.listing_id IS NULL
  AND EXISTS (SELECT 1 FROM bookable_units bu WHERE bu.listing_id = l.id
              AND bu.deleted_at IS NULL
              AND (bu.base_price_amount IS NULL OR bu.base_price_currency_id IS NULL))
GROUP BY ls.code, lt.code;
```

Published rows it returns stay live. They are blocked only on their next submission or approval.


### 13.9 Known defect outside A1 — partner dashboard requests deleted listings (tracked, not fixed in A1)

- **Reproduction (local test stack):**
  1. Run the full Playwright suite. Some fixtures book listings and then soft-delete them — e.g. ids 119 and 574, which still have 5 and 1 bookings.
  2. Sign in as `vendor@travelhub.dev`.
  3. Open `/en/partner`. The dashboard resolves each recent booking's listing through the public `GET /api/v1/listings/:id`. That returns 404 for a deleted listing (by design — existence is never revealed), and the browser logs "Failed to load resource: 404".
- **Impact:** console errors and missing listing details on those booking cards for a partner whose booked listing was later deleted. No data exposure, since the 404 is the protection. It is pre-existing; A1 did not change these components.
- **How A1's tests treat it:**
  - The A1 Final-check matrix starts its console check after sign-in, once the dashboard's network is idle, so it covers the A1 surface. Every failed response URL is recorded in the assertion message.
  - The dashboard itself is **not** asserted as passing. In the first full run, 48 matrix cases failed on this 404 before the check was scoped.
- **Follow-up:** suggested as a separate task ("Stop partner dashboard fetching deleted listings"). It belongs to the roadmap's **Partner area audit** phase, after A1–A4.
