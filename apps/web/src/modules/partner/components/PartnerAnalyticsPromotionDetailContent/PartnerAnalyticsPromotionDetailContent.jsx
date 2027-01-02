/**
 * PartnerAnalyticsPromotionDetailContent —
 * `/:locale/partner/analytics/promotions/:promotionId`. How often one
 * promotion was shown and clicked over the chosen days.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import MetricGrid from '../../../../components/workspace/MetricGrid.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import {
  formatCount,
  formatPercent,
  useAnalyticsRangeParam,
  usePartnerAnalyticsPromotionDetailQuery,
} from '../../../partnerAnalytics/index.js';
import AnalyticsRange from '../analytics/AnalyticsRange.jsx';
import TrendPanel from '../analytics/TrendPanel.jsx';
import PartnerPage from '../shared/PartnerPage.jsx';

const PREFIX = 'partner.analytics';
const SERIES = ['impressions', 'clicks'];

export default function PartnerAnalyticsPromotionDetailContent() {
  const { t } = useTranslation();
  const { locale, promotionId } = useParams();
  const { formatDay } = useWorkspaceFormat();
  const { activePartnerId } = usePartnerContext();
  const [range, setRange] = useAnalyticsRangeParam();
  const query = usePartnerAnalyticsPromotionDetailQuery({
    partnerId: activePartnerId,
    promotionId: Number(promotionId),
    rangeDays: range,
  });
  const detail = query.data;
  const text = (key) => t(`${PREFIX}.promotionDetail.${key}`);

  return (
    <PartnerPage
      title={text('heading')}
      description={
        detail &&
        t(`${PREFIX}.rangeLabel`, {
          from: formatDay(detail.from_day),
          to: formatDay(detail.to_day),
        })
      }
      trail={[{ label: t('partner.promotions.heading'), path: 'promotions' }]}
      actions={<AnalyticsRange value={range} onChange={setRange} />}
    >
      {detail ? (
        <>
          <MetricGrid
            metrics={[
              ...SERIES.map((id) => ({
                id,
                label: text(id),
                value: formatCount(detail[id], locale),
              })),
              {
                id: 'ctr',
                label: text('ctr'),
                value: formatPercent(detail.ctr, locale),
              },
            ]}
          />
          <TrendPanel
            daily={detail.daily}
            series={SERIES.map((id) => ({
              id,
              label: text(`chartSeries.${id}`),
            }))}
          />
        </>
      ) : (
        <DetailState query={query} errorTitle={text('errorTitle')} />
      )}
    </PartnerPage>
  );
}
