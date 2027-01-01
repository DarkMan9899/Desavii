/** The company's listings, one a row, each opening its own page. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import RecordTable from '../../../../components/workspace/RecordTable.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import useCompanyWorkspace from '../../../../hooks/useCompanyWorkspace.js';
import { ListingLifecycleStatus } from '../../../listings/index.js';
import ListingCell from './ListingCell.jsx';
import ListingRowActions from './ListingRowActions.jsx';
import styles from './ListingsTable.module.scss';

const PREFIX = 'partner.listings';

export default function ListingsTable({
  listings,
  query,
  emptyKey,
  canManage,
}) {
  const { t } = useTranslation();
  const workspace = useCompanyWorkspace();
  const { locale } = useParams();
  const { formatAmount, formatDate } = useWorkspaceFormat();

  const columns = [
    {
      key: 'title',
      header: t('partner.common.listing'),
      render: (listing) => <ListingCell listing={listing} />,
    },
    {
      key: 'status',
      header: t(`${PREFIX}.filters.statusLabel`),
      render: (listing) => (
        <div className={styles.status}>
          <StatusBadge kind="listing" status={listing.status} />
          <ListingLifecycleStatus listing={listing} locale={locale} />
        </div>
      ),
    },
    {
      key: 'price',
      header: t(`${PREFIX}.table.price`),
      align: 'right',
      isNoWrap: true,
      render: (listing) =>
        formatAmount(listing.price_amount, listing.price_currency_code),
    },
    {
      key: 'created',
      header: t(`${PREFIX}.table.created`),
      isNoWrap: true,
      render: (listing) => formatDate(listing.created_at),
    },
    canManage && {
      key: 'actions',
      render: (listing) => <ListingRowActions listing={listing} />,
    },
  ].filter(Boolean);

  return (
    <RecordTable
      caption={t(`${workspace}.listings.heading`)}
      columns={columns}
      rows={listings}
      query={query}
      emptyTitle={t(`${PREFIX}.${emptyKey}.title`)}
      emptyDescription={
        canManage ? t(`${PREFIX}.${emptyKey}.description`) : undefined
      }
    />
  );
}

ListingsTable.propTypes = {
  listings: PropTypes.arrayOf(
    PropTypes.shape({ id: PropTypes.number.isRequired }),
  ).isRequired,
  // What React Query returned for these listings.
  // eslint-disable-next-line react/forbid-prop-types -- validated by RecordTable itself
  query: PropTypes.object.isRequired,
  // No listings at all, or none that match the filters.
  emptyKey: PropTypes.oneOf(['none', 'empty']).isRequired,
  // May this person change the company's listings?
  canManage: PropTypes.bool.isRequired,
};
