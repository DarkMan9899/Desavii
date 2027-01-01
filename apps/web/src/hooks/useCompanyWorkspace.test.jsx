import { describe, expect, test } from 'vitest';
import { renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import useCompanyWorkspace from './useCompanyWorkspace.js';

describe('useCompanyWorkspace', () => {
  test.each([
    ['/hy/partner', 'partner'],
    ['/en/partner/bookings/7', 'partner'],
    ['/hy/employee', 'employee'],
    ['/ru/employee/schedule', 'employee'],
    ['/hy/manager', 'manager'],
    ['/ru/manager/listings/7/menu', 'manager'],
    // A company or a listing called so changes nothing.
    ['/en/partner/manager', 'partner'],
    ['/en/companies/manager', 'partner'],
  ])('%s belongs to the %s workspace', (address, workspace) => {
    const { result } = renderHook(() => useCompanyWorkspace(), {
      wrapper: ({ children }) => (
        <MemoryRouter initialEntries={[address]}>{children}</MemoryRouter>
      ),
    });
    expect(result.current).toBe(workspace);
  });
});
