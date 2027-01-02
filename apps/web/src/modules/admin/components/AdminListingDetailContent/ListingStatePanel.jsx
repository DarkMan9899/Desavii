/**
 * Where a listing stands: its status, the latest moderation decision with
 * its reason, and why it cannot be edited now when that is so.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import DetailList from '../shared/DetailList.jsx';

export default function ListingStatePanel({
  listing,
  categoryName = undefined,
  editLockNote = undefined,
  actions = undefined,
}) {
  const { t } = useTranslation();
  const type = t(`listings.type.${listing.listing_type}`, {
    defaultValue: listing.listing_type,
  });

  return (
    <AdminPanel
      title={t('admin.listingDetail.sections.state')}
      actions={actions}
    >
      <Stack gap="4">
        <DetailList
          items={[
            {
              label: t('admin.listingModeration.table.status'),
              value: (
                <AdminStatusBadge kind="listing" status={listing.status} />
              ),
            },
            {
              label: t('admin.listingModeration.table.moderation'),
              value: (
                <AdminStatusBadge
                  kind="listingModeration"
                  status={listing.moderation_status}
                />
              ),
            },
            {
              label: t('admin.listingDetail.typeLabel'),
              value: categoryName ? `${type} · ${categoryName}` : type,
            },
            {
              label: t('admin.listingDetail.slugLabel'),
              value: listing.slug,
            },
            ...(listing.moderation_notes
              ? [
                  {
                    label: t('admin.listingDetail.moderationNotesLabel'),
                    value: listing.moderation_notes,
                    isWide: true,
                  },
                ]
              : []),
          ]}
        />
        {editLockNote && <Alert variant="info">{editLockNote}</Alert>}
      </Stack>
    </AdminPanel>
  );
}

ListingStatePanel.propTypes = {
  listing: PropTypes.shape({
    listing_type: PropTypes.string.isRequired,
    slug: PropTypes.string.isRequired,
    status: PropTypes.string.isRequired,
    moderation_status: PropTypes.string.isRequired,
    moderation_notes: PropTypes.string,
  }).isRequired,
  categoryName: PropTypes.string,
  editLockNote: PropTypes.string,
  actions: PropTypes.node,
};
