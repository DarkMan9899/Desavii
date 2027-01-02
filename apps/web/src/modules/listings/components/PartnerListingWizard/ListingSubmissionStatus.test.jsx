import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import i18n from 'i18next';
import ListingSubmissionStatus, {
  getSubmissionState,
  isListingLocked,
} from './ListingSubmissionStatus.jsx';

const t = (key) => i18n.t(key);
const renderFor = (listing, canUnpublish = undefined) =>
  render(
    <ListingSubmissionStatus listing={listing} canUnpublish={canUnpublish} />,
  );

describe('ListingSubmissionStatus (Phase A1)', () => {
  test.each([
    [{ status: 'DRAFT', moderation_status: 'PENDING' }, null, false],
    [{ status: 'DRAFT', moderation_status: 'REJECTED' }, 'returned', false],
    [{ status: 'PENDING_REVIEW' }, 'underReview', true],
    [{ status: 'PUBLISHED' }, 'published', true],
    [{ status: 'UNPUBLISHED' }, null, false],
    [null, null, false],
  ])('%o -> %s (locked: %s)', (listing, state, locked) => {
    expect(getSubmissionState(listing)).toBe(state);
    expect(isListingLocked(listing)).toBe(locked);
  });

  test('renders nothing for an ordinary draft', () => {
    const { container } = renderFor({
      status: 'DRAFT',
      moderation_status: 'PENDING',
    });
    expect(container).toBeEmptyDOMElement();
  });

  test('a returned listing shows the moderator note as plain text', () => {
    renderFor({
      status: 'DRAFT',
      moderation_status: 'REJECTED',
      moderation_notes: '<img src=x onerror=alert(1)> Add the entrance photo.',
    });
    expect(
      screen.getByText(
        t('partner.listingWizard.submissionStatus.returned.title'),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('<img src=x onerror=alert(1)> Add the entrance photo.'),
    ).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
  });

  test('a returned listing without a note still explains what to do', () => {
    renderFor({ status: 'DRAFT', moderation_status: 'REJECTED' });
    expect(
      screen.getByText(
        t('partner.listingWizard.submissionStatus.returned.description'),
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        t('partner.listingWizard.submissionStatus.returned.noteLabel'),
      ),
    ).toBeNull();
  });

  test.each([
    ['by default (Admin has no company)', undefined, 'description'],
    ['when they may unpublish', true, 'description'],
    ['when only the owner may', false, 'askOwner'],
  ])('a published listing says what to do: %s', (_, canUnpublish, key) => {
    renderFor({ status: 'PUBLISHED' }, canUnpublish);
    expect(
      screen.getByText(
        t(`partner.listingWizard.submissionStatus.published.${key}`),
      ),
    ).toBeInTheDocument();
  });
});
