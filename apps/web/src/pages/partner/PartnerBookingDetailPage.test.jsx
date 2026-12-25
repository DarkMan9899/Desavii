import { describe, expect, test, vi } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PartnerBookingDetailPage from './PartnerBookingDetailPage.jsx';
import { usePartnerContext } from '../../contexts/PartnerContext.jsx';
import { useBookingQuery } from '../../modules/bookings/index.js';

vi.mock('../../modules/partner/index.js', () => ({
  PartnerBookingDetailContent: () => null,
}));
vi.mock('../../modules/bookings/index.js', () => ({
  useBookingQuery: vi.fn(),
}));
vi.mock('../../contexts/PartnerContext.jsx', () => ({
  usePartnerContext: vi.fn(),
}));

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/:locale/partner/bookings/:id"
          element={<PartnerBookingDetailPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PartnerBookingDetailPage (Phase 1.5, multi-company)', () => {
  test('a booking opened by link switches to the booking company', () => {
    const setActivePartnerId = vi.fn(() => true);
    usePartnerContext.mockReturnValue({
      activePartnerId: 1,
      setActivePartnerId,
    });
    useBookingQuery.mockReturnValue({ data: { id: 77, partner_id: 2 } });

    renderAt('/en/partner/bookings/77');

    expect(useBookingQuery).toHaveBeenCalledWith(77);
    expect(setActivePartnerId).toHaveBeenCalledWith(2);
  });

  test('a booking of the active company changes nothing', () => {
    const setActivePartnerId = vi.fn(() => true);
    usePartnerContext.mockReturnValue({
      activePartnerId: 2,
      setActivePartnerId,
    });
    useBookingQuery.mockReturnValue({ data: { id: 77, partner_id: 2 } });

    renderAt('/en/partner/bookings/77');

    expect(setActivePartnerId).not.toHaveBeenCalled();
  });
});
