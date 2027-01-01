/**
 * Listings module — raw endpoint calls (FRONTEND_ARCHITECTURE.md §3.1's
 * `api/` contract: the only place that constructs a Listings URL or calls
 * `apiClient` directly). Mirrors `apps/api/src/modules/listings/
 * module.routes.js` — no endpoint is called here that doesn't exist on
 * the backend.
 *
 * Every function resolves to the raw `{ success, data, meta, error }`
 * envelope; unwrapping into just `data` is a `queries/`-layer concern
 * (Ch. 14), not this layer's.
 */

import apiClient from './client.js';

/**
 * `GET /listings/:id` — the full listing resource, including
 * `translations`/`location`/`media` (`listingDto.js`'s `toListingResponse`).
 */
export function getListing(id) {
  return apiClient.get(`/listings/${id}`).then((response) => response.data);
}

// --- Phase 5 (Partner Listing Wizard) — write-side calls. Every body
// shape here mirrors `listingValidators.js`'s `createListingSchema`/
// `updateListingSchema` exactly (`attributeValues`/`policyValues`/
// `pricing`/`bookingRules` all keyed by `code`, never an internal id —
// same convention `GET /listings/metadata` and search's `attr_{code}`
// params already established). ---

/**
 * `POST /listings` — creates a listing in `DRAFT` status. The wizard
 * calls this once, on its Basic Information step, then every later step
 * PATCHes the same id (`updateListing`) — see `PartnerListingWizard`'s
 * own docs for why creation happens mid-flow, not at final submit.
 * @param {object} payload — `{ partnerId, listingType, translations, location?, categoryIds?, amenityIds?, attributeValues?, policyValues?, pricing?, bookingRules? }`
 */
export function createListing(payload) {
  return apiClient.post('/listings', payload).then((response) => response.data);
}

/**
 * `PATCH /listings/:id` — every field optional; only send what changed.
 * `ListingService` resolves `attributeValues`/`policyValues`/`pricing`
 * against the listing's already-stored category when `categoryIds` isn't
 * resent in this call.
 */
export function updateListing(id, payload) {
  return apiClient
    .patch(`/listings/${id}`, payload)
    .then((response) => response.data);
}

/**
 * `POST /listings/:id/publish` — rejects with 422 and an itemized
 * `details` array (`{ field, issue }[]`) until every publish-readiness
 * check passes (translation, image, location, required attributes/
 * policies, >=1 bookable unit) — see `ApiError.js` for how validation
 * details surface to callers.
 *
 * `publicationPeriodDays` (Step B3): required only on a listing's first
 * lifecycle-managed publish (the server decides this from its own
 * `expires_at` state, never the client) — one of the fixed
 * `PUBLICATION_PERIOD_DAYS_OPTIONS` (30/90/180/365, see
 * `modules/listings/constants/publicationPeriod.js`), no custom value.
 * Silently ignored by the server on any later republish, so it's always
 * safe to send.
 * @param {number} id
 * @param {{ publicationPeriodDays?: number }} [options]
 */
export function publishListing(id, { publicationPeriodDays } = {}) {
  return apiClient
    .post(`/listings/${id}/publish`, { publicationPeriodDays })
    .then((response) => response.data);
}

/**
 * Phase A1 — `POST /listings/:id/submit-for-review`: a partner's (or an
 * assigned manager's) submission. DRAFT/UNPUBLISHED -> PENDING_REVIEW
 * after the server re-checks readiness against the stored listing; a
 * moderator then decides. `publishListing` above is admin-only
 * (`listing.publish`). `publicationPeriodDays` follows the same rule as
 * there: required only at the first lifecycle-managed submission.
 * @param {number} id
 * @param {{ publicationPeriodDays?: number }} [options]
 */
export function submitListingForReview(id, { publicationPeriodDays } = {}) {
  return apiClient
    .post(`/listings/${id}/submit-for-review`, { publicationPeriodDays })
    .then((response) => response.data);
}

/** `POST /listings/:id/unpublish`. */
export function unpublishListing(id) {
  return apiClient
    .post(`/listings/${id}/unpublish`)
    .then((response) => response.data);
}

/**
 * Listing Lifetime / Renewal, Step B5 — `POST /listings/:id/renew`.
 * `publicationPeriodDays` is ALWAYS required (unlike `publishListing`'s
 * conditional requirement) — one of the fixed
 * `PUBLICATION_PERIOD_DAYS_OPTIONS`, no custom value. A deliberate,
 * separate action from `publishListing` — never a side effect of ordinary
 * Publish/PATCH (see `ListingService#renewListing`'s own doc comment).
 * @param {number} id
 * @param {{ publicationPeriodDays: number }} options
 */
export function renewListing(id, { publicationPeriodDays }) {
  return apiClient
    .post(`/listings/${id}/renew`, { publicationPeriodDays })
    .then((response) => response.data);
}

/**
 * `POST /listings/:id/archive` (Phase 9: Partner Dashboard). Exercises
 * the pre-existing PUBLISHED|UNPUBLISHED -> ARCHIVED transition. Terminal
 * — there is no `unarchiveListing`, matching the backend's domain state
 * machine (`listingStatusTransitions.js`: `ARCHIVED` has no outgoing
 * transitions).
 */
export function archiveListing(id) {
  return apiClient
    .post(`/listings/${id}/archive`)
    .then((response) => response.data);
}

/** `DELETE /listings/:id` (Phase 9). Soft-delete — see `listingService.js`. */
export function deleteListing(id) {
  return apiClient.delete(`/listings/${id}`).then((response) => response.data);
}

/**
 * `POST /listings/:id/media` — raw binary body, one request per file
 * (the backend has no multi-file/multipart endpoint — see
 * `module.routes.js`'s `express.raw()` scoping). `file.type` becomes the
 * request's `Content-Type`, exactly like the backend's own integration
 * tests exercise this route.
 * @param {number} id
 * @param {File} file
 */
export function attachListingMedia(id, file) {
  return apiClient
    .post(`/listings/${id}/media`, file, {
      headers: { 'Content-Type': file.type },
    })
    .then((response) => response.data);
}

/** `PATCH /listings/:id/media/:mediaId` — `{ position?, isCover? }`. */
export function updateListingMedia(id, mediaId, payload) {
  return apiClient
    .patch(`/listings/${id}/media/${mediaId}`, payload)
    .then((response) => response.data);
}

/** `DELETE /listings/:id/media/:mediaId`. */
export function removeListingMedia(id, mediaId) {
  return apiClient
    .delete(`/listings/${id}/media/${mediaId}`)
    .then((response) => response.data);
}

/**
 * `GET /listings/metadata?categoryId=X` — the category-scoped
 * attributes/amenity groups/pricing models/policies the Dynamic
 * Attributes, Amenities, Pricing, and Policies wizard steps all render
 * from (`listingDto.js`'s `toListingMetadataResponse` — every attribute/
 * policy/pricing-model label is a stable `code`, translated by the
 * frontend's i18n. Amenity names are the one exception — free-text DB
 * rows with no stable code — so `locale` is forwarded here the same way
 * `getCategories` forwards it, letting the backend resolve them via
 * `listing_amenity_translations`).
 */
export function getListingMetadata(categoryId, locale) {
  return apiClient
    .get('/listings/metadata', { params: { categoryId, locale } })
    .then((response) => response.data);
}

/**
 * Phase 18 (Premium Listing Detail) — full-replace PATCH endpoints for
 * the partner-authored rich-content collections (`ContentStep`). Each
 * call sends the *entire* desired collection; the backend deletes and
 * re-inserts, exactly like `updateListingMedia`'s sibling endpoints have
 * no partial/per-item write variant.
 */

/**
 * `PATCH /listings/:id/highlights` — `{ languageCode?, highlights: [{
 * iconCode, text }] }`. `languageCode` ('en'/'hy'/'ru') is optional —
 * omitted, the backend falls back to the platform default locale, same
 * as before Sprint 3 (2026 Partner Workspace redesign) made it a real,
 * request-driven parameter.
 */
export function replaceListingHighlights(id, highlights, languageCode) {
  return apiClient
    .patch(`/listings/${id}/highlights`, { languageCode, highlights })
    .then((response) => response.data);
}

/** `PATCH /listings/:id/itinerary` — `{ languageCode?, steps: [{ title, description?, durationMinutes? }] }`. */
export function replaceListingItinerarySteps(id, steps, languageCode) {
  return apiClient
    .patch(`/listings/${id}/itinerary`, { languageCode, steps })
    .then((response) => response.data);
}

/** `PATCH /listings/:id/included-items` — `{ languageCode?, items: [{ itemText, isIncluded }] }`. */
export function replaceListingIncludedItems(id, items, languageCode) {
  return apiClient
    .patch(`/listings/${id}/included-items`, { languageCode, items })
    .then((response) => response.data);
}

/**
 * `PATCH /listings/:id/guest-notes` — `{ languageCode?, notes: [{ kind,
 * text }] }`, kind BRING / NOT_ALLOWED / KNOW_BEFORE. Tours, attractions
 * and car rentals only (the API refuses other categories).
 */
export function replaceListingGuestNotes(id, notes, languageCode) {
  return apiClient
    .patch(`/listings/${id}/guest-notes`, { languageCode, notes })
    .then((response) => response.data);
}

/** `PATCH /listings/:id/faqs` — `{ languageCode?, faqs: [{ question, answer }] }`. */
export function replaceListingFaqs(id, faqs, languageCode) {
  return apiClient
    .patch(`/listings/${id}/faqs`, { languageCode, faqs })
    .then((response) => response.data);
}

/**
 * `GET /listings/:id/completeness` — owner-or-`listing.update` gated
 * scoring used by the wizard's completeness widget (Review step).
 */
export function getListingCompleteness(id) {
  return apiClient
    .get(`/listings/${id}/completeness`)
    .then((response) => response.data);
}

/**
 * Stage 11.3 (Admin Platform — Listing Moderation) — admin-scoped
 * endpoints, all under `/listings/admin/*`. Every route requires
 * `listing.moderate` (see `module.routes.js`/`listingService.js`).
 */

/**
 * `GET /listings/admin` — every listing regardless of owner or publish
 * status, cursor-paginated.
 *
 * Listing Lifetime / Renewal, Step B8 — `lifecycleFilter`
 * (`ACTIVE`/`EXPIRING_SOON`/`EXPIRED_FROZEN`) is a purely additive
 * predicate on top of the pre-existing filters, never a replacement.
 * @param {{ keyword?: string, moderationStatus?: string, status?: string, lifecycleFilter?: string, cursor?: string, limit?: number }} params
 */
export function getAdminListings(params) {
  return apiClient
    .get('/listings/admin', { params })
    .then((response) => response.data);
}

/** `GET /listings/admin/:id` — admin-only full listing detail, bypassing the publish-visibility rule. */
export function getAdminListingDetail(id) {
  return apiClient
    .get(`/listings/admin/${id}`)
    .then((response) => response.data);
}

/**
 * `PATCH /listings/admin/:id/moderation-status` — approve/reject/flag,
 * with an optional free-text `notes` (e.g. a rejection reason).
 */
export function updateListingModerationStatus(
  id,
  status,
  notes,
  seenUpdatedAt = undefined,
) {
  return apiClient
    .patch(`/listings/admin/${id}/moderation-status`, {
      status,
      notes,
      seenUpdatedAt,
    })
    .then((response) => response.data);
}

/**
 * Step M3.1 — `GET /listings/admin/:id/moderation-history`. Scoped to this
 * one listing's own audit rows, reachable with `listing.moderate` alone
 * (no `audit.view` required) — see `ListingService#getModerationHistory`.
 * @param {number|string} id
 * @param {{ cursor?: string, limit?: number }} [params]
 */
export function getListingModerationHistory(id, params) {
  return apiClient
    .get(`/listings/admin/${id}/moderation-history`, { params })
    .then((response) => response.data);
}

/** `GET /listings/:id/menu` — public, no auth required. Pass 3 remediation (Restaurant vertical). */
export function getListingMenu(id, { locale } = {}) {
  return apiClient
    .get(`/listings/${id}/menu`, { params: { locale } })
    .then((response) => response.data);
}

/** `POST /listings/:id/menu` — owner-or-`listing.update`, RESTAURANT listings only. */
export function createListingMenu(id, body) {
  return apiClient
    .post(`/listings/${id}/menu`, body)
    .then((response) => response.data);
}

export function updateListingMenu(menuId, body) {
  return apiClient
    .patch(`/listings/menu/${menuId}`, body)
    .then((response) => response.data);
}

export function deleteListingMenu(menuId) {
  return apiClient
    .delete(`/listings/menu/${menuId}`)
    .then((response) => response.data);
}

export function createListingMenuSection(menuId, body) {
  return apiClient
    .post(`/listings/menu/${menuId}/sections`, body)
    .then((response) => response.data);
}

export function updateListingMenuSection(sectionId, body) {
  return apiClient
    .patch(`/listings/menu/sections/${sectionId}`, body)
    .then((response) => response.data);
}

export function deleteListingMenuSection(sectionId) {
  return apiClient
    .delete(`/listings/menu/sections/${sectionId}`)
    .then((response) => response.data);
}

export function createListingMenuItem(sectionId, body) {
  return apiClient
    .post(`/listings/menu/sections/${sectionId}/items`, body)
    .then((response) => response.data);
}

export function updateListingMenuItem(itemId, body) {
  return apiClient
    .patch(`/listings/menu/items/${itemId}`, body)
    .then((response) => response.data);
}

export function deleteListingMenuItem(itemId) {
  return apiClient
    .delete(`/listings/menu/items/${itemId}`)
    .then((response) => response.data);
}

/**
 * Phase B5: `GET /listings/:id/menu/manage` — the Partner editor's full
 * tree, hidden menus and dishes included (owner-or-`listing.update`).
 */
export function getListingMenuForManagement(id, { locale } = {}) {
  return apiClient
    .get(`/listings/${id}/menu/manage`, { params: { locale } })
    .then((response) => response.data);
}

/** Phase B5: `PUT /listings/menu/:menuId/sections/order` — every section, once. */
export function reorderListingMenuSections(menuId, orderedIds) {
  return apiClient
    .put(`/listings/menu/${menuId}/sections/order`, { orderedIds })
    .then((response) => response.data);
}

/** Phase B5: `PUT /listings/menu/sections/:sectionId/items/order` — every dish, once. */
export function reorderListingMenuItems(sectionId, orderedIds) {
  return apiClient
    .put(`/listings/menu/sections/${sectionId}/items/order`, { orderedIds })
    .then((response) => response.data);
}

// --- Phase B5: a non-restaurant listing's catalog (food & drinks, services
// & equipment, packages) ---

/** `GET /listings/:id/catalog` — public, visible offerings only, one language. */
export function getListingCatalog(id, { locale } = {}) {
  return apiClient
    .get(`/listings/${id}/catalog`, { params: { locale } })
    .then((response) => response.data);
}

/** `GET /listings/:id/catalog/manage` — the Partner editor's full catalog. */
export function getListingCatalogForManagement(id) {
  return apiClient
    .get(`/listings/${id}/catalog/manage`)
    .then((response) => response.data);
}

export function createListingCatalogSection(id, body) {
  return apiClient
    .post(`/listings/${id}/catalog/sections`, body)
    .then((response) => response.data);
}

export function updateListingCatalogSection(sectionId, body) {
  return apiClient
    .patch(`/listings/catalog/sections/${sectionId}`, body)
    .then((response) => response.data);
}

export function deleteListingCatalogSection(sectionId) {
  return apiClient
    .delete(`/listings/catalog/sections/${sectionId}`)
    .then((response) => response.data);
}

export function reorderListingCatalogSections(id, orderedIds) {
  return apiClient
    .put(`/listings/${id}/catalog/sections/order`, { orderedIds })
    .then((response) => response.data);
}

export function createListingCatalogItem(sectionId, body) {
  return apiClient
    .post(`/listings/catalog/sections/${sectionId}/items`, body)
    .then((response) => response.data);
}

export function updateListingCatalogItem(itemId, body) {
  return apiClient
    .patch(`/listings/catalog/items/${itemId}`, body)
    .then((response) => response.data);
}

export function deleteListingCatalogItem(itemId) {
  return apiClient
    .delete(`/listings/catalog/items/${itemId}`)
    .then((response) => response.data);
}

export function reorderListingCatalogItems(sectionId, orderedIds) {
  return apiClient
    .put(`/listings/catalog/sections/${sectionId}/items/order`, { orderedIds })
    .then((response) => response.data);
}

/** `GET /listings/:id/opening-hours` — public, no auth required. Pass 6 (Restaurant vertical). */
export function getListingOpeningHours(id) {
  return apiClient
    .get(`/listings/${id}/opening-hours`)
    .then((response) => response.data);
}

/** `PUT /listings/:id/opening-hours` — owner-or-`listing.update`, full-replace. */
export function replaceListingOpeningHours(id, days) {
  return apiClient
    .put(`/listings/${id}/opening-hours`, { days })
    .then((response) => response.data);
}
