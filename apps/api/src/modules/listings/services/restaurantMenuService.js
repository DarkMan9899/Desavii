/**
 * RestaurantMenuService — Pass 3 remediation (Restaurant vertical).
 *
 * Same "Owner or `listing.update`" authorization shape `ListingService`
 * already uses for highlights/itinerary/FAQs (API_SPECIFICATION.md §5/§38)
 * — reimplemented here rather than imported, since `ListingService`'s own
 * `#isOwnerOrHasPermission` is a private class method; this mirrors it
 * exactly against the same `isPartnerOwner`/`isManagerAssignedToPartner`
 * primitives, not a divergent rule.
 *
 * A menu may only be created on a RESTAURANT-type listing — sections/items
 * don't re-check this (they're always reached through an existing menu,
 * which already proves the listing was RESTAURANT at menu-creation time).
 */

import {
  AuthenticationError,
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../errors/AppError.js';
import { isPartnerOwner } from '../../../infrastructure/database/repositories/partnerEmployeeRepository.js';
import { isManagerAssignedToPartner } from '../../../infrastructure/database/repositories/managerAssignmentRepository.js';
import { findCurrencyByCode } from '../../../infrastructure/database/repositories/currencyRepository.js';
import { resolveLocaleIds } from '../../../infrastructure/database/repositories/languageRepository.js';
import { withTransaction } from '../../../infrastructure/database/transaction.js';

const MANAGER_ALLOWED_PERMISSION_KEYS = new Set(['listing.update']);

/** Phase B5: `undefined` keeps a stored value, `null` clears it. */
function keepOrClear(value, current) {
  return value === undefined ? current : value;
}

/** A reorder must name exactly the current ids, each once. */
function assertSameIds(existing, ordered) {
  const unique = new Set(ordered);
  const matches =
    unique.size === ordered.length &&
    ordered.length === existing.length &&
    existing.every((id) => unique.has(id));
  if (!matches) {
    throw new ValidationError(
      'The new order must list every current entry exactly once.',
      [{ field: 'ordered_ids', issue: 'REORDER_MISMATCH' }],
    );
  }
}

export class RestaurantMenuService {
  #restaurantMenuRepository;

  #listingRepository;

  #listingService;

  #permissionResolver;

  constructor({
    restaurantMenuRepository,
    listingRepository,
    listingService,
    permissionResolver,
  }) {
    this.#restaurantMenuRepository = restaurantMenuRepository;
    this.#listingRepository = listingRepository;
    this.#listingService = listingService;
    this.#permissionResolver = permissionResolver;
  }

  async #isOwnerOrHasPermission(principal, partnerId, permissionKey) {
    if (!principal) return false;
    const isOwner = await isPartnerOwner(principal.userId, partnerId);
    if (isOwner) return true;
    if (
      MANAGER_ALLOWED_PERMISSION_KEYS.has(permissionKey) &&
      principal.roles.includes('MANAGER')
    ) {
      const isAssignedManager = await isManagerAssignedToPartner(
        principal.userId,
        partnerId,
      );
      if (isAssignedManager) return true;
    }
    return this.#permissionResolver.hasPermission(
      principal.roles,
      permissionKey,
    );
  }

  async #assertOwnerOrPermission(principal, partnerId) {
    if (!principal) throw new AuthenticationError();
    const allowed = await this.#isOwnerOrHasPermission(
      principal,
      partnerId,
      'listing.update',
    );
    if (!allowed) throw new AuthorizationError();
  }

  async #getListingOrThrow(listingId) {
    const listing = await this.#listingRepository.findById(listingId);
    if (!listing) throw new NotFoundError('Listing not found.');
    return listing;
  }

  async #getMenuOrThrow(menuId) {
    const menu = await this.#restaurantMenuRepository.findMenuById(menuId);
    if (!menu) throw new NotFoundError('Menu not found.');
    return menu;
  }

  async #getSectionOrThrow(sectionId) {
    const section =
      await this.#restaurantMenuRepository.findSectionById(sectionId);
    if (!section) throw new NotFoundError('Menu section not found.');
    return section;
  }

  async #getItemOrThrow(itemId) {
    const item = await this.#restaurantMenuRepository.findItemById(itemId);
    if (!item) throw new NotFoundError('Menu item not found.');
    return item;
  }

  /**
   * Phase B5: a dish photo must be one of this restaurant listing's own
   * photos — never another listing's or another partner's media.
   */
  async #assertListingMedia(mediaId, listingId) {
    if (mediaId === null || mediaId === undefined) return;
    const media = await this.#listingRepository.findMediaById(mediaId);
    if (!media || Number(media.mediableId) !== Number(listingId)) {
      throw new ValidationError("Choose one of this listing's own photos.", [
        { field: 'media_id', issue: 'MEDIA_NOT_OWNED' },
      ]);
    }
  }

  async #resolveCurrencyOrThrow(currencyCode) {
    const currency = await findCurrencyByCode(currencyCode);
    if (!currency) {
      throw new ValidationError('Invalid currency.', [
        { field: 'price_currency_code', issue: 'UNKNOWN_CURRENCY' },
      ]);
    }
    return currency;
  }

  /**
   * Public read — used by both the Partner authoring UI and the public
   * Listing Detail page. Step M2A: reuses `ListingService#getListing`'s
   * exact visibility rule (published -> public; otherwise owner/
   * `listing.update`-permission-gated; else a masked `NotFoundError`,
   * identical to `GET /listings/:id`'s own 404) rather than duplicating
   * it — the same established pattern `ListingService#listMedia` already
   * uses for its own child-resource read. `principal` is `req.principal`,
   * which is `null`/`undefined` for an anonymous public caller and the
   * real authenticated user for the Partner authoring UI calling this
   * exact same route.
   */
  /**
   * Restaurant menu pre-order (BookingService only, inside its booking
   * transaction, after its own authorization): the listing's own orderable
   * dishes among `itemIds`, keyed by id. Never authorizes on its own —
   * hence `SystemInternal`, the codebase's suffix for such calls.
   *
   * @returns {Promise<Map<number, object>>}
   */
  async findOrderableItemsSystemInternal(listingId, itemIds, connection) {
    const items = await this.#restaurantMenuRepository.findOrderableItems(
      listingId,
      itemIds,
      connection,
    );
    return new Map(items.map((item) => [item.id, item]));
  }

  /**
   * Phase B5: the PUBLIC read returns active menus and active dishes only
   * (never a hidden dish or its price), with empty sections dropped. The
   * Partner editor reads `getMenusForManagement` instead.
   */
  async getMenusForListing(principal, listingId, localeCode) {
    await this.#listingService.getListing(principal, listingId);
    const { localeId } = await resolveLocaleIds(localeCode);
    return this.#restaurantMenuRepository.listMenuTreeForListing(
      listingId,
      localeId,
      { visibleOnly: true },
    );
  }

  /** Phase B5: the full tree (hidden menus/dishes included), owner-gated. */
  async getMenusForManagement(principal, listingId, localeCode) {
    const listing = await this.#getListingOrThrow(listingId);
    await this.#assertOwnerOrPermission(principal, listing.partnerId);
    const { localeId } = await resolveLocaleIds(localeCode);
    return this.#restaurantMenuRepository.listMenuTreeForListing(
      listingId,
      localeId,
      { visibleOnly: false },
    );
  }

  /** Phase B5: a menu's sections in a new order, atomically. */
  async reorderSections(principal, menuId, orderedIds) {
    const menu = await this.#getMenuOrThrow(menuId);
    const listing = await this.#getListingOrThrow(menu.listingId);
    await this.#assertOwnerOrPermission(principal, listing.partnerId);
    this.#listingService.assertNotUnderReview(listing);
    assertSameIds(
      await this.#restaurantMenuRepository.listSectionIdsForMenu(menuId),
      orderedIds,
    );
    await withTransaction((connection) =>
      this.#restaurantMenuRepository.reorderSections(orderedIds, connection),
    );
  }

  /** Phase B5: a section's dishes in a new order, atomically. */
  async reorderItems(principal, sectionId, orderedIds) {
    const section = await this.#getSectionOrThrow(sectionId);
    const menu = await this.#getMenuOrThrow(section.menuId);
    const listing = await this.#getListingOrThrow(menu.listingId);
    await this.#assertOwnerOrPermission(principal, listing.partnerId);
    this.#listingService.assertNotUnderReview(listing);
    assertSameIds(
      await this.#restaurantMenuRepository.listItemIdsForSection(sectionId),
      orderedIds,
    );
    await withTransaction((connection) =>
      this.#restaurantMenuRepository.reorderItems(orderedIds, connection),
    );
  }

  async createMenu(principal, listingId, input) {
    const listing = await this.#getListingOrThrow(listingId);
    await this.#assertOwnerOrPermission(principal, listing.partnerId);
    this.#listingService.assertNotUnderReview(listing);
    if (listing.listingTypeCode !== 'RESTAURANT') {
      throw new ValidationError('Only Restaurant listings can have a menu.', [
        { field: 'listing_id', issue: 'NOT_A_RESTAURANT_LISTING' },
      ]);
    }
    const { localeId } = await resolveLocaleIds(input.languageCode);
    return this.#restaurantMenuRepository.createMenu({
      listingId: listing.id,
      languageId: localeId,
      name: input.name,
      description: input.description,
      // Phase B5 closure: a new menu accepts pre-orders unless the
      // restaurant publishes it for browsing only.
      acceptsPreorders: input.acceptsPreorders ?? true,
      sortOrder: input.sortOrder ?? 0,
      userId: principal.userId,
    });
  }

  async updateMenu(principal, menuId, input) {
    const menu = await this.#getMenuOrThrow(menuId);
    const listing = await this.#getListingOrThrow(menu.listingId);
    await this.#assertOwnerOrPermission(principal, listing.partnerId);
    this.#listingService.assertNotUnderReview(listing);
    return this.#restaurantMenuRepository.updateMenu(menuId, {
      name: input.name ?? menu.name,
      description: keepOrClear(input.description, menu.description),
      isActive: input.isActive ?? menu.isActive,
      acceptsPreorders: input.acceptsPreorders ?? menu.acceptsPreorders,
      sortOrder: input.sortOrder ?? menu.sortOrder,
      userId: principal.userId,
    });
  }

  async deleteMenu(principal, menuId) {
    const menu = await this.#getMenuOrThrow(menuId);
    const listing = await this.#getListingOrThrow(menu.listingId);
    await this.#assertOwnerOrPermission(principal, listing.partnerId);
    this.#listingService.assertNotUnderReview(listing);
    const sectionCount =
      await this.#restaurantMenuRepository.countSectionsForMenu(menuId);
    if (sectionCount > 0) {
      throw new ConflictError(
        'Remove every section from this menu before deleting it.',
        'MENU_HAS_SECTIONS',
      );
    }
    await this.#restaurantMenuRepository.deleteMenu(menuId);
  }

  async createSection(principal, menuId, input) {
    const menu = await this.#getMenuOrThrow(menuId);
    const listing = await this.#getListingOrThrow(menu.listingId);
    await this.#assertOwnerOrPermission(principal, listing.partnerId);
    this.#listingService.assertNotUnderReview(listing);
    return this.#restaurantMenuRepository.createSection({
      menuId,
      title: input.title,
      sortOrder: input.sortOrder ?? 0,
      userId: principal.userId,
    });
  }

  async updateSection(principal, sectionId, input) {
    const section = await this.#getSectionOrThrow(sectionId);
    const menu = await this.#getMenuOrThrow(section.menuId);
    const listing = await this.#getListingOrThrow(menu.listingId);
    await this.#assertOwnerOrPermission(principal, listing.partnerId);
    this.#listingService.assertNotUnderReview(listing);
    return this.#restaurantMenuRepository.updateSection(sectionId, {
      title: input.title ?? section.title,
      sortOrder: input.sortOrder ?? section.sortOrder,
      userId: principal.userId,
    });
  }

  async deleteSection(principal, sectionId) {
    const section = await this.#getSectionOrThrow(sectionId);
    const menu = await this.#getMenuOrThrow(section.menuId);
    const listing = await this.#getListingOrThrow(menu.listingId);
    await this.#assertOwnerOrPermission(principal, listing.partnerId);
    this.#listingService.assertNotUnderReview(listing);
    const itemCount =
      await this.#restaurantMenuRepository.countItemsForSection(sectionId);
    if (itemCount > 0) {
      throw new ConflictError(
        'Remove every item from this section before deleting it.',
        'SECTION_HAS_ITEMS',
      );
    }
    await this.#restaurantMenuRepository.deleteSection(sectionId);
  }

  async createItem(principal, sectionId, input) {
    const section = await this.#getSectionOrThrow(sectionId);
    const menu = await this.#getMenuOrThrow(section.menuId);
    const listing = await this.#getListingOrThrow(menu.listingId);
    await this.#assertOwnerOrPermission(principal, listing.partnerId);
    this.#listingService.assertNotUnderReview(listing);
    await this.#assertListingMedia(input.mediaId, listing.id);
    const currency = await this.#resolveCurrencyOrThrow(
      input.priceCurrencyCode,
    );
    return this.#restaurantMenuRepository.createItem({
      sectionId,
      title: input.title,
      description: input.description,
      priceAmount: input.priceAmount,
      priceCurrencyId: currency.id,
      mediaId: input.mediaId,
      dietaryMarkers: input.dietaryMarkers,
      sortOrder: input.sortOrder ?? 0,
      userId: principal.userId,
    });
  }

  async updateItem(principal, itemId, input) {
    const item = await this.#getItemOrThrow(itemId);
    const section = await this.#getSectionOrThrow(item.sectionId);
    const menu = await this.#getMenuOrThrow(section.menuId);
    const listing = await this.#getListingOrThrow(menu.listingId);
    await this.#assertOwnerOrPermission(principal, listing.partnerId);
    this.#listingService.assertNotUnderReview(listing);
    await this.#assertListingMedia(input.mediaId, listing.id);
    const currency = input.priceCurrencyCode
      ? await this.#resolveCurrencyOrThrow(input.priceCurrencyCode)
      : null;
    return this.#restaurantMenuRepository.updateItem(itemId, {
      title: input.title ?? item.title,
      description: keepOrClear(input.description, item.description),
      priceAmount: input.priceAmount ?? item.priceAmount,
      priceCurrencyId: currency ? currency.id : item.priceCurrencyId,
      mediaId: keepOrClear(input.mediaId, item.mediaId),
      dietaryMarkers: input.dietaryMarkers ?? item.dietaryMarkers,
      isActive: input.isActive ?? item.isActive,
      sortOrder: input.sortOrder ?? item.sortOrder,
      userId: principal.userId,
    });
  }

  async deleteItem(principal, itemId) {
    const item = await this.#getItemOrThrow(itemId);
    const section = await this.#getSectionOrThrow(item.sectionId);
    const menu = await this.#getMenuOrThrow(section.menuId);
    const listing = await this.#getListingOrThrow(menu.listingId);
    await this.#assertOwnerOrPermission(principal, listing.partnerId);
    this.#listingService.assertNotUnderReview(listing);
    await this.#restaurantMenuRepository.deleteItem(itemId);
  }
}

export default RestaurantMenuService;
