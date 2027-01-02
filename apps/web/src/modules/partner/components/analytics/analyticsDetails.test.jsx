import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import renderPartnerPage, {
  COMPANY_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import * as analyticsApi from '../../../partnerAnalytics/api/partnerAnalytics.js';
import PartnerAnalyticsListingDetailContent from '../PartnerAnalyticsListingDetailContent/PartnerAnalyticsListingDetailContent.jsx';
import PartnerAnalyticsPromotionDetailContent from '../PartnerAnalyticsPromotionDetailContent/PartnerAnalyticsPromotionDetailContent.jsx';

vi.mock('../../../partnerAnalytics/api/partnerAnalytics.js');

const texts = hy.partner.analytics;
const DAYS = { from_day: '2026-08-01', to_day: '2026-08-07', daily: [] };

const openListing = () =>
  renderPartnerPage(<PartnerAnalyticsListingDetailContent />, {
    path: '/analytics/listings/:listingId',
    url: '/analytics/listings/12?range=7',
  });
const openPromotion = () =>
  renderPartnerPage(<PartnerAnalyticsPromotionDetailContent />, {
    path: '/analytics/promotions/:promotionId',
    url: '/analytics/promotions/11?range=7',
  });
const figure = async (label) =>
  (await screen.findByText(label, { selector: 'li span' })).closest('li');

describe('the analytics of one listing', () => {
  beforeEach(() => vi.resetAllMocks());

  test('are asked for this company, listing and period', async () => {
    analyticsApi.getPartnerAnalyticsListingDetail.mockResolvedValue({
      data: {
        ...DAYS,
        title: 'Ararat Hotel',
        views: 40,
        exact_unique_visitors: 31,
        net_saves: 2,
        view_to_request_conversion: null,
      },
    });
    openListing();
    expect(
      await screen.findByRole('heading', { name: 'Ararat Hotel' }),
    ).toBeInTheDocument();
    expect(await figure(texts.kpi.uniqueVisitors)).toHaveTextContent('31');
    expect(await figure(texts.kpi.currentSaves)).toHaveTextContent(
      texts.savesNow,
    );
    // A rate of nothing is not zero.
    expect(await figure(texts.kpi.viewToRequestConversion)).toHaveTextContent(
      '—',
    );
    expect(
      screen.getByRole('link', { name: texts.openListing }),
    ).toHaveAttribute('href', '/hy/partner/listings/12');
    expect(
      analyticsApi.getPartnerAnalyticsListingDetail,
    ).toHaveBeenLastCalledWith({
      partnerId: COMPANY_ID,
      listingId: 12,
      range: 7,
    });
  });

  test('of another company are not found', async () => {
    analyticsApi.getPartnerAnalyticsListingDetail.mockRejectedValue({
      status: 404,
    });
    openListing();
    expect(
      await screen.findByText(hy.workspace.common.notFound.title),
    ).toBeInTheDocument();
  });
});

describe('the analytics of one promotion', () => {
  beforeEach(() => vi.resetAllMocks());

  test('are asked for this company, promotion and period', async () => {
    analyticsApi.getPartnerAnalyticsPromotionDetail.mockResolvedValue({
      data: { ...DAYS, impressions: 1000, clicks: 25, ctr: 0.025 },
    });
    openPromotion();
    expect(await figure(texts.promotionDetail.ctr)).toHaveTextContent('2,5%');
    expect(
      analyticsApi.getPartnerAnalyticsPromotionDetail,
    ).toHaveBeenLastCalledWith({
      partnerId: COMPANY_ID,
      promotionId: 11,
      range: 7,
    });
  });

  test('that could not be loaded say so', async () => {
    analyticsApi.getPartnerAnalyticsPromotionDetail.mockRejectedValue({
      status: 500,
    });
    openPromotion();
    expect(
      await screen.findByText(texts.promotionDetail.errorTitle),
    ).toBeInTheDocument();
  });
});
