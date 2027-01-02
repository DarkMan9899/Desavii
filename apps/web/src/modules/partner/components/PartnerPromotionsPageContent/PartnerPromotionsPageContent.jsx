/**
 * PartnerPromotionsPageContent — `/:locale/partner/promotions`. The
 * company's promoted listings: where and when each is shown, its status,
 * and how often it was seen and clicked over the chosen days. Promotions
 * are arranged with Desavii, so nothing is changed here.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import RecordTable from '../../../../components/workspace/RecordTable.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import {
  formatCount,
  formatPercent,
  useAnalyticsRangeParam,
  usePartnerAnalyticsPromotionsQuery,
} from '../../../partnerAnalytics/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import AnalyticsRange from '../analytics/AnalyticsRange.jsx';
import PartnerPage from '../shared/PartnerPage.jsx';

const PREFIX = 'partner.promotions';
const TABLE = 'partner.analytics.promotions';

export default function PartnerPromotionsPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatDay } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const { activePartnerId } = usePartnerContext();
  const [range, setRange] = useAnalyticsRangeParam();
  const query = usePartnerAnalyticsPromotionsQuery({
    partnerId: activePartnerId,
    rangeDays: range,
  });
  const promotions = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );

  const columns = [
    {
      key: 'title',
      header: t(`${TABLE}.columns.promotion`),
      render: (row) => (
        <TextLink
          href={partnerHref(`analytics/promotions/${row.promotion_id}`, {
            range,
          })}
        >
          {row.title || t(`${TABLE}.unavailableListing`)}
        </TextLink>
      ),
    },
    {
      key: 'placement',
      header: t(`${TABLE}.columns.placement`),
      render: (row) =>
        t(`${TABLE}.placement.${row.placement}`, {
          defaultValue: row.placement,
        }),
    },
    {
      key: 'dates',
      header: t(`${PREFIX}.dates`),
      render: (row) =>
        `${formatDay(row.start_date)} – ${formatDay(row.end_date)}`,
    },
    {
      key: 'status',
      header: t(`${TABLE}.columns.status`),
      render: (row) => <StatusBadge kind="promotion" status={row.status} />,
    },
    {
      key: 'impressions',
      header: t(`${TABLE}.columns.impressions`),
      align: 'right',
      render: (row) => formatCount(row.impressions, locale),
    },
    {
      key: 'clicks',
      header: t(`${TABLE}.columns.clicks`),
      align: 'right',
      render: (row) => formatCount(row.clicks, locale),
    },
    {
      key: 'ctr',
      header: t(`${TABLE}.columns.ctr`),
      align: 'right',
      render: (row) => formatPercent(row.ctr, locale),
    },
  ];

  return (
    <PartnerPage
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`)}
      actions={<AnalyticsRange value={range} onChange={setRange} />}
    >
      <RecordTable
        caption={t(`${PREFIX}.heading`)}
        columns={columns}
        rows={promotions}
        rowKey="promotion_id"
        query={query}
        emptyTitle={t(`${TABLE}.emptyTitle`)}
        emptyDescription={t(`${TABLE}.emptyDescription`)}
      />
    </PartnerPage>
  );
}
