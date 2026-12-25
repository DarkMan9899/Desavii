import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import RequirePartnerCapability from './RequirePartnerCapability.jsx';
import { usePartnerContext } from '../contexts/PartnerContext.jsx';
import { PARTNER_CAPABILITIES } from '../modules/availability/utils/partnerCapabilities.js';

vi.mock('../contexts/PartnerContext.jsx', () => ({
  usePartnerContext: vi.fn(),
}));

const FORBIDDEN_TITLE = 'Հասանելիությունը սահմանափակված է';

function renderGuarded(role, capability) {
  usePartnerContext.mockReturnValue({
    activePartner: role ? { partner_id: 3, role } : null,
  });
  return render(
    <MemoryRouter initialEntries={['/hy/partner/page']}>
      <Routes>
        <Route
          path="/:locale/partner/page"
          element={
            <RequirePartnerCapability capability={capability}>
              {/* eslint-disable-next-line react/jsx-no-literals -- test stub */}
              <p>protected page</p>
            </RequirePartnerCapability>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RequirePartnerCapability (apps/web/src/guards)', () => {
  // Phase 1.4 (D24): a direct visit is refused exactly where the nav item is
  // hidden and the API would answer 403.
  test.each([
    ['OWNER', PARTNER_CAPABILITIES.MANAGE_LISTINGS, true],
    ['MANAGER', PARTNER_CAPABILITIES.MANAGE_LISTINGS, true],
    ['BOOKING_MANAGER', PARTNER_CAPABILITIES.MANAGE_LISTINGS, false],
    ['EDITOR', PARTNER_CAPABILITIES.MANAGE_LISTINGS, false],
    ['MANAGER', PARTNER_CAPABILITIES.MANAGE_MENUS, true],
    ['BOOKING_MANAGER', PARTNER_CAPABILITIES.MANAGE_MENUS, false],
    ['MANAGER', PARTNER_CAPABILITIES.VIEW_ANALYTICS, true],
    ['ANALYTICS_VIEWER', PARTNER_CAPABILITIES.VIEW_ANALYTICS, false],
    ['OWNER', PARTNER_CAPABILITIES.MANAGE_CONNECTIONS, true],
    ['MANAGER', PARTNER_CAPABILITIES.MANAGE_CONNECTIONS, false],
    ['OWNER', PARTNER_CAPABILITIES.VIEW_FINANCES, true],
    ['MANAGER', PARTNER_CAPABILITIES.VIEW_FINANCES, false],
  ])('%s opening a %s page → allowed=%s', (role, capability, allowed) => {
    renderGuarded(role, capability);

    expect(Boolean(screen.queryByText('protected page'))).toBe(allowed);
    expect(Boolean(screen.queryByText(FORBIDDEN_TITLE))).toBe(!allowed);
  });

  test('an unknown or missing membership role is refused (deny by default)', () => {
    renderGuarded('FUTURE_ROLE', PARTNER_CAPABILITIES.MANAGE_LISTINGS);
    expect(screen.getByText(FORBIDDEN_TITLE)).toBeInTheDocument();
    expect(screen.queryByText('protected page')).not.toBeInTheDocument();
  });

  test('no active membership is refused', () => {
    renderGuarded(null, PARTNER_CAPABILITIES.VIEW_ANALYTICS);
    expect(screen.getByText(FORBIDDEN_TITLE)).toBeInTheDocument();
  });
});
