/**
 * MessageAttachment — one file inside a `MessageBubble`: an image as a
 * thumbnail that opens full size, anything else as a file chip.
 *
 * Uploaded files are private (Phase 1.7, TD-077). Their endpoint checks the
 * reader on every request, so the file is fetched with the session's
 * credentials and shown from memory; `requires_auth: false` marks an image
 * shipped with the site itself, which is linked directly.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Paperclip } from 'lucide-react';
import { Icon } from '@desavii/ui/components/primitives';
import { Skeleton } from '@desavii/ui/components/feedback-overlays';
import { useAttachmentQuery } from '../../queries/useAttachmentQuery.js';
import { useDownloadAttachmentMutation } from '../../mutations/useDownloadAttachmentMutation.js';
import { useObjectUrl } from '../../hooks/useObjectUrl.js';
import styles from './MessageAttachment.module.scss';

const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;

/** Refused or gone: asking again cannot help, so no retry is offered. */
function canRetry(error) {
  return ![HTTP_FORBIDDEN, HTTP_NOT_FOUND].includes(error?.status);
}

function AttachmentError({ error, onRetry }) {
  const { t } = useTranslation();
  return (
    <span className={styles.error} role="status">
      <span>{t('messaging.thread.attachmentUnavailable')}</span>
      {canRetry(error) && (
        <button type="button" className={styles.retry} onClick={onRetry}>
          {t('messaging.thread.errorRetry')}
        </button>
      )}
    </span>
  );
}

function ImageThumbnail({ src }) {
  const { t } = useTranslation();
  return (
    <a href={src} target="_blank" rel="noreferrer">
      <img
        src={src}
        alt={t('messaging.thread.attachmentAlt')}
        className={styles.image}
      />
    </a>
  );
}

function PrivateImage({ conversationId, attachmentId }) {
  const query = useAttachmentQuery(conversationId, attachmentId);
  const objectUrl = useObjectUrl(query.data);

  if (query.isError) {
    return <AttachmentError error={query.error} onRetry={query.refetch} />;
  }
  if (!objectUrl) {
    return <Skeleton variant="rect" className={styles.placeholder} />;
  }
  return <ImageThumbnail src={objectUrl} />;
}

function PrivateFile({ conversationId, attachment }) {
  const { t } = useTranslation();
  const download = useDownloadAttachmentMutation(conversationId);
  const start = () => download.mutate(attachment);

  if (download.isError) {
    return <AttachmentError error={download.error} onRetry={start} />;
  }
  return (
    <button
      type="button"
      className={styles.file}
      onClick={start}
      disabled={download.isPending}
      aria-busy={download.isPending}
      aria-label={`${t('messaging.thread.attachmentDownload')}: ${attachment.media_type}`}
    >
      <Icon icon={Paperclip} size="sm" />
      <span>{attachment.media_type}</span>
    </button>
  );
}

export default function MessageAttachment({ conversationId, attachment }) {
  const isImage = attachment.media_type === 'IMAGE';

  if (attachment.requires_auth) {
    return isImage ? (
      <PrivateImage
        conversationId={conversationId}
        attachmentId={attachment.id}
      />
    ) : (
      <PrivateFile conversationId={conversationId} attachment={attachment} />
    );
  }
  if (isImage) return <ImageThumbnail src={attachment.url} />;
  return (
    <a
      href={attachment.url}
      target="_blank"
      rel="noreferrer"
      className={styles.file}
    >
      <Icon icon={Paperclip} size="sm" />
      <span>{attachment.media_type}</span>
    </a>
  );
}

const attachmentShape = PropTypes.shape({
  id: PropTypes.number.isRequired,
  url: PropTypes.string.isRequired,
  requires_auth: PropTypes.bool,
  mime_type: PropTypes.string,
  media_type: PropTypes.string.isRequired,
});

AttachmentError.propTypes = {
  error: PropTypes.shape({ status: PropTypes.number }).isRequired,
  onRetry: PropTypes.func.isRequired,
};

ImageThumbnail.propTypes = { src: PropTypes.string.isRequired };

PrivateImage.propTypes = {
  conversationId: PropTypes.number.isRequired,
  attachmentId: PropTypes.number.isRequired,
};

PrivateFile.propTypes = {
  conversationId: PropTypes.number.isRequired,
  attachment: attachmentShape.isRequired,
};

MessageAttachment.propTypes = {
  conversationId: PropTypes.number.isRequired,
  attachment: attachmentShape.isRequired,
};
