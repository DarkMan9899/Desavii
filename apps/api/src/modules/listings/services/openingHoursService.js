/**
 * OpeningHoursService — Pass 6 (Restaurant vertical, owner issue #13).
 *
 * Authorization (Phase 1.4, D24): the shared company resolver — opening
 * hours are listing content, so the listing company's `MANAGE_LISTINGS`
 * capability or the global `listing.update` permission.
 */

import { NotFoundError } from '../../../errors/AppError.js';
import { assertCompanyCapabilityOrPermission } from '../../partners/authorization/partnerAuthorization.js';
import { PARTNER_CAPABILITIES } from '../../../core/domain/partnerCapabilities.js';

export class OpeningHoursService {
  #openingHoursRepository;

  #listingRepository;

  #listingService;

  #permissionResolver;

  constructor({
    openingHoursRepository,
    listingRepository,
    listingService,
    permissionResolver,
  }) {
    this.#openingHoursRepository = openingHoursRepository;
    this.#listingRepository = listingRepository;
    this.#listingService = listingService;
    this.#permissionResolver = permissionResolver;
  }

  /** Company `MANAGE_LISTINGS` (D24) or the global `listing.update` permission. */
  async #assertOwnerOrPermission(principal, partnerId) {
    await assertCompanyCapabilityOrPermission({
      principal,
      partnerId,
      capability: PARTNER_CAPABILITIES.MANAGE_LISTINGS,
      permissionKey: 'listing.update',
      permissionResolver: this.#permissionResolver,
    });
  }

  async #getListingOrThrow(listingId) {
    const listing = await this.#listingRepository.findById(listingId);
    if (!listing) throw new NotFoundError('Listing not found.');
    return listing;
  }

  /**
   * Public read — used by both the Partner authoring UI and the public
   * Listing Detail page. Step M2A: reuses `ListingService#getListing`'s
   * exact visibility rule, same pattern/rationale as
   * `RestaurantMenuService#getMenusForListing`'s own doc comment.
   */
  async getOpeningHours(principal, listingId) {
    await this.#listingService.getListingForContentRead(principal, listingId);
    return this.#openingHoursRepository.findByListingId(listingId);
  }

  /**
   * The listing's authored weekly hours with no visibility check — for the
   * booking path only (a restaurant reservation must fall inside them,
   * `AvailabilityService#reserveCapacity`), which has already resolved a
   * bookable listing.
   */
  async findWeeklyHoursSystemInternal(listingId, connection) {
    return this.#openingHoursRepository.findByListingId(listingId, connection);
  }

  async replaceOpeningHours(principal, listingId, days) {
    const listing = await this.#getListingOrThrow(listingId);
    await this.#assertOwnerOrPermission(principal, listing.partnerId);
    this.#listingService.assertNotUnderReview(listing);
    return this.#openingHoursRepository.replaceForListing(
      listingId,
      days,
      principal.userId,
    );
  }
}

export default OpeningHoursService;
