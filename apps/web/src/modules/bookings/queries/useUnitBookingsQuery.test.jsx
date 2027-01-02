import { beforeEach, describe, expect, test, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as api from '../../../api/bookings.js';
import { useUnitBookingsQuery } from './useUnitBookingsQuery.js';

vi.mock('../../../api/bookings.js');

function renderQuery(...args) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderHook(() => useUnitBookingsQuery(...args), {
    // eslint-disable-next-line react/prop-types -- test wrapper
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

describe('useUnitBookingsQuery', () => {
  beforeEach(() => vi.resetAllMocks());

  test('reads every page, so no booked day looks free', async () => {
    api.listMyBookings
      .mockResolvedValueOnce({ data: [{ id: 1 }], meta: { next_cursor: 'b' } })
      .mockResolvedValueOnce({ data: [{ id: 2 }], meta: {} });
    const { result } = renderQuery(3, 121, '2026-08-01', '2026-08-31');
    await waitFor(() =>
      expect(result.current.data).toEqual([{ id: 1 }, { id: 2 }]),
    );
    expect(api.listMyBookings).toHaveBeenCalledTimes(2);
    expect(api.listMyBookings.mock.lastCall[0]).toMatchObject({
      partnerId: 3,
      unitId: 121,
      from: '2026-08-01',
      to: '2026-08-31',
      cursor: 'b',
    });
  });

  test('asks nothing before a unit is chosen', () => {
    renderQuery(3, null, '2026-08-01', '2026-08-31');
    expect(api.listMyBookings).not.toHaveBeenCalled();
  });
});
