/**
 * Listing catalog response DTOs (Phase B5) — snake_case wire fields like
 * every listings DTO. The public shape carries one resolved language per
 * text plus the language actually served (`*_language_code`), so a client
 * can mark a fallback truthfully; the management shape carries every
 * translation for the Partner editor.
 */

import {
  CATALOG_SETTLEMENT,
  resolveMaxQuantity,
} from '../../../core/domain/listingCatalog.js';

function toPriceFields(item) {
  return {
    price_amount: item.priceAmount,
    price_currency_code: item.priceCurrencyCode,
    pricing_basis: item.pricingBasis,
  };
}

function toPublicItem(item) {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    content_language_code: item.contentLanguageCode,
    ...toPriceFields(item),
    is_preorderable: item.isPreorderable && item.priceAmount !== null,
    max_quantity_per_booking: item.isPreorderable
      ? resolveMaxQuantity(item)
      : null,
    is_available: item.isAvailable,
    media_url: item.mediaUrl,
    media_thumbnail_url: item.mediaThumbnailUrl,
    dietary_markers: item.dietaryMarkers ?? [],
  };
}

export function toPublicCatalogSection(section) {
  return {
    id: section.id,
    offering_type: section.offeringType,
    title: section.title,
    title_language_code: section.titleLanguageCode,
    items: section.items.map(toPublicItem),
  };
}

/** The public catalog response: sections plus how selections are settled. */
export function toPublicCatalogResponse(sections) {
  return {
    settlement: CATALOG_SETTLEMENT.PAY_AT_VENUE,
    sections: sections.map(toPublicCatalogSection),
  };
}

function toTranslations(translations, withDescription) {
  return Object.fromEntries(
    translations.map((row) => [
      row.languageCode,
      withDescription
        ? { title: row.title, description: row.description ?? null }
        : { title: row.title },
    ]),
  );
}

export function toManagedCatalogItem(item) {
  return {
    id: item.id,
    section_id: item.sectionId,
    ...toPriceFields(item),
    is_preorderable: item.isPreorderable,
    max_quantity_per_booking: item.maxQuantityPerBooking,
    media_id: item.mediaId,
    media_url: item.mediaUrl,
    media_thumbnail_url: item.mediaThumbnailUrl,
    dietary_markers: item.dietaryMarkers ?? [],
    is_active: item.isActive,
    is_available: item.isAvailable,
    sort_order: item.sortOrder,
    translations: toTranslations(item.translations ?? [], true),
  };
}

export function toManagedCatalogSection(section) {
  return {
    id: section.id,
    offering_type: section.offeringType,
    is_active: section.isActive,
    sort_order: section.sortOrder,
    translations: toTranslations(section.translations ?? [], false),
    items: (section.items ?? []).map(toManagedCatalogItem),
  };
}

export function toManagedCatalogResponse(catalog) {
  return {
    listing_type: catalog.listingTypeCode,
    offering_types: catalog.applicability?.offeringTypes ?? [],
    pricing_bases: catalog.applicability?.pricingBases ?? [],
    sections: catalog.sections.map(toManagedCatalogSection),
  };
}
