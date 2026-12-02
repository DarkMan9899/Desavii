import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
} from '@tanstack/react-query';
import { useListingSubmission } from './useListingSubmission.js';
import { useAuth } from '../../../contexts/AuthContext.jsx';

vi.mock('../../../contexts/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}));
vi.mock('../../../api/listings.js', () => ({
  publishListing: vi.fn(),
  submitListingForReview: vi.fn(),
}));

function Probe() {
  const { mode, isSaving } = useListingSubmission();
  return (
    <p>
      {mode}:{isSaving ? 'saving' : 'idle'}
    </p>
  );
}

// A step save still running when the partner reaches Final check.
function PendingSave() {
  const { mutate } = useMutation({
    mutationFn: () => new Promise(() => {}),
  });
  return (
    <button type="button" onClick={() => mutate()}>
      save
    </button>
  );
}

describe('useListingSubmission (Phase A1)', () => {
  let queryClient;

  beforeEach(() => {
    queryClient = new QueryClient();
  });

  function renderProbe(children = null) {
    render(
      <QueryClientProvider client={queryClient}>
        <Probe />
        {children}
      </QueryClientProvider>,
    );
  }

  test('a partner (no listing.publish) submits for review', () => {
    useAuth.mockReturnValue({ permissions: ['listing.update'] });
    renderProbe();
    expect(screen.getByText('submit:idle')).toBeInTheDocument();
  });

  test('an admin holding listing.publish publishes', () => {
    useAuth.mockReturnValue({ permissions: ['listing.publish'] });
    renderProbe();
    expect(screen.getByText('publish:idle')).toBeInTheDocument();
  });

  test('a signed-in user with no permissions list still submits', () => {
    useAuth.mockReturnValue({});
    renderProbe();
    expect(screen.getByText('submit:idle')).toBeInTheDocument();
  });

  test('reports another write in flight as saving', async () => {
    useAuth.mockReturnValue({ permissions: [] });
    renderProbe(<PendingSave />);
    screen.getByRole('button', { name: 'save' }).click();
    expect(await screen.findByText('submit:saving')).toBeInTheDocument();
  });
});
