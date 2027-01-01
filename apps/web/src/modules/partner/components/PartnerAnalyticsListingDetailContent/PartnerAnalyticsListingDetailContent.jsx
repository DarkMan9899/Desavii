/**
 * PartnerAnalyticsListingDetailContent —
 * `/:locale/partner/analytics/listings/:listingId`. How one listing of the
 * company performed over the chosen days.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import MetricGrid from '../../../../components/workspace/MetricGrid.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import RecordRows from '../../../../components/workspace/RecordRows.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import {
  useAnalyticsRangeParam,
  usePartnerAnalyticsListingDetailQuery,
} from '../../../partnerAnalytics/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import AnalyticsRange from '../analytics/AnalyticsRange.jsx';
import TrendPanel from '../analytics/TrendPanel.jsx';
import {
  analyticsFigures,
  listingSeries,
} from '../analytics/analyticsFigures.js';
import PartnerPage from '../shared/PartnerPage.jsx';

const PREFIX = 'partner.analytics';
const HEADLINES = [
  ['views', 'kpi.views'],
  ['exact_unique_visitors', 'kpi.uniqueVisitors'],
  ['impressions', 'kpi.impressions'],
  ['net_saves', 'kpi.currentSaves'],
  ['booking_starts', 'kpi.bookingStarts'],
  ['booking_requests', 'kpi.bookingRequests'],
  ['confirmed_bookings', 'kpi.confirmedBookings'],
  ['view_to_request_conversion', 'kpi.viewToRequestConversion'],
];
const SEARCH_AND_PROMOTION = [
  ['search_ctr', 'searchAndPromotion.searchCtr'],
  ['promotion_ctr', 'searchAndPromotion.promotionCtr'],
];

export default function PartnerAnalyticsListingDetailContent() {
  const { t } = useTranslation();
  const { locale, listingId } = useParams();
  const { formatDay } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const { activePartnerId } = usePartnerContext();
  const [range, setRange] = useAnalyticsRangeParam();
  const query = usePartnerAnalyticsListingDetailQuery({
    partnerId: activePartnerId,
    listingId: Number(listingId),
    rangeDays: range,
  });
  const detail = query.data;

  return (
    <PartnerPage
      title={detail?.title ?? t(`${PREFIX}.listingDetail.heading`)}
      description={
        detail &&
        t(`${PREFIX}.rangeLabel`, {
          from: formatDay(detail.from_day),
          to: formatDay(detail.to_day),
        })
      }
      trail={[{ label: t(`${PREFIX}.heading`), path: 'analytics' }]}
      actions={<AnalyticsRange value={range} onChange={setRange} />}
    >
      {detail ? (
        <>
          <MetricGrid
            metrics={analyticsFigures(t, locale, detail, HEADLINES).map(
              (figure) =>
                figure.id === 'net_saves'
                  ? { ...figure, detail: t(`${PREFIX}.savesNow`) }
                  : figure,
            )}
          />
          <TrendPanel daily={detail.daily} series={listingSeries(t)} />
          <Panel
            title={t(`${PREFIX}.searchAndPromotion.heading`)}
            actions={
              <TextLink href={partnerHref(`listings/${listingId}`)}>
                {t(`${PREFIX}.openListing`)}
              </TextLink>
            }
          >
            <RecordRows
              rows={analyticsFigures(
                t,
                locale,
                detail,
                SEARCH_AND_PROMOTION,
              ).map(({ id, label, value }) => ({
                key: id,
                name: label,
                detail: value,
              }))}
            />
          </Panel>
        </>
      ) : (
        <DetailState
          query={query}
          errorTitle={t(`${PREFIX}.listingDetail.errorTitle`)}
        />
      )}
    </PartnerPage>
  );
}
