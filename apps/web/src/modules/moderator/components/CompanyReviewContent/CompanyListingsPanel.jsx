/** The latest listings of a company, with the way to all of them. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import Panel from '../../../../components/workspace/Panel.jsx';
import RecordRows from '../../../../components/workspace/RecordRows.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { RecordLink, useAdminListingsQuery } from '../../../admin/index.js';
import useModeratorHref from '../../hooks/useModeratorHref.js';

const SHOWN = 5;

export default function CompanyListingsPanel({ partnerId }) {
  const { t } = useTranslation();
  const href = useModeratorHref();
  const query = useAdminListingsQuery({ partnerId, limit: SHOWN });
  const listings = query.data?.pages[0].results ?? [];

  return (
    <Panel
      title={t('admin.partners.table.listings')}
      actions={
        listings.length > 0 && (
          <TextLink href={href('listings', { status: '', partnerId })}>
            {t('moderator.company.allListings')}
          </TextLink>
        )
      }
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={query.refetch}
      emptyText={
        listings.length === 0 ? t('moderator.company.noListings') : undefined
      }
    >
      <RecordRows
        rows={listings.map((listing) => ({
          key: listing.id,
          name: (
            <RecordLink kind="listing" id={listing.id}>
              {listing.title || t('admin.listingModeration.untitled')}
            </RecordLink>
          ),
          detail: <StatusBadge kind="listing" status={listing.status} />,
        }))}
      />
    </Panel>
  );
}

CompanyListingsPanel.propTypes = { partnerId: PropTypes.number.isRequired };
