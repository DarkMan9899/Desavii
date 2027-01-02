import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import hy from '../../../../../public/locales/hy/common.json';
import renderModeratorPage, {
  REVIEW,
  pageOf,
} from '../../../../../tests/moderatorFixtures.jsx';
import * as adminApi from '../../../../api/admin.js';
import * as reviewsApi from '../../../../api/reviews.js';
import ReviewDetailContent from './ReviewDetailContent.jsx';

vi.mock('../../../../api/admin.js');
vi.mock('../../../../api/reviews.js');

const texts = hy.moderator;
const { approveAction, rejectAction, keepAction } = hy.admin.reviewModeration;
const open = (isReports = false) => {
  const section = isReports ? 'reports' : 'reviews';
  return renderModeratorPage(<ReviewDetailContent isReports={isReports} />, {
    path: `/${section}/:id`,
    url: `/${section}/9`,
  });
};

describe('ReviewDetailContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    reviewsApi.getAdminReviews.mockResolvedValue(
      pageOf({ ...REVIEW, id: 11, listing_title: 'Goris Inn' }),
    );
    reviewsApi.getAdminReviewDetail.mockResolvedValue({ data: REVIEW });
    adminApi.getModerationDecisions.mockResolvedValue(pageOf());
  });

  test.each([
    [false, 'reviews'],
    [true, 'reports'],
  ])(
    'leads back to and on in the list it came from',
    async (isReports, section) => {
      open(isReports);
      expect(
        await screen.findByRole('link', { name: texts.nav[section] }),
      ).toHaveAttribute('href', `/hy/moderator/${section}`);
      expect(
        await screen.findByRole('link', { name: 'Goris Inn' }),
      ).toHaveAttribute('href', `/hy/moderator/${section}/11`);
    },
  );

  test('names the listing and the company, with their pages in this workspace', async () => {
    open();
    expect(
      await screen.findByRole('link', { name: 'Sevan Terrace' }),
    ).toHaveAttribute('href', '/hy/moderator/listings/7');
    expect(screen.getByRole('link', { name: 'Ararat Travel' })).toHaveAttribute(
      'href',
      '/hy/moderator/companies/3',
    );
    // People are not a moderator's to open.
    expect(
      screen.queryByRole('link', { name: 'Ana Smith' }),
    ).not.toBeInTheDocument();
  });

  test.each([
    ['PENDING', 0, [approveAction, rejectAction]],
    ['APPROVED', 0, [rejectAction]],
    ['APPROVED', 2, [keepAction, rejectAction]],
    ['REJECTED', 0, [approveAction]],
  ])('%s with %s open reports offers %s', async (status, count, names) => {
    reviewsApi.getAdminReviewDetail.mockResolvedValue({
      data: { ...REVIEW, status, open_report_count: count },
    });
    open();
    await screen.findByText(REVIEW.content);
    expect(
      screen.getAllByRole('button').map((button) => button.textContent),
    ).toEqual(names);
  });
});
