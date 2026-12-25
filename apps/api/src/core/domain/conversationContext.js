/**
 * Conversation contexts (Phase 1.7) — the only relationships a
 * conversation may be anchored to besides "same company" and platform
 * support (see `modules/messaging/services/conversationAccessPolicy.js`).
 * Shared by the request validator and the access policy, the same way
 * `listingCatalog.js`'s `OFFERING_TYPES` is.
 */
export const CONVERSATION_CONTEXT_TYPES = Object.freeze({
  BOOKING: 'booking',
  LISTING: 'listing',
});

/**
 * Audit action recorded when someone takes part in a conversation as
 * platform support; its `afterSnapshot.platformSupportUserIds` names them.
 * Read back when their support permission is withdrawn (TD-077).
 */
export const SUPPORT_JOINED_ACTION = 'conversation.support_joined';

export default CONVERSATION_CONTEXT_TYPES;
