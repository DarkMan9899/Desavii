/**
 * ListingCatalogService — Phase B5 (docs/MENU_SERVICE_CATALOG_IMPLEMENTATION_PLAN.md).
 *
 * A listing's own catalog of offerings for every category except
 * restaurants (whose catalog is their menu, `RestaurantMenuService`):
 * food and beverage, optional services and equipment, packages.
 *
 * - Reads: the public read returns visible content only, resolved to one
 *   language, with empty sections dropped; it reuses `ListingService
 *   #getListing`'s visibility rule (published, or the owner's private
 *   preview, else a masked 404). The management read returns everything
 *   with every translation, to the owner / assigned manager / `listing.update`
 *   only (`ListingService#canManageListing`, the one shared rule).
 * - Writes: same authorization, the Phase A1 under-review lock, the
 *   category applicability matrix (`core/domain/listingCatalog.js`), and
 *   listing-owned media only.
 * - Booking: `findOrderableItemsSystemInternal` serves `BookingService`
 *   inside its transaction; it never authorizes on its own.
 */

import {
  AuthenticationError,
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../errors/AppError.js';
import { findCurrencyByCode } from '../../../infrastructure/database/repositories/currencyRepository.js';
import { resolveLocaleIds } from '../../../infrastructure/database/repositories/languageRepository.js';
import { withTransaction } from '../../../infrastructure/database/transaction.js';
import {
  acceptsDietaryMarkers,
  getCatalogApplicability,
  isOfferingTypeAllowed,
  isPricingBasisAllowed,
  isQuantityFixed,
  PRICING_BASES,
} from '../../../core/domain/listingCatalog.js';
import { pickCatalogTranslation } from '../repositories/mysqlListingCatalogRepository.js';

const DEFAULT_CONTENT_LOCALE = 'en';

function issue(field, code, message) {
  return new ValidationError(message, [{ field, issue: code }]);
}

/** One section/item resolved to a single display language. */
function localizeSection(section, languageCode) {
  const title = pickCatalogTranslation(
    section.translations,
    languageCode,
    DEFAULT_CONTENT_LOCALE,
  );
  return {
    ...section,
    title: title?.title ?? null,
    titleLanguageCode: title?.languageCode ?? null,
    items: section.items.map((item) => {
      const text = pickCatalogTranslation(
        item.translations,
        languageCode,
        DEFAULT_CONTENT_LOCALE,
      );
      return {
        ...item,
        title: text?.title ?? null,
        description: text?.description ?? null,
        contentLanguageCode: text?.languageCode ?? null,
      };
    }),
  };
}

/** A reorder must name exactly the current ids, each once. */
function assertSameIds(existing, ordered) {
  const unique = new Set(ordered);
  const matches =
    unique.size === ordered.length &&
    ordered.length === existing.length &&
    existing.every((id) => unique.has(id));
  if (!matches) {
    throw issue(
      'ordered_ids',
      'REORDER_MISMATCH',
      'The new order must list every current entry exactly once.',
    );
  }
}

export class ListingCatalogService {
  #catalogRepository;

  #listingRepository;

  #listingService;

  constructor({ listingCatalogRepository, listingRepository, listingService }) {
    this.#catalogRepository = listingCatalogRepository;
    this.#listingRepository = listingRepository;
    this.#listingService = listingService;
  }

  async #getListingOrThrow(listingId) {
    const listing = await this.#listingRepository.findById(listingId);
    if (!listing) throw new NotFoundError('Listing not found.');
    return listing;
  }

  async #assertCanManage(principal, listing) {
    if (!principal) throw new AuthenticationError();
    const allowed = await this.#listingService.canManageListing(
      principal,
      listing,
    );
    if (!allowed) throw new AuthorizationError();
  }

  /** Authorization + under-review lock + category support, for every write. */
  async #assertWritable(principal, listing) {
    await this.#assertCanManage(principal, listing);
    this.#listingService.assertNotUnderReview(listing);
    if (!getCatalogApplicability(listing.listingTypeCode)) {
      throw issue(
        'listing_id',
        'CATALOG_NOT_SUPPORTED',
        'This listing type keeps its offerings elsewhere (a restaurant uses its menu).',
      );
    }
  }

  async #getSectionContext(principal, sectionId) {
    const section = await this.#catalogRepository.findSectionById(sectionId);
    if (!section) throw new NotFoundError('Catalog section not found.');
    const listing = await this.#getListingOrThrow(section.listingId);
    await this.#assertWritable(principal, listing);
    return { section, listing };
  }

  async #getItemContext(principal, itemId) {
    const item = await this.#catalogRepository.findItemById(itemId);
    if (!item) throw new NotFoundError('Catalog item not found.');
    const listing = await this.#getListingOrThrow(item.listingId);
    await this.#assertWritable(principal, listing);
    return { item, listing };
  }

  async #languageIdFor(code) {
    const { localeId } = await resolveLocaleIds(code);
    return localeId;
  }

  /**
   * Applies `{ en: {...} | null, hy: ..., ru: ... }`: an object upserts that
   * language, `null` removes it; at least one language must remain.
   */
  async #writeTranslations(translations, { upsert, remove, count }) {
    for (const [code, value] of Object.entries(translations ?? {})) {
      // eslint-disable-next-line no-await-in-loop -- at most three languages, inside one transaction.
      const languageId = await this.#languageIdFor(code);
      // eslint-disable-next-line no-await-in-loop
      if (value === null) await remove(languageId);
      // eslint-disable-next-line no-await-in-loop
      else await upsert(languageId, value);
    }
    if ((await count()) === 0) {
      throw issue(
        'translations',
        'TRANSLATION_REQUIRED',
        'Give this a title in at least one language.',
      );
    }
  }

  async #resolvePrice(priceAmount, priceCurrencyCode) {
    if (priceAmount === null)
      return { priceAmount: null, priceCurrencyId: null };
    if (!priceCurrencyCode) {
      throw issue(
        'price_currency_code',
        'CURRENCY_REQUIRED',
        'Choose a currency for this price.',
      );
    }
    const currency = await findCurrencyByCode(priceCurrencyCode);
    if (!currency) {
      throw issue(
        'price_currency_code',
        'UNKNOWN_CURRENCY',
        'Invalid currency.',
      );
    }
    return { priceAmount, priceCurrencyId: currency.id };
  }

  async #assertListingMedia(mediaId, listingId) {
    if (mediaId === null) return;
    const media = await this.#listingRepository.findMediaById(mediaId);
    if (!media || Number(media.mediableId) !== Number(listingId)) {
      throw issue(
        'media_id',
        'MEDIA_NOT_OWNED',
        "Choose one of this listing's own photos.",
      );
    }
  }

  /**
   * Validates and normalizes one item's commercial fields against the
   * listing's category. Missing price is display-only, never free.
   */
  async #normalizeItem(listing, section, merged) {
    if (!isPricingBasisAllowed(listing.listingTypeCode, merged.pricingBasis)) {
      throw issue(
        'pricing_basis',
        'PRICING_BASIS_NOT_ALLOWED',
        'This pricing basis does not apply to this kind of listing.',
      );
    }
    if (merged.isPreorderable && merged.priceAmount === null) {
      throw issue(
        'price_amount',
        'EXTRA_PRICE_REQUIRED',
        'An item offered for pre-order needs a price (0 for free).',
      );
    }
    if (
      merged.dietaryMarkers.length > 0 &&
      !acceptsDietaryMarkers(section.offeringType)
    ) {
      throw issue(
        'dietary_markers',
        'DIETARY_MARKERS_NOT_APPLICABLE',
        'Food information applies to food and drinks only.',
      );
    }
    await this.#assertListingMedia(merged.mediaId, listing.id);
    const price = await this.#resolvePrice(
      merged.priceAmount,
      merged.priceCurrencyCode,
    );
    const fixed = isQuantityFixed(merged.pricingBasis);
    return {
      ...price,
      pricingBasis: merged.pricingBasis,
      isPreorderable: merged.isPreorderable,
      maxQuantityPerBooking:
        merged.isPreorderable && !fixed
          ? (merged.maxQuantityPerBooking ?? 1)
          : null,
      mediaId: merged.mediaId,
      dietaryMarkers: merged.dietaryMarkers,
      isActive: merged.isActive,
      isAvailable: merged.isAvailable,
    };
  }

  // --- reads ---------------------------------------------------------------

  async getPublicCatalog(principal, listingId, localeCode) {
    const listing = await this.#listingService.getListing(principal, listingId);
    if (!getCatalogApplicability(listing.listingTypeCode)) return [];
    const tree = await this.#catalogRepository.listCatalogTree(listingId, {
      visibleOnly: true,
    });
    return tree
      .filter((section) => section.items.length > 0)
      .map((section) =>
        localizeSection(section, localeCode ?? DEFAULT_CONTENT_LOCALE),
      );
  }

  async getManagementCatalog(principal, listingId) {
    const listing = await this.#getListingOrThrow(listingId);
    await this.#assertCanManage(principal, listing);
    const applicability = getCatalogApplicability(listing.listingTypeCode);
    const sections = applicability
      ? await this.#catalogRepository.listCatalogTree(listingId, {
          visibleOnly: false,
        })
      : [];
    return {
      listingTypeCode: listing.listingTypeCode,
      applicability,
      sections,
    };
  }

  async #managedSection(listingId, sectionId) {
    const tree = await this.#catalogRepository.listCatalogTree(listingId, {
      visibleOnly: false,
    });
    return tree.find((section) => section.id === sectionId) ?? null;
  }

  async #managedItem(listingId, itemId) {
    const tree = await this.#catalogRepository.listCatalogTree(listingId, {
      visibleOnly: false,
    });
    return (
      tree
        .flatMap((section) => section.items)
        .find((item) => item.id === itemId) ?? null
    );
  }

  // --- sections --------------------------------------------------------------

  async createSection(principal, listingId, input) {
    const listing = await this.#getListingOrThrow(listingId);
    await this.#assertWritable(principal, listing);
    if (!isOfferingTypeAllowed(listing.listingTypeCode, input.offeringType)) {
      throw issue(
        'offering_type',
        'OFFERING_TYPE_NOT_ALLOWED',
        'This kind of offering does not apply to this listing.',
      );
    }
    const sectionId = await withTransaction(async (connection) => {
      const id = await this.#catalogRepository.createSection(
        {
          listingId,
          offeringType: input.offeringType,
          isActive: input.isActive ?? true,
          sortOrder: await this.#catalogRepository.nextSectionSortOrder(
            listingId,
            connection,
          ),
          userId: principal.userId,
        },
        connection,
      );
      await this.#writeSectionTranslations(id, input.translations, connection);
      return id;
    });
    return this.#managedSection(listingId, sectionId);
  }

  #writeSectionTranslations(sectionId, translations, connection) {
    return this.#writeTranslations(translations, {
      upsert: (languageId, value) =>
        this.#catalogRepository.upsertSectionTranslation(
          sectionId,
          languageId,
          value.title,
          connection,
        ),
      remove: (languageId) =>
        this.#catalogRepository.deleteSectionTranslation(
          sectionId,
          languageId,
          connection,
        ),
      count: () =>
        this.#catalogRepository.countSectionTranslations(sectionId, connection),
    });
  }

  async updateSection(principal, sectionId, input) {
    const { section, listing } = await this.#getSectionContext(
      principal,
      sectionId,
    );
    await withTransaction(async (connection) => {
      if (input.isActive !== undefined) {
        await this.#catalogRepository.updateSection(
          sectionId,
          { isActive: input.isActive, userId: principal.userId },
          connection,
        );
      }
      if (input.translations) {
        await this.#writeSectionTranslations(
          sectionId,
          input.translations,
          connection,
        );
      }
    });
    return this.#managedSection(listing.id, section.id);
  }

  async deleteSection(principal, sectionId) {
    await this.#getSectionContext(principal, sectionId);
    const itemCount =
      await this.#catalogRepository.countItemsForSection(sectionId);
    if (itemCount > 0) {
      throw new ConflictError(
        'Remove every item from this section before deleting it.',
        'SECTION_HAS_ITEMS',
      );
    }
    await withTransaction((connection) =>
      this.#catalogRepository.deleteSection(sectionId, connection),
    );
  }

  async reorderSections(principal, listingId, orderedIds) {
    const listing = await this.#getListingOrThrow(listingId);
    await this.#assertWritable(principal, listing);
    const existing =
      await this.#catalogRepository.listSectionIdsForListing(listingId);
    assertSameIds(existing, orderedIds);
    await withTransaction((connection) =>
      this.#catalogRepository.reorderSections(orderedIds, connection),
    );
    return this.getManagementCatalog(principal, listingId);
  }

  // --- items -------------------------------------------------------------------

  async createItem(principal, sectionId, input) {
    const { section, listing } = await this.#getSectionContext(
      principal,
      sectionId,
    );
    const fields = await this.#normalizeItem(listing, section, {
      priceAmount: input.priceAmount ?? null,
      priceCurrencyCode: input.priceCurrencyCode ?? null,
      pricingBasis: input.pricingBasis ?? PRICING_BASES.PER_ITEM,
      isPreorderable: input.isPreorderable ?? false,
      maxQuantityPerBooking: input.maxQuantityPerBooking ?? null,
      mediaId: input.mediaId ?? null,
      dietaryMarkers: input.dietaryMarkers ?? [],
      isActive: input.isActive ?? true,
      isAvailable: input.isAvailable ?? true,
    });
    const itemId = await withTransaction(async (connection) => {
      const id = await this.#catalogRepository.createItem(
        {
          ...fields,
          sectionId,
          listingId: listing.id,
          sortOrder: await this.#catalogRepository.nextItemSortOrder(
            sectionId,
            connection,
          ),
          userId: principal.userId,
        },
        connection,
      );
      await this.#writeItemTranslations(id, input.translations, connection);
      return id;
    });
    return this.#managedItem(listing.id, itemId);
  }

  #writeItemTranslations(itemId, translations, connection) {
    return this.#writeTranslations(translations, {
      upsert: (languageId, value) =>
        this.#catalogRepository.upsertItemTranslation(
          itemId,
          languageId,
          value,
          connection,
        ),
      remove: (languageId) =>
        this.#catalogRepository.deleteItemTranslation(
          itemId,
          languageId,
          connection,
        ),
      count: () =>
        this.#catalogRepository.countItemTranslations(itemId, connection),
    });
  }

  /** `undefined` keeps a field; `null` clears a nullable one. */
  async updateItem(principal, itemId, input) {
    const { item, listing } = await this.#getItemContext(principal, itemId);
    const section = await this.#catalogRepository.findSectionById(
      item.sectionId,
    );
    const keep = (key, current) =>
      input[key] === undefined ? current : input[key];
    const priceAmount = keep('priceAmount', item.priceAmount);
    const fields = await this.#normalizeItem(listing, section, {
      priceAmount,
      priceCurrencyCode:
        priceAmount === null
          ? null
          : keep('priceCurrencyCode', item.priceCurrencyCode),
      pricingBasis: keep('pricingBasis', item.pricingBasis),
      isPreorderable: keep('isPreorderable', item.isPreorderable),
      maxQuantityPerBooking: keep(
        'maxQuantityPerBooking',
        item.maxQuantityPerBooking,
      ),
      mediaId: keep('mediaId', item.mediaId),
      dietaryMarkers: keep('dietaryMarkers', item.dietaryMarkers),
      isActive: keep('isActive', item.isActive),
      isAvailable: keep('isAvailable', item.isAvailable),
    });
    await withTransaction(async (connection) => {
      await this.#catalogRepository.updateItem(
        itemId,
        { ...fields, userId: principal.userId },
        connection,
      );
      if (input.translations) {
        await this.#writeItemTranslations(
          itemId,
          input.translations,
          connection,
        );
      }
    });
    return this.#managedItem(listing.id, itemId);
  }

  async deleteItem(principal, itemId) {
    await this.#getItemContext(principal, itemId);
    await withTransaction((connection) =>
      this.#catalogRepository.deleteItem(itemId, connection),
    );
  }

  async reorderItems(principal, sectionId, orderedIds) {
    const { listing } = await this.#getSectionContext(principal, sectionId);
    const existing =
      await this.#catalogRepository.listItemIdsForSection(sectionId);
    assertSameIds(existing, orderedIds);
    await withTransaction((connection) =>
      this.#catalogRepository.reorderItems(orderedIds, connection),
    );
    return this.#managedSection(listing.id, sectionId);
  }

  // --- booking -----------------------------------------------------------------

  /**
   * BookingService only, inside its booking transaction, after its own
   * authorization: the listing's orderable items among `itemIds`, keyed by
   * id, with title and section resolved to `localeCode` for the snapshot.
   *
   * @returns {Promise<Map<number, object>>}
   */
  async findOrderableItemsSystemInternal(
    listingId,
    itemIds,
    localeCode,
    connection,
  ) {
    const items = await this.#catalogRepository.findOrderableItems(
      listingId,
      itemIds,
      connection,
    );
    const code = localeCode ?? DEFAULT_CONTENT_LOCALE;
    return new Map(
      items.map((item) => {
        const text = pickCatalogTranslation(
          item.translations,
          code,
          DEFAULT_CONTENT_LOCALE,
        );
        const sectionText = pickCatalogTranslation(
          item.sectionTranslations,
          code,
          DEFAULT_CONTENT_LOCALE,
        );
        return [
          item.id,
          {
            id: item.id,
            offeringType: item.offeringType,
            title: text?.title ?? '',
            sectionTitle: sectionText?.title ?? null,
            languageCode: text?.languageCode ?? code,
            pricingBasis: item.pricingBasis,
            maxQuantityPerBooking: item.maxQuantityPerBooking,
            priceAmount: item.priceAmount,
            currencyCode: item.priceCurrencyCode,
          },
        ];
      }),
    );
  }
}

export default ListingCatalogService;
