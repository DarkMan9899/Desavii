/**
 * Phase 1.7 (TD-070) — cached data fetched under wider access is dropped
 * once that access shrinks, and a late response can no longer land.
 */
import { describe, test, expect } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import PropTypes from 'prop-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import usePurgeOnAccessLoss from './usePurgeOnAccessLoss.js';
import { createAccessSnapshot } from '../utils/accessSnapshot.js';

const CACHED_KEY = ['partner', 'bookings', 12];
const NORTH = { partner_id: 11 };
const SOUTH = { partner_id: 12 };

const access = (companies, userId = 7) =>
  createAccessSnapshot({ userId, roles: ['CUSTOMER'], companies });

function setup(initialSnapshot) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(CACHED_KEY, ['booking from company 12']);
  function Wrapper({ children }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  }
  Wrapper.propTypes = { children: PropTypes.node.isRequired };
  const view = renderHook(({ snapshot }) => usePurgeOnAccessLoss(snapshot), {
    initialProps: { snapshot: initialSnapshot },
    wrapper: Wrapper,
  });
  return { queryClient, view };
}

describe('usePurgeOnAccessLoss (apps/web/src/providers)', () => {
  test('a removed company drops every cached query', async () => {
    const { queryClient, view } = setup(access([NORTH, SOUTH]));
    view.rerender({ snapshot: access([NORTH]) });
    await waitFor(() =>
      expect(queryClient.getQueryData(CACHED_KEY)).toBeUndefined(),
    );
  });

  test('a late response for the lost access is discarded', async () => {
    const { queryClient, view } = setup(access([NORTH, SOUTH]));
    let answer;
    const lateKey = ['partner', 'analytics', 12];
    const pending = queryClient
      .fetchQuery({
        queryKey: lateKey,
        queryFn: () =>
          new Promise((resolve) => {
            answer = resolve;
          }),
      })
      .catch(() => undefined);
    view.rerender({ snapshot: access([NORTH]) });
    await waitFor(() =>
      expect(queryClient.getQueryData(CACHED_KEY)).toBeUndefined(),
    );
    answer({ revenue: 'company 12' });
    await pending;
    expect(queryClient.getQueryData(lateKey)).toBeUndefined();
  });

  test('unchanged or wider access keeps the cache', async () => {
    const { queryClient, view } = setup(access([NORTH]));
    view.rerender({ snapshot: access([NORTH, SOUTH]) });
    await act(async () => {});
    expect(queryClient.getQueryData(CACHED_KEY)).toEqual([
      'booking from company 12',
    ]);
  });

  test('access that is still loading is not treated as lost', async () => {
    const { queryClient, view } = setup(access([NORTH, SOUTH]));
    view.rerender({ snapshot: undefined });
    view.rerender({ snapshot: access([NORTH, SOUTH]) });
    await act(async () => {});
    expect(queryClient.getQueryData(CACHED_KEY)).toEqual([
      'booking from company 12',
    ]);
  });

  test('another account signing in is left to the session reset', async () => {
    const { queryClient, view } = setup(access([NORTH, SOUTH], 7));
    view.rerender({ snapshot: access([], 8) });
    await act(async () => {});
    expect(queryClient.getQueryData(CACHED_KEY)).toEqual([
      'booking from company 12',
    ]);
  });
});
