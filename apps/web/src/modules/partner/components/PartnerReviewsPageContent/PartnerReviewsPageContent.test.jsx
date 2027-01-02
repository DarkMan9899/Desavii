import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import renderPartnerPage, {
  COMPANY_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import * as reviewsApi from '../../../../api/reviews.js';
import * as searchApi from '../../../../api/search.js';
import PartnerReviewsPageContent from './PartnerReviewsPageContent.jsx';

vi.mock('../../../../api/reviews.js');
vi.mock('../../../../api/search.js');

const texts = hy.partner.reviews;
const replyTexts = hy.reviews.reply;
const REVIEW = {
  id: 9,
  booking_id: 7,
  listing_id: 12,
  listing_title: 'Ararat Hotel',
  customer_display_name: 'Ana Smith',
  rating: 4,
  title: 'Quiet rooms',
  content: 'Slept well.',
  created_at: '2026-08-05T10:00:00.000Z',
  vendor_response: null,
  vendor_responded_at: null,
  can_reply: true,
};
const ANSWER = {
  vendor_response: 'Thank you!',
  vendor_responded_at: '2026-08-06T10:00:00.000Z',
};
const META = { review_count: 10, awaiting_reply: 3, rating_average: 4.5 };

function open({ review = {}, search = '' } = {}) {
  reviewsApi.listCompanyReviews.mockResolvedValue({
    data: [{ ...REVIEW, ...review }],
    meta: META,
  });
  renderPartnerPage(<PartnerReviewsPageContent />, {
    path: '/reviews',
    url: `/reviews${search}`,
  });
  return screen.findByText('Quiet rooms');
}
const button = (name) => screen.queryByRole('button', { name });

describe('PartnerReviewsPageContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    searchApi.searchListings.mockResolvedValue({ data: [], meta: {} });
  });

  test('shows the figures of the company and the review with its booking', async () => {
    await open();
    const awaiting = screen
      .getByText(texts.figures.awaiting, { selector: 'a span' })
      .closest('a');
    expect(awaiting).toHaveTextContent('3');
    expect(awaiting).toHaveAttribute(
      'href',
      '/hy/partner/reviews?replyStatus=awaiting',
    );
    expect(
      screen.getByRole('link', { name: texts.openBooking }),
    ).toHaveAttribute('href', '/hy/partner/bookings/7');
    expect(reviewsApi.listCompanyReviews.mock.lastCall[0]).toMatchObject({
      partnerId: COMPANY_ID,
    });
  });

  test('narrows the list by what its address names', async () => {
    await open({ search: '?replyStatus=awaiting&rating=1&listingId=12' });
    expect(reviewsApi.listCompanyReviews.mock.lastCall[0]).toMatchObject({
      replyStatus: 'awaiting',
      rating: '1',
      listingId: '12',
    });
  });

  test('an answer is written, trimmed and published', async () => {
    reviewsApi.replyToReview.mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    await open();
    await user.click(button(replyTexts.action));
    const dialog = within(await screen.findByRole('dialog'));

    await user.click(
      dialog.getByRole('button', { name: replyTexts.submitAction }),
    );
    expect(dialog.getByText(texts.replyRequired)).toBeInTheDocument();
    expect(reviewsApi.replyToReview).not.toHaveBeenCalled();

    await user.type(dialog.getByRole('textbox'), '  Thank you!  ');
    await user.click(
      dialog.getByRole('button', { name: replyTexts.submitAction }),
    );
    expect(await screen.findByText(replyTexts.success)).toBeInTheDocument();
    expect(reviewsApi.replyToReview).toHaveBeenCalledExactlyOnceWith(
      9,
      'Thank you!',
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('a refused answer keeps the text', async () => {
    reviewsApi.replyToReview.mockRejectedValue({ status: 409 });
    const user = userEvent.setup();
    await open();
    await user.click(button(replyTexts.action));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'Thank you!');
    await user.click(
      dialog.getByRole('button', { name: replyTexts.submitAction }),
    );
    expect(await dialog.findByRole('alert')).toBeInTheDocument();
    expect(dialog.getByRole('textbox')).toHaveValue('Thank you!');
  });

  test('an answer is changed from what was written', async () => {
    const user = userEvent.setup();
    await open({ review: ANSWER });
    expect(screen.getByText('Thank you!')).toBeInTheDocument();
    await user.click(button(replyTexts.editAction));
    expect(
      within(await screen.findByRole('dialog')).getByRole('textbox'),
    ).toHaveValue('Thank you!');
  });

  test('an answer is deleted only after it is confirmed', async () => {
    reviewsApi.deleteReviewReply.mockResolvedValue({});
    const user = userEvent.setup();
    await open({ review: ANSWER });
    await user.click(button(replyTexts.deleteAction));
    const dialog = within(await screen.findByRole('dialog'));
    expect(reviewsApi.deleteReviewReply).not.toHaveBeenCalled();
    await user.click(
      dialog.getByRole('button', { name: replyTexts.deleteAction }),
    );
    await waitFor(() =>
      expect(reviewsApi.deleteReviewReply.mock.lastCall?.[0]).toBe(9),
    );
    expect(
      await screen.findByText(replyTexts.deleteSuccess),
    ).toBeInTheDocument();
  });

  test('a review that is not shown publicly cannot be answered, and says why', async () => {
    await open({ review: { ...ANSWER, can_reply: false } });
    [replyTexts.editAction, replyTexts.deleteAction].forEach((name) =>
      expect(button(name)).not.toBeInTheDocument(),
    );
    expect(screen.getByText(texts.notPublic)).toBeInTheDocument();
  });
});
