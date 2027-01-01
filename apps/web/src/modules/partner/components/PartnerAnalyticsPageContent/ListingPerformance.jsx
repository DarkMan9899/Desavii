/** The company's listings side by side; each opens its own analytics. */

import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import FilterSelect from '../../../../components/workspace/FilterSelect.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import RecordTable from '../../../../components/workspace/RecordTable.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import {
  DEFAULT_LISTINGS_SORT,
  LISTINGS_SORT_VALUES,
  formatCount,
  formatPercent,
  usePartnerAnalyticsListingsQuery,
} from '../../../partnerAnalytics/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';

const PREFIX = 'partner.analytics.listings';
// Field of the row, name of its column, and how it is written.
const FIGURES = [
  ['views', 'views', formatCount],
  ['exact_unique_visitors', 'uniqueVisitors', formatCount],
  ['impressions', 'impressions', formatCount],
  ['booking_requests', 'bookingRequests', formatCount],
  ['search_ctr', 'searchCtr', formatPercent],
  ['promotion_clicks', 'promotionClicks', formatCount],
  ['net_saves', 'currentSaves', formatCount],
];

export default function ListingPerformance({ partnerId, rangeDays }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const partnerHref = usePartnerHref();
  const [sort, setSort] = useState(DEFAULT_LISTINGS_SORT);
  const query = usePartnerAnalyticsListingsQuery({
    partnerId,
    rangeDays,
    sort,
  });
  const rows = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );

  const columns = [
    {
      key: 'title',
      header: t(`${PREFIX}.columns.listing`),
      render: (row) => (
        <TextLink
          href={partnerHref(`analytics/listings/${row.listing_id}`, {
            range: rangeDays,
          })}
        >
          {row.title ||
            t('workspace.common.recordNumber', { id: row.listing_id })}
        </TextLink>
      ),
    },
    ...FIGURES.map(([field, name, write]) => ({
      key: field,
      header: t(`${PREFIX}.columns.${name}`),
      align: 'right',
      render: (row) => write(row[field], locale),
    })),
  ];

  return (
    <Panel
      title={t(`${PREFIX}.heading`)}
      actions={
        <FilterSelect
          label={t(`${PREFIX}.sortLabel`)}
          options={LISTINGS_SORT_VALUES.map((value) => ({
            value,
            label: t(`${PREFIX}.sort.${value}`),
          }))}
          value={sort}
          onChange={setSort}
        />
      }
      isFlush
    >
      <RecordTable
        caption={t(`${PREFIX}.heading`)}
        columns={columns}
        rows={rows}
        rowKey="listing_id"
        query={query}
        emptyTitle={t(`${PREFIX}.emptyTitle`)}
        emptyDescription={t(`${PREFIX}.emptyDescription`)}
        isFramed={false}
      />
    </Panel>
  );
}

ListingPerformance.propTypes = {
  partnerId: PropTypes.number.isRequired,
  rangeDays: PropTypes.number.isRequired,
};
