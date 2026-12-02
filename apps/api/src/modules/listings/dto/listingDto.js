/**
 * Listings module response DTOs (BACKEND_ARCHITECTURE.md Ch.9).
 *
 * Listings' domain shape (nested translations/location/categories/
 * amenities/media) is richer than Users', so — like `modules/auth/dto/
 * authDto.js` — the mapping lives in its own file rather than inlined in
 * the Controller.
 */

import {
  approximateCoordinate,
  LOCATION_PRECISION,
} from '../../../core/domain/searchMap.js';

export function toTranslationResponse(translation) {
  return {
    language_id: translation.languageId,
    language_code: translation.languageCode,
    title: translation.title,
    summary: translation.summary,
    description: translation.description,
    seo_title: translation.seoTitle,
    seo_description: translation.seoDescription,
  };
}

/**
 * @param {object|null} location
 * @param {{ isPublicPrecise?: boolean }} [options] - `false` where the
 *   exact place would locate someone's home to the public (see
 *   `toListingResponse`): the street address is withheld and the point is
 *   the Search Map's approximate grid-cell centre (`approximateCoordinate`)
 *   instead of the stored coordinates.
 */
export function toLocationResponse(location, { isPublicPrecise = true } = {}) {
  if (!location) return null;
  const toPoint = isPublicPrecise ? (value) => value : approximateCoordinate;
  return {
    address_id: isPublicPrecise ? location.addressId : null,
    address_line: isPublicPrecise ? (location.addressLine ?? null) : null,
    city_id: location.cityId,
    city_name: location.cityName,
    country_name: location.countryName,
    latitude: toPoint(location.latitude),
    longitude: toPoint(location.longitude),
    location_precision: isPublicPrecise
      ? LOCATION_PRECISION.EXACT
      : LOCATION_PRECISION.APPROXIMATE,
    // The place's public name per language (the city and country only —
    // never anything more precise).
    name_translations: (location.nameTranslations ?? []).map((name) => ({
      language_code: name.languageCode,
      city_name: name.cityName,
      country_name: name.countryName,
    })),
  };
}

export function toMediaResponse(media) {
  return {
    id: media.id,
    media_type: media.mediaTypeCode,
    url: media.url,
    thumbnail_url: media.thumbnailUrl,
    position: media.position,
    is_cover: media.isCover,
    moderation_status: media.moderationStatusCode,
    mime_type: media.mimeType,
    file_size_bytes: media.fileSizeBytes,
    created_at: media.createdAt,
    alt_text: media.altText ?? null,
    caption: media.caption ?? null,
  };
}

function toAttributeValueResponse(entry) {
  if (entry.optionCodes) {
    return { code: entry.code, option_codes: entry.optionCodes };
  }
  return { code: entry.code, value: entry.value };
}

function toPolicyValueResponse(entry) {
  return { code: entry.code, value: entry.value };
}

function toPricingResponse(pricing) {
  if (!pricing) return null;
  return {
    pricing_model: pricing.pricingModelCode,
    amount: pricing.amount,
    currency: pricing.currencyCode,
    // Step L6.2H1: `false` for a legacy model its category no longer
    // offers (PER_HOUR) — the listing stays readable, but customer booking
    // is refused until the Partner re-prices it.
    is_model_supported: pricing.isModelSupported,
  };
}

function toBookingRulesResponse(bookingRules) {
  if (!bookingRules) return null;
  return {
    minimum_stay_nights: bookingRules.minimumStayNights,
    maximum_stay_nights: bookingRules.maximumStayNights,
    advance_booking_min_hours: bookingRules.advanceBookingMinHours,
    advance_booking_max_days: bookingRules.advanceBookingMaxDays,
  };
}

export function toHighlightResponse(highlight) {
  return {
    id: highlight.id,
    language_code: highlight.languageCode,
    icon_code: highlight.iconCode,
    text: highlight.text,
  };
}

export function toItineraryStepResponse(step) {
  return {
    id: step.id,
    language_code: step.languageCode,
    title: step.title,
    description: step.description,
    duration_minutes: step.durationMinutes,
  };
}

export function toIncludedItemResponse(item) {
  return {
    id: item.id,
    language_code: item.languageCode,
    item_text: item.itemText,
    is_included: item.isIncluded,
  };
}

export function toGuestNoteResponse(note) {
  return {
    id: note.id,
    language_code: note.languageCode,
    kind: note.kind,
    text: note.text,
  };
}

export function toFaqResponse(faq) {
  return {
    id: faq.id,
    language_code: faq.languageCode,
    question: faq.question,
    answer: faq.answer,
  };
}

/**
 * Step A3 (Listing → Company Linking) — the listing detail page's company
 * attribution block. `null` when the owning partner isn't currently
 * publicly eligible (see `mysqlListingRepository.js#getPublicCompanySummary`)
 * — the listing itself still renders, it just loses its attribution.
 * Deliberately excludes anything not already public elsewhere (no
 * `email`/`phone`/`owner_user_id`/`legal_name`).
 */
export function toCompanyAttributionResponse(company) {
  if (!company) return null;
  return {
    slug: company.slug,
    display_name: company.displayName,
    logo_url: company.logoUrl,
    is_verified: company.isVerified,
  };
}

/**
 * Step M4.1 — `includeModerationNotes` defaults to `false` so every
 * existing caller (the public/shared `GET /listings/:id` route, every
 * mutation response, `toListingOwnerResponse`) keeps returning the exact
 * same public-safe shape unchanged. Only `listingController.get` passes
 * `true`, and only after confirming (via `ListingService#canManageListing`
 * — the identical "Owner or `listing.update`" rule `getListing`'s own
 * private-access branch already applies) that this specific caller is
 * privately authorized to manage THIS listing. Omitted (not merely
 * `null`) when `false`, so the key is genuinely absent from the response,
 * not just empty.
 */
/**
 * `includePrivateAddress` — a private stay (PROPERTY: apartments, villas,
 * guest houses) is someone's home, so its street address is withheld and
 * its map point approximated to the Search Map grid cell unless the caller
 * opts in — the same approximate-location policy Search Map applies, so
 * Listing Detail never pins a home more precisely than the map does. Only
 * responses already authorized to manage the listing opt in: the shared
 * `GET /listings/:idOrSlug` for an owner/moderator
 * (`ListingService#canManageListing`), the owner's own mutation responses
 * and the admin detail. Every other listing type's place is public.
 */
export function toListingResponse(
  listing,
  { includeModerationNotes = false, includePrivateAddress = false } = {},
) {
  return {
    id: listing.id,
    partner_id: listing.partnerId,
    listing_type: listing.listingTypeCode,
    slug: listing.slug,
    status: listing.statusCode,
    moderation_status: listing.moderationStatusCode,
    ...(includeModerationNotes
      ? { moderation_notes: listing.moderationNotes ?? null }
      : {}),
    is_contact_visible: listing.isContactVisible,
    is_featured: listing.isFeatured,
    published_at: listing.publishedAt,
    unpublished_at: listing.unpublishedAt,
    archived_at: listing.archivedAt,
    canonical_url: listing.canonicalUrl,
    og_image_media_id: listing.ogImageMediaId,
    is_indexable: listing.isIndexable,
    is_sitemap_included: listing.isSitemapIncluded,
    translations: listing.translations.map(toTranslationResponse),
    location: toLocationResponse(listing.location, {
      isPublicPrecise:
        includePrivateAddress || listing.listingTypeCode !== 'PROPERTY',
    }),
    category_ids: listing.categoryIds,
    amenity_ids: listing.amenityIds,
    media: listing.media.map(toMediaResponse),
    attribute_values: listing.attributeValues.map(toAttributeValueResponse),
    policy_values: listing.policyValues.map(toPolicyValueResponse),
    pricing: toPricingResponse(listing.pricing),
    booking_rules: toBookingRulesResponse(listing.bookingRules),
    // Phase 12 (Product Polish): read-only aggregate from the Reviews
    // module — `null`/`0` for a listing with no approved reviews yet,
    // never omitted (a consistent shape is easier for the frontend to
    // render than an optional field).
    rating_average: listing.ratingAverage ?? null,
    review_count: listing.reviewCount ?? 0,
    // Phase 18 (Premium Listing Detail): partner-authored structured
    // content the Generic Attribute Engine can't express (ordered lists
    // of free text) — see migration 0026_listing_rich_content.
    highlights: (listing.highlights ?? []).map(toHighlightResponse),
    itinerary_steps: (listing.itinerarySteps ?? []).map(
      toItineraryStepResponse,
    ),
    included_items: (listing.includedItems ?? []).map(toIncludedItemResponse),
    guest_notes: (listing.guestNotes ?? []).map(toGuestNoteResponse),
    faqs: (listing.faqs ?? []).map(toFaqResponse),
    // Step A3 (Listing → Company Linking): `undefined` (not fetched by a
    // caller that never asked, e.g. some other DTO reusing `listing`'s
    // shape) stays `undefined`-safe via `?? null`; a real, resolved
    // lookup is either a company object or `null`.
    company: toCompanyAttributionResponse(listing.company ?? null),
    created_at: listing.createdAt,
    updated_at: listing.updatedAt,
  };
}

/**
 * A photo or video as a public page shows it: what to display and how to
 * describe it, never upload or moderation internals (`moderation_status`,
 * `mime_type`, `file_size_bytes`, `created_at`).
 */
function toPublicMediaResponse(media) {
  return {
    id: media.id,
    media_type: media.mediaTypeCode,
    url: media.url,
    thumbnail_url: media.thumbnailUrl,
    position: media.position,
    is_cover: media.isCover,
    alt_text: media.altText ?? null,
    caption: media.caption ?? null,
  };
}

/** The public place: no internal address-row id; a private stay stays approximate. */
function toPublicLocationResponse(listing) {
  const location = toLocationResponse(listing.location, {
    isPublicPrecise: listing.listingTypeCode !== 'PROPERTY',
  });
  if (!location) return null;
  const { address_id: _addressId, ...publicLocation } = location;
  return publicLocation;
}

/**
 * Listing Detail redesign — the public Listing Detail (`GET
 * /listings/:idOrSlug` for anyone who may not manage the listing): exactly
 * what the public page renders, nothing the page hides. Deliberately
 * absent: the internal `partner_id` (the public `company` block carries the
 * company's public identity), moderation state, contact/feature/sitemap
 * flags, lifecycle and audit timestamps (`unpublished_at`, `archived_at`,
 * `created_at`, `updated_at`), `og_image_media_id`, `canonical_url`, the
 * address row id and media internals. `status` stays: it is always
 * PUBLISHED here, and the page uses it to tell a public view from an
 * owner's preview (noindex, analytics). Private stays keep the
 * approximate point and no street address (`toLocationResponse`).
 */

export function toPublicListingResponse(listing) {
  return {
    id: listing.id,
    listing_type: listing.listingTypeCode,
    slug: listing.slug,
    status: listing.statusCode,
    published_at: listing.publishedAt,
    is_indexable: listing.isIndexable,
    translations: listing.translations.map(toTranslationResponse),
    location: toPublicLocationResponse(listing),
    category_ids: listing.categoryIds,
    amenity_ids: listing.amenityIds,
    media: listing.media.map(toPublicMediaResponse),
    attribute_values: listing.attributeValues.map(toAttributeValueResponse),
    policy_values: listing.policyValues.map(toPolicyValueResponse),
    pricing: toPricingResponse(listing.pricing),
    booking_rules: toBookingRulesResponse(listing.bookingRules),
    rating_average: listing.ratingAverage ?? null,
    review_count: listing.reviewCount ?? 0,
    highlights: (listing.highlights ?? []).map(toHighlightResponse),
    itinerary_steps: (listing.itinerarySteps ?? []).map(
      toItineraryStepResponse,
    ),
    included_items: (listing.includedItems ?? []).map(toIncludedItemResponse),
    guest_notes: (listing.guestNotes ?? []).map(toGuestNoteResponse),
    faqs: (listing.faqs ?? []).map(toFaqResponse),
    company: toCompanyAttributionResponse(listing.company ?? null),
  };
}

/**
 * Listing Lifetime / Renewal, Step B5 — `POST /listings/:id/renew`'s own
 * response shape: everything `toListingResponse` already exposes, plus
 * the 5 lifecycle fields the brief requires for the Partner UI to confirm
 * the renewal actually took effect. Never used for the public/shared
 * `GET /listings/:id` route (`listingController.get` still returns
 * `toListingResponse` unchanged, for either a public visitor or the
 * owner) — Renew is reachable only by an already-authenticated owner/
 * Manager/Admin (`ListingService#renewListing`'s own
 * `#assertOwnerOrPermission` gate), so this is the one mutation response
 * where returning the fuller shape is always safe. `expiry_reminder_sent_at`
 * is deliberately NOT included (brief §14 — no concrete Partner UX need).
 */
export function toListingOwnerResponse(listing) {
  return {
    ...toListingResponse(listing, { includePrivateAddress: true }),
    publication_period_days: listing.publicationPeriodDays ?? null,
    expires_at: listing.expiresAt ?? null,
    frozen_at: listing.frozenAt ?? null,
    purge_after: listing.purgeAfter ?? null,
    renewed_at: listing.renewedAt ?? null,
  };
}

/**
 * P2.1: admin-only variant of `toListingResponse` — adds
 * `moderation_notes` (already fetched by the repository, but never
 * exposed by the shared response, since that DTO also serves the public
 * `GET /listings/:id` route and a rejection/moderation note is internal
 * admin-facing content, not something to leak to a public visitor).
 *
 * Listing Lifetime / Renewal, Step B8 — also adds the same 5 lifecycle
 * fields `toListingOwnerResponse` (Step B5) already exposes to the
 * Partner owner, so Admin's detail page can render an equivalent
 * lifecycle section without a second implementation. `expiry_reminder_
 * sent_at` stays excluded here too — brief §4's own explicit rule, no
 * concrete Admin UX need identified for it either.
 */
export function toListingAdminDetailResponse(listing) {
  return {
    ...toListingResponse(listing, { includePrivateAddress: true }),
    moderation_notes: listing.moderationNotes ?? null,
    publication_period_days: listing.publicationPeriodDays ?? null,
    expires_at: listing.expiresAt ?? null,
    frozen_at: listing.frozenAt ?? null,
    purge_after: listing.purgeAfter ?? null,
    renewed_at: listing.renewedAt ?? null,
  };
}

export function toListingSummaryResponse(listing) {
  return {
    id: listing.id,
    partner_id: listing.partnerId,
    listing_type: listing.listingTypeCode,
    slug: listing.slug,
    status: listing.statusCode,
    is_featured: listing.isFeatured,
    created_at: listing.createdAt,
    updated_at: listing.updatedAt,
  };
}

/**
 * Stage 11.3 admin queue row — additive to the public summary shape, plus
 * both status dimensions and the fields the moderation table needs.
 *
 * Listing Lifetime / Renewal, Step B8 — also adds the same 5 lifecycle
 * fields as `toListingAdminDetailResponse`/`toListingOwnerResponse`, so
 * the Admin moderation queue can show a compact lifecycle badge per row
 * (reusing the exact same `ListingLifecycleStatus` presentation component
 * the Partner dashboard already uses) without a second query/DTO.
 */
export function toAdminListingSummaryResponse(listing) {
  return {
    id: listing.id,
    partner_id: listing.partnerId,
    partner_display_name: listing.partnerDisplayName,
    title: listing.title,
    listing_type: listing.listingTypeCode,
    slug: listing.slug,
    status: listing.statusCode,
    moderation_status: listing.moderationStatusCode,
    created_at: listing.createdAt,
    publication_period_days: listing.publicationPeriodDays ?? null,
    expires_at: listing.expiresAt ?? null,
    frozen_at: listing.frozenAt ?? null,
    purge_after: listing.purgeAfter ?? null,
    renewed_at: listing.renewedAt ?? null,
  };
}

function toMetadataOptionResponse(option) {
  return { value: option.value, code: option.code };
}

/**
 * An amenity's `code` is its localized display name (amenities predate
 * stable codes); `key` is the stable machine code (migration 0056) the
 * page uses for its icon — `null` for an amenity no seed has named.
 */
function toMetadataAmenityResponse(amenity) {
  return { ...toMetadataOptionResponse(amenity), key: amenity.key ?? null };
}

/**
 * `GET /listings/metadata` response. Like `search.dynamicFilters.*`'s DTO,
 * every label-bearing field is a stable `code` — the frontend's own i18n
 * (`partner.listingWizard.*`) owns display labels, not this response
 * (Phase 4.2's established convention, reused here).
 */
export function toListingMetadataResponse({
  attributes,
  amenityGroups,
  amenityCatalog = [],
  pricingModels,
  policies,
}) {
  return {
    attributes: attributes.map((attribute) => ({
      code: attribute.code,
      data_type: attribute.dataTypeCode,
      unit: attribute.unit,
      min: attribute.validationMin,
      max: attribute.validationMax,
      is_multi_valued: attribute.isMultiValued,
      is_required: attribute.isRequired,
      // Shown and accepted only while this choice holds (migration 0055).
      depends_on: attribute.dependsOn
        ? {
            attribute_code: attribute.dependsOn.attributeCode,
            option_code: attribute.dependsOn.optionCode,
          }
        : null,
      options: attribute.options.map(toMetadataOptionResponse),
    })),
    amenity_groups: amenityGroups.map((group) => ({
      code: group.code,
      amenities: group.amenities.map(toMetadataAmenityResponse),
    })),
    // Step L6.1: labels only (see `#getAmenityCatalog`) — what the Partner
    // UI can SELECT is always `amenity_groups`.
    amenity_catalog: amenityCatalog.map(toMetadataAmenityResponse),
    pricing_models: pricingModels.map((model) => ({
      code: model.code,
    })),
    policies: policies.map((policy) => ({
      code: policy.code,
      data_type: policy.dataTypeCode,
      unit: policy.unit,
      is_multi_valued: policy.isMultiValued,
      is_required: policy.isRequired,
      options: policy.options.map(toMetadataOptionResponse),
    })),
  };
}

/**
 * Phase A1 — `GET /listings/:id/completeness`, the publication-readiness
 * read (`core/domain/listingPublishReadiness.js`). The four Phase 18
 * fields are unchanged in name and type; `percent_complete` now counts
 * applicable required rules only (an optional suggestion never moves it),
 * and `required_missing`/`recommended_missing` are the issue/suggestion
 * paths. The structured fields are additive.
 */
export function toListingReadinessResponse(readiness) {
  const toEntry = (entry) => ({
    field: entry.field,
    section: entry.section,
    severity: entry.severity,
    blocking: entry.blocking,
    params: entry.params,
  });
  return {
    is_publish_ready: readiness.isReady,
    percent_complete: readiness.percentComplete,
    required_missing: readiness.issues.map((issue) => issue.field),
    recommended_missing: readiness.recommendations.map((item) => item.field),
    required_total: readiness.requiredTotal,
    required_passed: readiness.requiredPassed,
    requires_publication_period: readiness.requiresPublicationPeriod,
    // Per section (wizard order), only sections with an applicable rule.
    sections: readiness.sections.map((section) => ({
      section: section.section,
      required_total: section.requiredTotal,
      required_passed: section.requiredPassed,
    })),
    issues: readiness.issues.map((issue) => ({
      issue: issue.issue,
      ...toEntry(issue),
    })),
    recommendations: readiness.recommendations.map((item) => ({
      code: item.code,
      ...toEntry(item),
    })),
  };
}
