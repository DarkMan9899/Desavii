import { describe, expect, test, vi } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ManagerBookingDetailPage from './ManagerBookingDetailPage.jsx';
import { useManagerContext } from '../../contexts/ManagerContext.jsx';
import { useBookingQuery } from '../../modules/bookings/index.js';

vi.mock('../../modules/partner/index.js', () => ({
  PartnerBookingDetailContent: () => null,
}));
vi.mock('../../modules/bookings/index.js', () => ({
  useBookingQuery: vi.fn(),
}));
vi.mock('../../contexts/ManagerContext.jsx', () => ({
  useManagerContext: vi.fn(),
}));

describe('ManagerBookingDetailPage (Phase 1.5, multi-company)', () => {
  test('a booking opened by link switches to its assigned company', () => {
    const setActiveCompanyId = vi.fn(() => true);
    useManagerContext.mockReturnValue({
      activeCompanyId: 11,
      setActiveCompanyId,
    });
    useBookingQuery.mockReturnValue({ data: { id: 90, partner_id: 12 } });

    render(
      <MemoryRouter initialEntries={['/en/manager/bookings/90']}>
        <Routes>
          <Route
            path="/:locale/manager/bookings/:id"
            element={<ManagerBookingDetailPage />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(setActiveCompanyId).toHaveBeenCalledWith(12);
  });
});
