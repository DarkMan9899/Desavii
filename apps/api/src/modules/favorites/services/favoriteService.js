/**
 * FavoriteService — public Service for the Favorites module (Phase 12,
 * Product Polish: minimal Favorites module — see the plan's Scope
 * decision #2). Depends on `ListingService`'s public interface only to
 * verify a listing is visible before it can be favorited, never a
 * second Repository over `listings` (BACKEND_ARCHITECTURE.md §4).
 */

import { AuthenticationError } from '../../../errors/AppError.js';
import { createNoOpEventBus } from '../../../core/events/domainEventBus.js';
import { createDomainEvent } from '../../../core/events/createDomainEvent.js';
import { EVENT_TYPES } from '../../../core/events/eventTypes.js';
import { resolveLocaleIds as defaultResolveLocaleIds } from '../../../infrastructure/database/repositories/languageRepository.js';

export class FavoriteService {
  #favoriteRepository;

  #listingService;

  #eventBus;

  #resolveLocaleIds;

  constructor({
    favoriteRepository,
    listingService,
    eventBus = createNoOpEventBus(),
    resolveLocaleIds = defaultResolveLocaleIds,
  }) {
    this.#favoriteRepository = favoriteRepository;
    this.#listingService = listingService;
    this.#eventBus = eventBus;
    this.#resolveLocaleIds = resolveLocaleIds;
  }

  async addFavorite(principal, listingId) {
    if (!principal) throw new AuthenticationError();
    // Throws NotFoundError for an unpublished/nonexistent listing —
    // the same visibility rule the public listing detail page uses.
    const listing = await this.#listingService.getListing(principal, listingId);
    // Step A2 (Engagement Analytics): only a genuine INSERT publishes —
    // repeat-clicking an already-favorited listing is a real, harmless
    // no-op the caller should still see succeed (idempotent API), but it
    // must never inflate a FAVORITE_ADDED analytics/notification signal.
    const wasAdded = await this.#favoriteRepository.add(
      principal.userId,
      listingId,
    );
    if (!wasAdded) return;

    await this.#eventBus.publish(
      createDomainEvent({
        eventType: EVENT_TYPES.FAVORITE_ADDED,
        actorId: principal.userId,
        resourceType: 'listing',
        resourceId: listingId,
        payload: { listingId, partnerId: listing.partnerId },
      }),
    );
  }

  async removeFavorite(principal, listingId) {
    if (!principal) throw new AuthenticationError();
    // Step A2: same genuine-state-transition gate as addFavorite — a
    // repeat removal of an already-absent favorite is a harmless no-op,
    // never a second FAVORITE_REMOVED signal.
    const wasRemoved = await this.#favoriteRepository.remove(
      principal.userId,
      listingId,
    );
    if (!wasRemoved) return;

    // Un-favoriting must never fail just because the listing itself later
    // became unpublished/expired/deleted — `partnerId` is best-effort
    // context for the analytics event only, never a gate on the removal
    // itself succeeding.
    let partnerId = null;
    try {
      const listing = await this.#listingService.getListing(
        principal,
        listingId,
      );
      partnerId = listing.partnerId;
    } catch {
      // Listing no longer resolvable — the removal above already
      // succeeded regardless; the event just carries a null partnerId.
    }

    await this.#eventBus.publish(
      createDomainEvent({
        eventType: EVENT_TYPES.FAVORITE_REMOVED,
        actorId: principal.userId,
        resourceType: 'listing',
        resourceId: listingId,
        payload: { listingId, partnerId },
      }),
    );
  }

  /** Lightweight — every favorited listing id, for hydrating heart-toggle state on card grids. */
  async listFavoritedListingIds(principal) {
    if (!principal) throw new AuthenticationError();
    return this.#favoriteRepository.listListingIdsForCustomer(principal.userId);
  }

  /** The caller's saved listings, each once, with its texts in `locale`. */
  async listFavorites(principal, { cursor, limit, locale } = {}) {
    if (!principal) throw new AuthenticationError();
    const { localeId, defaultLocaleId } = await this.#resolveLocaleIds(locale);
    return this.#favoriteRepository.listForCustomer(principal.userId, {
      cursor,
      limit,
      localeId,
      defaultLocaleId,
    });
  }

  /**
   * Step A5 (Partner Analytics) — no `principal` gate here: the caller
   * (`PartnerAnalyticsService`) has already authorized `partnerId` via
   * its own workspace-membership check. See
   * `mysqlFavoriteRepository.js#countCurrentForPartner`'s own doc comment
   * for the exact current-vs-historical / soft-delete predicate.
   */
  async countCurrentSavesForPartner(partnerId) {
    return this.#favoriteRepository.countCurrentForPartner(partnerId);
  }

  async countCurrentSavesGroupedByListingIds(listingIds) {
    return this.#favoriteRepository.countCurrentGroupedByListingIds(listingIds);
  }

  async countCurrentSavesForListing(listingId) {
    return this.#favoriteRepository.countCurrentForListing(listingId);
  }
}

export default FavoriteService;
