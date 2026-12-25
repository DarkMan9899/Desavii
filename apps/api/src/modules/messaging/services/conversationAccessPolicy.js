/**
 * ConversationAccessPolicy — who may START a conversation with whom
 * (Phase 1.7, owner decision "Relationship list"), and which conversations a
 * participant has since LOST (TD-077): someone who joined as company staff or
 * platform support keeps access only while they still are.
 *
 * A conversation may only be opened along a real relationship:
 *  1. `booking` context — the requester must be able to see the booking
 *     (its customer, that company's staff, or `booking.view_all`); the
 *     other participants may only be that booking's customer or that
 *     company's staff. An unrelated booking is reported as not found,
 *     exactly like `GET /bookings/:id`, so its existence never leaks.
 *  2. no context — staff of the same company with each other.
 *  3. platform support (holders of `messaging.view_all`: Admin, Super
 *     Admin, Support) — with any user, in any context they can see.
 *  4. `listing` context — a customer asking a company about a publicly
 *     visible listing; when no recipient is named the server chooses the
 *     company's owner, otherwise every recipient must be that company's
 *     staff.
 * Anything else is refused. Company roles come from the central
 * `partnerAuthorization` resolver (D24), never from the client.
 */

import {
  AuthenticationError,
  AuthorizationError,
} from '../../../errors/AppError.js';
import {
  listCompanyIds,
  resolveCompanyRole,
} from '../../partners/authorization/partnerAuthorization.js';
import { CONVERSATION_CONTEXT_TYPES } from '../../../core/domain/conversationContext.js';

/** The permission that marks platform support staff (Admin, Super Admin, Support). */
const PLATFORM_SUPPORT_PERMISSION = 'messaging.view_all';

const NOT_ALLOWED_MESSAGE = 'You cannot start a conversation with this user.';

export class ConversationAccessPolicy {
  #bookingService;

  #listingService;

  #partnerService;

  #userService;

  #permissionResolver;

  #conversationRepository;

  constructor({
    bookingService,
    listingService,
    partnerService,
    userService,
    permissionResolver,
    conversationRepository,
  }) {
    this.#bookingService = bookingService;
    this.#listingService = listingService;
    this.#partnerService = partnerService;
    this.#userService = userService;
    this.#permissionResolver = permissionResolver;
    this.#conversationRepository = conversationRepository;
  }

  /**
   * Conversations the principal is a participant of but may no longer open,
   * judged on their live roles and memberships.
   *
   * @param {{userId: number, roles: string[]}} principal
   * @param {number|null} [conversationId] - check this conversation only.
   * @returns {Promise<number[]>}
   */
  async listLostConversationIds(principal, conversationId = null) {
    if (await this.#isPlatformSupport(principal)) return [];
    return this.#conversationRepository.listLostConversationIds({
      userId: principal.userId,
      activeCompanyIds: await listCompanyIds(principal),
      conversationId,
    });
  }

  /**
   * The given participants who may still open the conversation.
   *
   * @param {number} conversationId
   * @param {number[]} userIds
   * @returns {Promise<number[]>}
   */
  async filterCurrentParticipants(conversationId, userIds) {
    const lost = await Promise.all(
      userIds.map(async (userId) =>
        this.listLostConversationIds(
          await this.#principalFor(userId),
          conversationId,
        ),
      ),
    );
    return userIds.filter((userId, index) => lost[index].length === 0);
  }

  /**
   * The given participants who are platform support at this moment.
   *
   * @param {number[]} userIds
   * @returns {Promise<number[]>}
   */
  async listPlatformSupport(userIds) {
    const decisions = await Promise.all(
      userIds.map(async (userId) =>
        this.#isPlatformSupport(await this.#principalFor(userId)),
      ),
    );
    return userIds.filter((userId, index) => decisions[index]);
  }

  async #isPlatformSupport(principal) {
    return this.#permissionResolver.hasPermission(
      principal.roles,
      PLATFORM_SUPPORT_PERMISSION,
    );
  }

  /**
   * Resolves the participants a new conversation may include, or throws.
   *
   * @param {{userId: number, roles: string[]}} principal
   * @param {{participantUserIds?: number[], contextType?: string|null, contextId?: number|null}} request
   * @returns {Promise<number[]>} the OTHER participants (requester excluded).
   */
  async resolveParticipants(
    principal,
    { participantUserIds = [], contextType = null, contextId = null },
  ) {
    if (!principal) throw new AuthenticationError();
    const requested = [...new Set(participantUserIds)].filter(
      (userId) => userId !== principal.userId,
    );
    const isPlatformSupport = await this.#isPlatformSupport(principal);

    if (contextType === CONVERSATION_CONTEXT_TYPES.BOOKING) {
      return this.#bookingParticipants(
        principal,
        contextId,
        requested,
        isPlatformSupport,
      );
    }
    if (contextType === CONVERSATION_CONTEXT_TYPES.LISTING) {
      return this.#listingParticipants(contextId, requested, isPlatformSupport);
    }
    return this.#directParticipants(principal, requested, isPlatformSupport);
  }

  async #bookingParticipants(
    principal,
    bookingId,
    requested,
    isPlatformSupport,
  ) {
    const booking = await this.#bookingService.getBooking(principal, bookingId);
    if (!isPlatformSupport) {
      await this.#assertEach(
        requested,
        async (userId) =>
          userId === booking.customerUserId ||
          (await this.#companyRoleOf(userId, booking.partnerId)) !== null,
      );
    }
    return requested;
  }

  async #listingParticipants(listingId, requested, isPlatformSupport) {
    // `null` principal: only a publicly visible listing can be asked about.
    const listing = await this.#listingService.getListing(null, listingId);
    if (requested.length === 0) {
      return [await this.#partnerService.getOwnerUserId(listing.partnerId)];
    }
    if (!isPlatformSupport) {
      await this.#assertEach(
        requested,
        async (userId) =>
          (await this.#companyRoleOf(userId, listing.partnerId)) !== null,
      );
    }
    return requested;
  }

  async #directParticipants(principal, requested, isPlatformSupport) {
    if (isPlatformSupport) return requested;
    const requesterCompanyIds = await listCompanyIds(principal);
    await this.#assertEach(requested, async (userId) => {
      const theirCompanyIds = await listCompanyIds(
        await this.#principalFor(userId),
      );
      return theirCompanyIds.some((id) => requesterCompanyIds.includes(id));
    });
    return requested;
  }

  async #principalFor(userId) {
    return { userId, roles: await this.#userService.getRoleCodes(userId) };
  }

  async #companyRoleOf(userId, partnerId) {
    return resolveCompanyRole(await this.#principalFor(userId), partnerId);
  }

  async #assertEach(userIds, isAllowed) {
    const decisions = await Promise.all(userIds.map(isAllowed));
    if (decisions.some((allowed) => !allowed)) {
      throw new AuthorizationError(NOT_ALLOWED_MESSAGE);
    }
  }
}

export default ConversationAccessPolicy;
