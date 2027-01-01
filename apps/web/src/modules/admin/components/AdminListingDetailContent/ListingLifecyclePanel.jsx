/**
 * How long a published listing stays up, and renewing it. Only a listing
 * that was given a publication period has a lifecycle.
 */

import { useCallback, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { RenewListingModal, isRenewEligible } from '../../../listings/index.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import AdminPanel from '../shared/AdminPanel.jsx';
import DetailList from '../shared/DetailList.jsx';

export default function ListingLifecyclePanel({ listing }) {
  const { t } = useTranslation();
  const { permissions } = useAuth();
  const { showToast } = useToast();
  const { formatDate } = useAdminFormat();
  const [isRenewing, setIsRenewing] = useState(false);
  const closeDialog = useCallback(() => setIsRenewing(false), []);
  // The right the API asks for when a listing is renewed.
  const canRenew =
    permissions.includes('listing.publish') && isRenewEligible(listing);
  const text = (key) => t(`admin.listingDetail.lifecycle.${key}`);

  return (
    <AdminPanel
      title={t('admin.listingDetail.sections.lifecycle')}
      actions={
        canRenew && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsRenewing(true)}
          >
            {text('renewAction')}
          </Button>
        )
      }
    >
      <DetailList
        items={[
          {
            label: text('publicationPeriodLabel'),
            value: t('partner.listingWizard.publicationPeriod.dayCount', {
              count: listing.publication_period_days,
            }),
          },
          {
            label: text('publishedLabel'),
            value: formatDate(listing.published_at),
          },
          {
            label: text('expiresLabel'),
            value: formatDate(listing.expires_at),
          },
          {
            label: text('renewedLabel'),
            value: formatDate(listing.renewed_at),
          },
          {
            label: text('frozenLabel'),
            value: formatDate(listing.frozen_at),
          },
          {
            label: text('retainedUntilLabel'),
            value: formatDate(listing.purge_after),
          },
        ]}
      />
      {isRenewing && (
        <RenewListingModal
          isOpen
          listing={listing}
          onClose={closeDialog}
          onRenewed={() =>
            showToast(t('partner.listings.renew.success'), {
              variant: 'success',
            })
          }
        />
      )}
    </AdminPanel>
  );
}

ListingLifecyclePanel.propTypes = {
  listing: PropTypes.shape({
    publication_period_days: PropTypes.number,
    published_at: PropTypes.string,
    expires_at: PropTypes.string,
    renewed_at: PropTypes.string,
    frozen_at: PropTypes.string,
    purge_after: PropTypes.string,
  }).isRequired,
};
