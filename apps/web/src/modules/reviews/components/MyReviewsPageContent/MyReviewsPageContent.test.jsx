import { describe, test, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import hy from '../../../../../public/locales/hy/common.json';
import renderAccountPage, {
  address,
} from '../../../../../tests/renderAccountPage.jsx';
import { listMyReviews } from '../../../../api/reviews.js';
import MyReviewsPageContent from './MyReviewsPageContent.jsx';

vi.mock('../../../../api/reviews.js');

const texts = hy.reviews.mine;
const COMPLETED = '/hy/account/bookings?group=past&status=COMPLETED';

const review = (changes) => ({
  id: 1,
  status: 'APPROVED',
  rating: 5,
  title: 'Quiet and clean',
  content: 'We would come back.',
  created_at: '2026-07-01T00:00:00Z',
  booking_id: 7,
  booking_reference: 'BK-7',
  listing_title: 'Sunset Ridge Villa',
  listing_slug: 'sunset-ridge-villa',
  listing_is_public: true,
  vendor_response: null,
  vendor_responded_at: null,
  ...changes,
});
const answer = (...reviews) =>
  listMyReviews.mockResolvedValue({
    data: reviews,
    meta: { next_cursor: null },
  });
const renderPage = () =>
  renderAccountPage(<MyReviewsPageContent />, { path: '/reviews' });

describe('MyReviewsPageContent', () => {
  beforeEach(() => vi.resetAllMocks());

  test('shows what was written, about which place and booking, and the answer', async () => {
    answer(
      review({
        vendor_response: 'Thank you!',
        vendor_responded_at: '2026-07-02T00:00:00Z',
      }),
    );
    renderPage();
    expect(
      await screen.findByRole('link', { name: 'Sunset Ridge Villa' }),
    ).toHaveAttribute('href', '/hy/listings/sunset-ridge-villa');
    expect(screen.getByRole('link', { name: /BK-7/ })).toHaveAttribute(
      'href',
      '/hy/account/bookings/7',
    );
    expect(screen.getByText('Quiet and clean')).toBeInTheDocument();
    expect(screen.getByText('Thank you!')).toBeInTheDocument();
    expect(screen.getByText(texts.status.APPROVED)).toBeInTheDocument();
  });

  test.each(['PENDING', 'REJECTED', 'FLAGGED'])(
    'explains who can see a review that is %s',
    async (status) => {
      answer(review({ status }));
      renderPage();
      expect(
        await screen.findByText(texts.statusHint[status]),
      ).toBeInTheDocument();
    },
  );

  test('a place no longer public is named without a link', async () => {
    answer(review({ listing_is_public: false }));
    renderPage();
    expect(await screen.findByText('Sunset Ridge Villa')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Sunset Ridge Villa' }),
    ).not.toBeInTheDocument();
  });

  test('only stars: says that there is no text', async () => {
    answer(review({ title: null, content: null }));
    renderPage();
    expect(await screen.findByText(texts.untitled)).toBeInTheDocument();
  });

  test('without any, leads to the trips one can be written about', async () => {
    answer();
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: texts.openPast }),
    );
    expect(address()).toBe(COMPLETED);
  });

  test('a failure can be tried again', async () => {
    listMyReviews.mockRejectedValueOnce(new Error('down'));
    renderPage();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    answer(review());
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: hy.reviews.list.errorRetry }));
    expect(await screen.findByText('Quiet and clean')).toBeInTheDocument();
  });
});
