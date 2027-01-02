import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import hy from '../../../../../public/locales/hy/common.json';
import renderModeratorPage, {
  COMPANY,
  DECISION,
  LISTING,
  REVIEW,
  pageOf,
} from '../../../../../tests/moderatorFixtures.jsx';
import * as adminApi from '../../../../api/admin.js';
import * as listingsApi from '../../../../api/listings.js';
import * as notificationsApi from '../../../../api/notifications.js';
import * as partnersApi from '../../../../api/partners.js';
import * as reviewsApi from '../../../../api/reviews.js';
import ModeratorDashboardContent from './ModeratorDashboardContent.jsx';

vi.mock('../../../../api/admin.js');
vi.mock('../../../../api/listings.js');
vi.mock('../../../../api/notifications.js');
vi.mock('../../../../api/partners.js');
vi.mock('../../../../api/reviews.js');

const texts = hy.moderator;
const QUEUES = { listings: 12, companies: 1, reviews: 0, reported_reviews: 2 };
const SUMMARY = {
  period: { range: '30d', from: '2026-11-29', to: '2026-12-28' },
  total: 5,
  own: 4,
  subjects: [
    {
      subject: 'COMPANY',
      total: 2,
      results: [
        {
          action: 'partner.verification_status_changed',
          decision: 'APPROVED',
          total: 1,
        },
        {
          action: 'partner.moderation_status_changed',
          decision: 'FLAGGED',
          total: 1,
        },
      ],
    },
  ],
};
const open = () =>
  renderModeratorPage(<ModeratorDashboardContent />, { path: '' });
// Waiting by text is much cheaper than by role: a busy machine finds the
// card in time.
const cardOf = async (name) => {
  await screen.findByText(name, { selector: 'h3' });
  return within(screen.getByRole('region', { name }));
};

describe('ModeratorDashboardContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    adminApi.getModerationQueues.mockResolvedValue({ data: QUEUES });
    adminApi.getModerationDecisionSummary.mockResolvedValue({ data: SUMMARY });
    adminApi.getModerationDecisions.mockResolvedValue(pageOf(DECISION));
    listingsApi.getAdminListings.mockResolvedValue(pageOf(LISTING));
    partnersApi.getAdminPartners.mockResolvedValue(pageOf(COMPANY));
    reviewsApi.getAdminReviews.mockResolvedValue(pageOf(REVIEW));
    notificationsApi.listNotifications.mockResolvedValue(pageOf());
  });

  test('each queue says how much waits, shows the longest waiting and opens the whole list', async () => {
    open();
    const listings = await cardOf(texts.nav.listings);
    expect(listings.getByText('12')).toBeInTheDocument();
    expect(
      await listings.findByRole('link', { name: 'Sevan Terrace' }),
    ).toHaveAttribute('href', '/hy/moderator/listings/7');
    expect(
      listings.getByRole('link', {
        name: new RegExp(texts.dashboard.queues.openQueue),
      }),
    ).toHaveAttribute('href', '/hy/moderator/listings');
    expect(listingsApi.getAdminListings).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'PENDING_REVIEW',
        sort: 'oldest',
        limit: 3,
      }),
    );
  });

  test('an empty queue says so and asks for no records', async () => {
    open();
    const reviews = await cardOf(texts.nav.reviews);
    expect(reviews.getByText(texts.dashboard.queues.clear)).toBeInTheDocument();
    await (
      await cardOf(texts.nav.reports)
    ).findByRole('link', {
      name: 'Sevan Terrace',
    });
    expect(reviewsApi.getAdminReviews.mock.calls.map(([p]) => p)).toEqual([
      expect.objectContaining({ hasOpenReports: true }),
    ]);
  });

  test('a queue this person does not moderate is not shown', async () => {
    adminApi.getModerationQueues.mockResolvedValue({
      data: { ...QUEUES, companies: null },
    });
    open();
    await cardOf(texts.nav.listings);
    expect(
      screen.queryByRole('region', { name: texts.nav.companies }),
    ).not.toBeInTheDocument();
    expect(partnersApi.getAdminPartners).not.toHaveBeenCalled();
  });

  test('past decisions are apart from the queues, and each number opens the same decisions', async () => {
    open();
    const own = await screen.findByRole('link', {
      name: new RegExp(texts.dashboard.decisions.own),
    });
    expect(own).toHaveAttribute(
      'href',
      '/hy/moderator/history?isOwn=true&dateFrom=2026-11-29&dateTo=2026-12-28',
    );
    const companies = screen.getByRole('link', {
      name: new RegExp(`^${texts.history.subject.COMPANY}`),
      description: '',
    });
    expect(companies).toHaveAttribute(
      'href',
      '/hy/moderator/history?subject=COMPANY&dateFrom=2026-11-29&dateTo=2026-12-28',
    );
  });

  test('the page opens at once, not piece by piece', async () => {
    let answer;
    adminApi.getModerationDecisionSummary.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    open();
    await waitFor(() =>
      expect(adminApi.getModerationQueues).toHaveBeenCalled(),
    );
    expect(
      screen.queryByText(texts.nav.listings, { selector: 'h3' }),
    ).not.toBeInTheDocument();
    answer({ data: SUMMARY });
    await cardOf(texts.nav.listings);
    expect(
      screen.getByRole('region', { name: texts.dashboard.decisions.heading }),
    ).toBeInTheDocument();
  });

  test('a queue still loading holds the place of the rows that will come', async () => {
    listingsApi.getAdminListings.mockReturnValue(new Promise(() => {}));
    partnersApi.getAdminPartners.mockReturnValue(new Promise(() => {}));
    open();
    await cardOf(texts.nav.listings);
    const rowsOf = (name) =>
      screen
        .getByRole('region', { name })
        .querySelectorAll('[aria-hidden="true"] li');
    // Twelve wait and three are shown; one waits and one is shown.
    expect(rowsOf(texts.nav.listings)).toHaveLength(3);
    expect(rowsOf(texts.nav.companies)).toHaveLength(1);
  });

  test('another period keeps the page open while its figures load', async () => {
    open();
    await cardOf(texts.nav.listings);
    adminApi.getModerationDecisionSummary.mockReturnValue(
      new Promise(() => {}),
    );
    await userEvent.click(
      screen.getByRole('button', { name: hy.workspace.period.range['7d'] }),
    );
    expect(
      screen.getByText(texts.nav.listings, { selector: 'h3' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', {
        name: new RegExp(texts.dashboard.decisions.own),
      }),
    ).toBeInTheDocument();
  });

  test('a failed count never reads as an empty queue', async () => {
    adminApi.getModerationQueues.mockRejectedValue(new Error('down'));
    open();
    expect(
      await screen.findByText(texts.dashboard.queues.error),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByText(texts.dashboard.queues.clear),
      ).not.toBeInTheDocument(),
    );
  });
});
