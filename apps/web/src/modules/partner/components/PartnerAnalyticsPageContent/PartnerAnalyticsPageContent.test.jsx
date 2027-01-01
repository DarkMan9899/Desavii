import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import renderPartnerPage, {
  address,
  COMPANY_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import * as analyticsApi from '../../../partnerAnalytics/api/partnerAnalytics.js';
import PartnerAnalyticsPageContent from './PartnerAnalyticsPageContent.jsx';

vi.mock('../../../partnerAnalytics/api/partnerAnalytics.js');

const texts = hy.partner.analytics;
const OVERVIEW = {
  from_day: '2026-08-01',
  to_day: '2026-08-30',
  listing_impressions: 500,
  listing_views: 200,
  // Not the sum of the daily visitors (2 + 3): one person came twice.
  exact_unique_visitors: 4,
  net_saves: 8,
  contact_clicks: 6,
  booking_requests: 15,
  confirmed_bookings: 5,
  view_to_request_conversion: 0.075,
  search_ctr: 0.2,
  promotion_impressions: 100,
  promotion_clicks: 10,
  promotion_ctr: null,
  company_profile_views: 40,
  company_listing_clicks: 12,
  daily: [
    {
      day: '2026-08-29',
      impressions: 10,
      views: 5,
      daily_unique_visitors: 2,
      booking_requests: 1,
    },
    {
      day: '2026-08-30',
      impressions: 12,
      views: 6,
      daily_unique_visitors: 3,
      booking_requests: 0,
    },
  ],
};
const ROW = {
  listing_id: 12,
  title: 'Ararat Hotel',
  views: 120,
  exact_unique_visitors: 80,
  impressions: 300,
  booking_requests: 9,
  search_ctr: 0.25,
  promotion_clicks: 0,
  net_saves: 3,
};

const open = (search = '') =>
  renderPartnerPage(<PartnerAnalyticsPageContent />, {
    path: '/analytics',
    url: `/analytics${search}`,
  });
const figure = async (label) =>
  (await screen.findByText(label, { selector: 'li span' })).closest('li');

describe('PartnerAnalyticsPageContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    analyticsApi.getPartnerAnalyticsOverview.mockResolvedValue({
      data: OVERVIEW,
    });
    analyticsApi.listPartnerAnalyticsListings.mockResolvedValue({
      data: [ROW],
      meta: {},
    });
  });

  test('asks for totals and listings together, and shows the totals first', async () => {
    let answer;
    analyticsApi.getPartnerAnalyticsOverview.mockReturnValue(
      new Promise((resolve) => {
        answer = () => resolve({ data: OVERVIEW });
      }),
    );
    open();
    await waitFor(() =>
      expect(analyticsApi.listPartnerAnalyticsListings).toHaveBeenCalled(),
    );
    expect(await screen.findByText('Ararat Hotel')).not.toBeVisible();
    answer();
    await waitFor(() => expect(screen.getByText('Ararat Hotel')).toBeVisible());
  });

  test('shows the visitors the server counted, never a sum of the days', async () => {
    open();
    expect(await figure(texts.kpi.uniqueVisitors)).toHaveTextContent('4');
  });

  test('says that saves are counted now, not over the period', async () => {
    open();
    expect(await figure(texts.kpi.currentSaves)).toHaveTextContent(
      texts.savesNow,
    );
  });

  test('writes rates as percentages, and none where nothing was shown', async () => {
    open();
    expect(await figure(texts.kpi.viewToRequestConversion)).toHaveTextContent(
      '7,5%',
    );
    expect(
      screen.getByText(texts.searchAndPromotion.promotionCtr).closest('li'),
    ).toHaveTextContent('—');
  });

  test('covers the days of its address, and keeps the ones chosen there', async () => {
    const user = userEvent.setup();
    open('?range=7');
    await figure(texts.kpi.views);
    expect(analyticsApi.getPartnerAnalyticsOverview).toHaveBeenLastCalledWith({
      partnerId: COMPANY_ID,
      range: 7,
    });

    await user.click(
      screen.getByRole('button', {
        name: texts.rangeOption.replace('{{count}}', '90'),
      }),
    );
    await waitFor(() =>
      expect(analyticsApi.getPartnerAnalyticsOverview).toHaveBeenLastCalledWith(
        { partnerId: COMPANY_ID, range: 90 },
      ),
    );
    expect(
      analyticsApi.listPartnerAnalyticsListings.mock.lastCall[0],
    ).toMatchObject({ partnerId: COMPANY_ID, range: 90 });
    expect(address()).toBe('/hy/partner/analytics?range=90');
  });

  test('a listing opens its own analytics over the same days', async () => {
    open('?range=7');
    const row = within((await screen.findByText('Ararat Hotel')).closest('tr'));
    expect(row.getByRole('link')).toHaveAttribute(
      'href',
      '/hy/partner/analytics/listings/12?range=7',
    );
    expect(row.getByText('25%')).toBeInTheDocument();
  });

  test('figures that could not be loaded can be asked for again', async () => {
    analyticsApi.getPartnerAnalyticsOverview.mockRejectedValueOnce({
      status: 500,
    });
    const user = userEvent.setup();
    open();
    expect(await screen.findByText(texts.error.title)).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: hy.workspace.common.retry }),
    );
    expect(await figure(texts.kpi.views)).toHaveTextContent('200');
  });
});
