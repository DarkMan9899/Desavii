import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import PartnerBookingDetailPage from './PartnerBookingDetailPage.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { usePartnerContext } from '../../contexts/PartnerContext.jsx';
import { useBookingQuery } from '../../modules/bookings/index.js';

vi.mock('../../modules/partner/index.js', () => ({
  // eslint-disable-next-line react/jsx-no-literals -- test stub
  PartnerBookingDetailContent: () => <p>the booking</p>,
}));
vi.mock('../ForbiddenPage.jsx', () => ({
  // eslint-disable-next-line react/jsx-no-literals -- test stub
  default: () => <p>forbidden</p>,
}));
vi.mock('../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));
vi.mock('../../modules/bookings/index.js', () => ({
  useBookingQuery: vi.fn(),
}));
vi.mock('../../contexts/PartnerContext.jsx', () => ({
  usePartnerContext: vi.fn(),
}));

const MEMBERSHIPS = [
  { partner_id: 1, role: 'OWNER' },
  { partner_id: 2, role: 'MANAGER' },
  { partner_id: 5, role: 'BOOKING_MANAGER' },
];

function Address() {
  return <output>{useLocation().pathname}</output>;
}

function renderAt(path) {
  useAuth.mockReturnValue({ partnerships: MEMBERSHIPS });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Address />
      <Routes>
        {['partner', 'employee', 'manager'].map((workspace) => (
          <Route
            key={workspace}
            path={`/:locale/${workspace}/bookings/:id`}
            element={<PartnerBookingDetailPage />}
          />
        ))}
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

  // Phase 2.5: company 5 is one the person is only an Employee of.
  test.each([
    ['/en/partner/bookings/77', 5, '/en/employee/bookings/77', 'the booking'],
    ['/en/employee/bookings/77', 2, '/en/partner/bookings/77', 'the booking'],
    ['/en/employee/bookings/77', 5, '/en/employee/bookings/77', 'the booking'],
    ['/en/employee/bookings/77', 9, '/en/employee/bookings/77', 'forbidden'],
    ['/en/manager/bookings/77', 5, '/en/manager/bookings/77', 'the booking'],
  ])(
    '%s of company %i is shown at %s: %s',
    (path, partnerId, address, shown) => {
      usePartnerContext.mockReturnValue({
        activePartnerId: partnerId,
        setActivePartnerId: vi.fn(() => false),
      });
      useBookingQuery.mockReturnValue({
        data: { id: 77, partner_id: partnerId },
      });
      renderAt(path);
      expect(screen.getByRole('status')).toHaveTextContent(address);
      expect(screen.getByText(shown)).toBeInTheDocument();
    },
  );
});
