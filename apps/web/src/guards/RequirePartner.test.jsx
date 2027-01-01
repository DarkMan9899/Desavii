import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import RequirePartner from './RequirePartner.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';

vi.mock('../contexts/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}));

function renderGuarded(workspace) {
  return render(
    <MemoryRouter initialEntries={['/hy/partner']}>
      <Routes>
        <Route
          path="/:locale/partner"
          element={
            <RequirePartner workspace={workspace}>
              <div>Partner content</div>
            </RequirePartner>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RequirePartner (apps/web/src/guards)', () => {
  test('renders children when the user has at least one partnership', () => {
    useAuth.mockReturnValue({
      partnerships: [
        { partner_id: 1, slug: 'yerevan-boutique-hospitality', role: 'OWNER' },
      ],
    });
    renderGuarded();
    expect(screen.getByText('Partner content')).toBeInTheDocument();
  });

  test.each([
    ['partner', 'OWNER', true],
    ['partner', 'MANAGER', true],
    ['partner', 'BOOKING_MANAGER', false],
    ['partner', 'A_ROLE_OF_TOMORROW', false],
    ['employee', 'BOOKING_MANAGER', true],
    ['employee', 'EDITOR', true],
    ['employee', 'ANALYTICS_VIEWER', true],
    ['employee', 'OWNER', false],
    ['employee', 'MANAGER', false],
  ])('the %s workspace, as %s: opens %s', (workspace, role, isOpen) => {
    useAuth.mockReturnValue({ partnerships: [{ partner_id: 1, role }] });
    renderGuarded(workspace);
    expect(Boolean(screen.queryByText('Partner content'))).toBe(isOpen);
  });

  test('renders ForbiddenPage when the user has no partnerships', () => {
    useAuth.mockReturnValue({ partnerships: [] });
    renderGuarded();
    expect(screen.queryByText('Partner content')).not.toBeInTheDocument();
  });
});
