import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import hy from '../../../../../public/locales/hy/common.json';
import renderModeratorPage, {
  REVIEW,
  address,
  pageOf,
} from '../../../../../tests/moderatorFixtures.jsx';
import * as reviewsApi from '../../../../api/reviews.js';
import useMediaQuery from '../../../../hooks/useMediaQuery.js';
import ReviewQueueContent from './ReviewQueueContent.jsx';

vi.mock('../../../../api/reviews.js');
vi.mock('../../../../hooks/useMediaQuery.js');

const texts = hy.moderator;
const moderation = hy.admin.reviewModeration;
const open = ({ isReports = false, search = '' } = {}) => {
  const path = isReports ? '/reports' : '/reviews';
  return renderModeratorPage(<ReviewQueueContent isReports={isReports} />, {
    path,
    url: `${path}${search}`,
  });
};
const lastRequest = () => reviewsApi.getAdminReviews.mock.lastCall[0];

describe('ReviewQueueContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useMediaQuery.mockReturnValue(true);
    reviewsApi.getAdminReviews.mockResolvedValue(pageOf(REVIEW));
    reviewsApi.getAdminReviewDetail.mockResolvedValue({ data: REVIEW });
  });

  test('reviews open on the undecided ones, reports on those without an answer', async () => {
    const { unmount } = open();
    await screen.findByText(REVIEW.content);
    expect(lastRequest()).toMatchObject({
      moderationStatus: 'PENDING',
      sort: 'oldest',
    });
    expect(lastRequest().hasOpenReports).toBeUndefined();
    unmount();

    open({ isReports: true });
    await screen.findByText(REVIEW.content);
    expect(lastRequest()).toMatchObject({ hasOpenReports: true });
    expect(lastRequest().moderationStatus).toBeUndefined();
  });

  test('on a wide screen a review opens beside the list, takes the focus and closes again', async () => {
    open();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('link', { name: REVIEW.content }));
    expect(address()).toBe('/hy/moderator/reviews?review=9');
    const panel = screen.getByRole('region', { name: texts.review.panel });
    expect(panel).toHaveFocus();
    expect(await within(panel).findByText('Never stayed')).toBeInTheDocument();
    await user.click(
      within(panel).getByRole('link', { name: texts.review.closePanel }),
    );
    expect(
      screen.queryByRole('region', { name: texts.review.panel }),
    ).not.toBeInTheDocument();
  });

  test('on a narrow screen a review has its own page, for a kept address too', async () => {
    useMediaQuery.mockReturnValue(false);
    const { unmount } = open();
    expect(
      await screen.findByRole('link', { name: REVIEW.content }),
    ).toHaveAttribute('href', '/hy/moderator/reviews/9');
    unmount();
    open({ isReports: true, search: '?review=9' });
    expect(address()).toBe('/hy/moderator/reports/9');
  });

  test('each report says whether it is open', async () => {
    open({ isReports: true, search: '?review=9' });
    expect(
      await screen.findByText(texts.review.reportOpen),
    ).toBeInTheDocument();
    expect(screen.getByText(texts.review.reportAnswered)).toBeInTheDocument();
  });

  test('a report can be answered by leaving the review as it is', async () => {
    reviewsApi.updateReviewModerationStatus.mockResolvedValue({ data: REVIEW });
    open({ isReports: true, search: '?review=9' });
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: moderation.keepAction }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'A real stay');
    await user.click(
      dialog.getByRole('button', { name: moderation.keepAction }),
    );
    expect(await screen.findByText(moderation.keepSuccess)).toBeInTheDocument();
    expect(reviewsApi.updateReviewModerationStatus).toHaveBeenCalledWith(
      9,
      'APPROVED',
      'A real stay',
      REVIEW.updated_at,
    );
    await waitFor(() =>
      expect(reviewsApi.getAdminReviewDetail).toHaveBeenCalledTimes(2),
    );
  });
});
