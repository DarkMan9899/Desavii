/**
 * `useDownloadAttachmentMutation` — fetches a private attachment with the
 * session's credentials and hands it to the browser as a download. A plain
 * link cannot do this: it carries no credentials (Phase 1.7, TD-077).
 */

import { useMutation } from '@tanstack/react-query';
import { getMessageAttachment } from '../../../api/messaging.js';
import { saveBlob } from '../utils/saveBlob.js';

export function useDownloadAttachmentMutation(conversationId) {
  return useMutation({
    mutationFn: async (attachment) => {
      const blob = await getMessageAttachment(conversationId, attachment.id);
      const extension = attachment.mime_type.split('/')[1];
      saveBlob(blob, `attachment-${attachment.id}.${extension}`);
    },
  });
}

export default useDownloadAttachmentMutation;
