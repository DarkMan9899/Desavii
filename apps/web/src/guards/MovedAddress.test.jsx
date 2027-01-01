import { describe, expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createPath, MemoryRouter, useLocation } from 'react-router-dom';
import AuthContext from '../contexts/AuthContext.jsx';
import MovedAddress from './MovedAddress.jsx';

const EMPLOYEE = { partner_id: 2, role: 'BOOKING_MANAGER' };
const OWNER = { partner_id: 1, role: 'OWNER' };

function Address() {
  return <output data-testid="address">{createPath(useLocation())}</output>;
}

function open(path, { roles = ['CUSTOMER'], partnerships = [] }) {
  render(
    <AuthContext.Provider value={{ roles, partnerships }}>
      <MemoryRouter initialEntries={[path]}>
        <Address />
        <MovedAddress>
          <p>the old workspace</p>
        </MovedAddress>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return screen.getByTestId('address').textContent;
}

describe('MovedAddress', () => {
  test.each([
    ['/hy/admin', '/hy/moderator'],
    ['/ru/admin/listings/7', '/ru/moderator/listings/7'],
    ['/en/admin/partners/3', '/en/moderator/companies/3'],
  ])('a moderator who kept %s arrives at %s', (kept, moved) => {
    expect(open(kept, { roles: ['MODERATOR'] })).toBe(moved);
  });

  test.each([['ADMIN'], ['SUPER_ADMIN'], ['SUPPORT'], ['CUSTOMER']])(
    '%s goes on to the guard of the Admin Workspace',
    (role) => {
      const kept = '/hy/admin/listings/7';
      expect(open(kept, { roles: [role] })).toBe(kept);
      expect(screen.getByText('the old workspace')).toBeInTheDocument();
    },
  );

  test('somebody who is an administrator as well stays in the Admin Workspace', () => {
    const kept = '/hy/admin/listings/7';
    expect(open(kept, { roles: ['MODERATOR', 'ADMIN'] })).toBe(kept);
  });

  test.each([
    ['/hy/partner', '/hy/employee'],
    ['/ru/partner/bookings/7#history', '/ru/employee/bookings/7#history'],
    ['/en/partner/calendar?view=week', '/en/employee/calendar?view=week'],
  ])('an employee who kept %s arrives at %s', (kept, moved) => {
    expect(open(kept, { partnerships: [EMPLOYEE] })).toBe(moved);
  });

  test.each([
    ['an owner', [OWNER]],
    ['an owner who is an employee elsewhere', [OWNER, EMPLOYEE]],
    ['somebody without a company', []],
  ])('%s goes on to the guard of the Partner Workspace', (_, partnerships) => {
    const kept = '/hy/partner/bookings/7';
    expect(open(kept, { partnerships })).toBe(kept);
    expect(screen.getByText('the old workspace')).toBeInTheDocument();
  });

  test('a page an employee never could open is refused there as before', () => {
    const kept = '/hy/partner/analytics';
    expect(open(kept, { partnerships: [EMPLOYEE] })).toBe(kept);
    expect(screen.getByText('the old workspace')).toBeInTheDocument();
  });
});
