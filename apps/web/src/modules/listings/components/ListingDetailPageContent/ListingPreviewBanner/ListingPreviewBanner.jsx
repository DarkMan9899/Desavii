/**
 * ListingPreviewBanner — Phase A1's private preview. Listing Detail is
 * itself the preview: the server already shows a non-public listing only
 * to its owner, an assigned manager or staff (`ListingService#getListing`,
 * 404 for everyone else), and the page is `noindex` until PUBLISHED
 * (`useListingDetailSeo`). This banner makes that state explicit, so a
 * partner never mistakes the preview for the live page.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import ListingStatusBadge from '../../ListingStatusBadge/ListingStatusBadge.jsx';
import styles from './ListingPreviewBanner.module.scss';

/** True for any listing state the public cannot see. */
export function isListingPreview(listing) {
  return Boolean(listing?.status) && listing.status !== 'PUBLISHED';
}

export default function ListingPreviewBanner({ status }) {
  const { t } = useTranslation();
  return (
    <Alert variant="info" title={t('pages.listingDetail.preview.title')}>
      <p className={styles.text}>
        {t('pages.listingDetail.preview.description')}
      </p>
      <p className={styles.status}>
        <span>{t('pages.listingDetail.preview.statusLabel')}</span>
        <ListingStatusBadge status={status} />
      </p>
    </Alert>
  );
}

ListingPreviewBanner.propTypes = {
  status: PropTypes.string.isRequired,
};
