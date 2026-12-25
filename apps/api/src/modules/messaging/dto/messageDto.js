/**
 * Messaging module response DTOs — message shape
 * (BACKEND_ARCHITECTURE.md Ch.9).
 */

/** Images shipped with the web app (demo conversations) — not uploads. */
const WEB_ASSET_PREFIX = '/assets/';

/**
 * Phase 1.7 (TD-077): where an upload is stored is never disclosed. `url` is
 * the endpoint that authorizes each download, and `requires_auth` tells the
 * client it must send its credentials there (a plain `<img src>` cannot).
 */
export function toAttachmentResponse(attachment, conversationId) {
  const isWebAsset = attachment.url.startsWith(WEB_ASSET_PREFIX);
  return {
    id: attachment.id,
    url: isWebAsset
      ? attachment.url
      : `/api/v1/messaging/conversations/${conversationId}/attachments/${attachment.id}`,
    requires_auth: !isWebAsset,
    mime_type: attachment.mimeType,
    media_type: attachment.mediaTypeCode,
    file_size_bytes: attachment.fileSizeBytes,
  };
}

export function toReactionResponse(reaction) {
  return {
    user_id: reaction.userId,
    reaction_code: reaction.reactionCode,
    created_at: reaction.createdAt,
  };
}

export function toMessageResponse(message) {
  return {
    id: message.id,
    conversation_id: message.conversationId,
    sender_user_id: message.senderUserId,
    body: message.body,
    is_edited: message.isEdited,
    edited_at: message.editedAt,
    created_at: message.createdAt,
    attachments: (message.attachments ?? []).map((attachment) =>
      toAttachmentResponse(attachment, message.conversationId),
    ),
    reactions: (message.reactions ?? []).map(toReactionResponse),
  };
}

export function toReactionToggleResponse({ added, reactions }) {
  return {
    added,
    reactions: reactions.map(toReactionResponse),
  };
}
