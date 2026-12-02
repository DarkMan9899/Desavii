import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSubmitListingForReviewMutation } from './useSubmitListingForReviewMutation.js';
import { submitListingForReview } from '../../../api/listings.js';
import listingKeys from '../constants/queryKeys.js';

vi.mock('../../../api/listings.js', () => ({
  submitListingForReview: vi.fn(),
}));

function Harness() {
  const { mutate, isPending, isSuccess, isError } =
    useSubmitListingForReviewMutation();
  let status = 'idle';
  if (isPending) status = 'pending';
  if (isSuccess) status = 'success';
  if (isError) status = 'error';
  return (
    <div>
      <button
        type="button"
        onClick={() => mutate({ id: 7, publicationPeriodDays: 90 })}
      >
        submit
      </button>
      <p data-testid="status">{status}</p>
    </div>
  );
}

describe('useSubmitListingForReviewMutation (Phase A1)', () => {
  let queryClient;

  beforeEach(() => {
    submitListingForReview.mockReset();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
  });

  function renderHarness() {
    render(
      <QueryClientProvider client={queryClient}>
        <Harness />
      </QueryClientProvider>,
    );
  }

  test('posts to submit-for-review (never publish) and re-reads the listing and the partner list', async () => {
    submitListingForReview.mockResolvedValue({
      data: { id: 7, status: 'PENDING_REVIEW' },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const user = userEvent.setup();
    renderHarness();

    await user.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent('success'),
    );
    expect(submitListingForReview).toHaveBeenCalledWith(7, {
      publicationPeriodDays: 90,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: listingKeys.detail(7),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: listingKeys.mines(),
    });
  });

  test('a refusal re-reads the listing too, so the status shown is the stored one', async () => {
    submitListingForReview.mockRejectedValue(new Error('refused'));
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const user = userEvent.setup();
    renderHarness();

    await user.click(screen.getByRole('button', { name: 'submit' }));

    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent('error'),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: listingKeys.detail(7),
    });
  });
});
