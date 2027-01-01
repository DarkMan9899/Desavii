import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import renderPartnerPage, {
  COMPANY_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import * as analyticsApi from '../../../partnerAnalytics/api/partnerAnalytics.js';
import PartnerPromotionsPageContent from './PartnerPromotionsPageContent.jsx';

vi.mock('../../../partnerAnalytics/api/partnerAnalytics.js');

const texts = hy.partner.analytics.promotions;
const PROMOTION = {
  promotion_id: 11,
  title: 'Ararat Hotel',
  placement: 'CATEGORY_TOP',
  status: 'ACTIVE',
  start_date: '2026-08-01',
  end_date: '2026-08-31',
  impressions: 1000,
  clicks: 25,
  ctr: 0.025,
};

function open(promotions, search = '') {
  analyticsApi.listPartnerAnalyticsPromotions.mockResolvedValue({
    data: promotions,
    meta: {},
  });
  renderPartnerPage(<PartnerPromotionsPageContent />, {
    path: '/promotions',
    url: `/promotions${search}`,
  });
}

describe('PartnerPromotionsPageContent', () => {
  beforeEach(() => vi.resetAllMocks());

  test('shows where a promotion runs and how it did, and opens its analytics', async () => {
    open([PROMOTION], '?range=7');
    const row = within((await screen.findByText('Ararat Hotel')).closest('tr'));
    expect(row.getByRole('link')).toHaveAttribute(
      'href',
      '/hy/partner/analytics/promotions/11?range=7',
    );
    expect(row.getByText(texts.placement.CATEGORY_TOP)).toBeInTheDocument();
    expect(row.getByText(texts.status.ACTIVE)).toBeInTheDocument();
    expect(row.getByText('2,5%')).toBeInTheDocument();
    expect(
      analyticsApi.listPartnerAnalyticsPromotions.mock.lastCall[0],
    ).toMatchObject({ partnerId: COMPANY_ID, range: 7 });
  });

  test('a promotion whose listing is gone keeps its place', async () => {
    open([{ ...PROMOTION, title: null, ctr: null }]);
    const row = within(
      (await screen.findByText(texts.unavailableListing)).closest('tr'),
    );
    expect(row.getByText('—')).toBeInTheDocument();
  });

  test('a company without promotions is told so', async () => {
    open([]);
    expect(await screen.findByText(texts.emptyTitle)).toBeInTheDocument();
  });
});
