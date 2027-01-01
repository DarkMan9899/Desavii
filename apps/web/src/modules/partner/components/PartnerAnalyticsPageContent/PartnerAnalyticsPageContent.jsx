/**
 * PartnerAnalyticsPageContent — `/:locale/partner/analytics`. How the
 * company's listings and its public page performed over the chosen days,
 * and each listing next to the others. Counted by the analytics API; the
 * range is part of the address.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import MetricGrid from '../../../../components/workspace/MetricGrid.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import PanelPair from '../../../../components/workspace/PanelPair.jsx';
import RecordRows from '../../../../components/workspace/RecordRows.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import {
  useAnalyticsRangeParam,
  usePartnerAnalyticsOverviewQuery,
} from '../../../partnerAnalytics/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import AnalyticsRange from '../analytics/AnalyticsRange.jsx';
import TrendPanel from '../analytics/TrendPanel.jsx';
import {
  analyticsFigures,
  listingSeries,
} from '../analytics/analyticsFigures.js';
import PartnerPage from '../shared/PartnerPage.jsx';
import ListingPerformance from './ListingPerformance.jsx';

const PREFIX = 'partner.analytics';
const HEADLINES = [
  ['listing_views', 'kpi.views'],
  ['exact_unique_visitors', 'kpi.uniqueVisitors'],
  ['listing_impressions', 'kpi.impressions'],
  ['net_saves', 'kpi.currentSaves'],
  ['contact_clicks', 'kpi.contactClicks'],
  ['booking_requests', 'kpi.bookingRequests'],
  ['confirmed_bookings', 'kpi.confirmedBookings'],
  ['view_to_request_conversion', 'kpi.viewToRequestConversion'],
];
const SEARCH_AND_PROMOTION = [
  ['search_ctr', 'searchAndPromotion.searchCtr'],
  ['promotion_impressions', 'searchAndPromotion.promotionImpressions'],
  ['promotion_clicks', 'searchAndPromotion.promotionClicks'],
  ['promotion_ctr', 'searchAndPromotion.promotionCtr'],
];
const COMPANY_PAGE = [
  ['company_profile_views', 'company.profileViews'],
  ['company_listing_clicks', 'company.listingClicks'],
];

const toRow = ({ id, label, value }) => ({
  key: id,
  name: label,
  detail: value,
});

export default function PartnerAnalyticsPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatDay } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const { activePartnerId } = usePartnerContext();
  const [range, setRange] = useAnalyticsRangeParam();
  const query = usePartnerAnalyticsOverviewQuery({
    partnerId: activePartnerId,
    rangeDays: range,
  });
  const overview = query.data;
  const figures = (fields) => analyticsFigures(t, locale, overview, fields);

  return (
    <PartnerPage
      title={t(`${PREFIX}.heading`)}
      description={
        overview
          ? t(`${PREFIX}.rangeLabel`, {
              from: formatDay(overview.from_day),
              to: formatDay(overview.to_day),
            })
          : t(`${PREFIX}.description`)
      }
      actions={<AnalyticsRange value={range} onChange={setRange} />}
    >
      {overview ? (
        <>
          <MetricGrid
            metrics={figures(HEADLINES).map((figure) =>
              figure.id === 'net_saves'
                ? { ...figure, detail: t(`${PREFIX}.savesNow`) }
                : figure,
            )}
          />
          <TrendPanel daily={overview.daily} series={listingSeries(t)} />
          <PanelPair>
            <Panel
              title={t(`${PREFIX}.searchAndPromotion.heading`)}
              actions={
                <TextLink href={partnerHref('promotions')}>
                  {t(`${PREFIX}.openPromotions`)}
                </TextLink>
              }
            >
              <RecordRows rows={figures(SEARCH_AND_PROMOTION).map(toRow)} />
            </Panel>
            <Panel
              title={t(`${PREFIX}.company.heading`)}
              description={t(`${PREFIX}.company.note`)}
            >
              <RecordRows rows={figures(COMPANY_PAGE).map(toRow)} />
            </Panel>
          </PanelPair>
        </>
      ) : (
        <DetailState query={query} errorTitle={t(`${PREFIX}.error.title`)} />
      )}
      {/* Requested together with the totals, shown after them: the totals would push it down. */}
      <div hidden={query.isPending}>
        <ListingPerformance partnerId={activePartnerId} rangeDays={range} />
      </div>
    </PartnerPage>
  );
}
