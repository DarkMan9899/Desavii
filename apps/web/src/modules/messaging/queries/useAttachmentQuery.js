/**
 * `useAttachmentQuery` — the bytes of one private attachment, fetched with
 * the session's credentials (Phase 1.7, TD-077). A sent file never changes,
 * so it is loaded once per visit rather than again on every focus.
 */

import { useQuery } from '@tanstack/react-query';
import { getMessageAttachment } from '../../../api/messaging.js';
import messagingKeys from '../constants/queryKeys.js';

export function useAttachmentQuery(conversationId, attachmentId) {
  return useQuery({
    queryKey: messagingKeys.attachment(conversationId, attachmentId),
    queryFn: () => getMessageAttachment(conversationId, attachmentId),
    staleTime: Infinity,
  });
}

export default useAttachmentQuery;
