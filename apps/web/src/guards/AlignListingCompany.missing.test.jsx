/**
 * A listing that cannot be read, with the real query on both sides: the
 * guard and the page share one cache entry, and the page reads it again as
 * it appears. The guard used to take the page away meanwhile, which made the
 * pair ask the API without end.
 */

import { expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import * as listingsApi from '../api/listings.js';
import { useListingQuery } from '../modules/listings/index.js';
import AlignListingCompany from './AlignListingCompany.jsx';

vi.mock('../api/listings.js');
vi.mock('../contexts/PartnerContext.jsx', () => ({
  usePartnerContext: () => ({
    partnerships: [{ partner_id: 1, role: 'OWNER' }],
    activePartnerId: 1,
    setActivePartnerId: () => {},
  }),
}));

// The guard's read and the page's own.
const MOST_READS = 2;
const SETTLE_MS = 300;

function ListingPage() {
  const { isError } = useListingQuery(99);
  return isError ? <p>could not be loaded</p> : null;
}

test('a listing that cannot be read leaves its page in place and is not asked for again and again', async () => {
  listingsApi.getListing.mockRejectedValue(new Error('not found'));
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={['/listings/99']}>
        <Routes>
          <Route
            path="/listings/:id"
            element={
              <AlignListingCompany>
                <ListingPage />
              </AlignListingCompany>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  expect(await screen.findByText('could not be loaded')).toBeInTheDocument();
  await new Promise((resolve) => {
    setTimeout(resolve, SETTLE_MS);
  });
  expect(screen.getByText('could not be loaded')).toBeInTheDocument();
  expect(listingsApi.getListing.mock.calls.length).toBeLessThanOrEqual(
    MOST_READS,
  );
});
