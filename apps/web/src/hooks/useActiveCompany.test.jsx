import { afterEach, describe, expect, test } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import useActiveCompany from './useActiveCompany.js';
import {
  getActiveCompanyPreference,
  setActiveCompanyPreference,
} from '../utils/activeCompanyPreference.js';

const ALPHA = { partner_id: 1, display_name: 'Alpha', role: 'OWNER' };
const BETA = { partner_id: 2, display_name: 'Beta', role: 'MANAGER' };
const GAMMA = { partner_id: 3, display_name: 'Gamma', role: 'BOOKING_MANAGER' };
const USER_ID = 7;

function renderActiveCompany(
  companies,
  workspace = 'partner',
  address = '/en/partner',
) {
  return renderHook(
    (props) => ({
      ...useActiveCompany({ workspace, userId: USER_ID, ...props }),
      search: useLocation().search,
    }),
    {
      initialProps: { companies },
      wrapper: ({ children }) => (
        <MemoryRouter initialEntries={[address]}>{children}</MemoryRouter>
      ),
    },
  );
}

describe('useActiveCompany (apps/web/src/hooks)', () => {
  afterEach(() => window.localStorage.clear());

  test('defaults to the first authorized company', () => {
    const { result } = renderActiveCompany([ALPHA, BETA]);
    expect(result.current.activeCompanyId).toBe(1);
    expect(result.current.activeCompany).toBe(ALPHA);
  });

  test('has no active company while there is none', () => {
    const { result } = renderActiveCompany([]);
    expect(result.current.activeCompanyId).toBeNull();
    expect(result.current.activeCompany).toBeNull();
  });

  test('switches to any authorized company and remembers it', () => {
    const { result } = renderActiveCompany([ALPHA, BETA, GAMMA]);
    let switched;
    act(() => {
      switched = result.current.selectCompany(3);
    });
    expect(switched).toBe(true);
    expect(result.current.activeCompany).toBe(GAMMA);
    expect(getActiveCompanyPreference('partner', USER_ID)).toBe(3);
  });

  test('refuses a company the user is not authorized for', () => {
    const { result } = renderActiveCompany([ALPHA, BETA]);
    let switched;
    act(() => {
      switched = result.current.selectCompany(99);
    });
    expect(switched).toBe(false);
    expect(result.current.activeCompanyId).toBe(1);
    expect(getActiveCompanyPreference('partner', USER_ID)).toBeNull();
  });

  test('restores a still-authorized stored company after a refresh', () => {
    setActiveCompanyPreference('partner', USER_ID, 2);
    const { result } = renderActiveCompany([ALPHA, BETA]);
    expect(result.current.activeCompany).toBe(BETA);
  });

  test('discards a stored company that is no longer authorized', () => {
    setActiveCompanyPreference('partner', USER_ID, 99);
    const { result } = renderActiveCompany([ALPHA, BETA]);
    expect(result.current.activeCompanyId).toBe(1);
    expect(getActiveCompanyPreference('partner', USER_ID)).toBeNull();
  });

  test('keeps the stored company while the list is still loading', () => {
    setActiveCompanyPreference('manager', USER_ID, 2);
    const { result, rerender } = renderActiveCompany(undefined, 'manager');
    expect(result.current.activeCompanyId).toBeNull();
    expect(getActiveCompanyPreference('manager', USER_ID)).toBe(2);

    rerender({ companies: [ALPHA, BETA] });
    expect(result.current.activeCompany).toBe(BETA);
  });

  test('falls back when the active company disappears (membership removed)', () => {
    const { result, rerender } = renderActiveCompany([ALPHA, BETA]);
    act(() => {
      result.current.selectCompany(2);
    });
    rerender({ companies: [ALPHA] });

    expect(result.current.activeCompany).toBe(ALPHA);
    expect(getActiveCompanyPreference('partner', USER_ID)).toBeNull();
  });

  // Phase 03.4: a notification about one company names it in its link.
  describe('a company named in the address', () => {
    test('is selected over the remembered one, and leaves the address', () => {
      setActiveCompanyPreference('partner', USER_ID, 1);
      const { result } = renderActiveCompany(
        [ALPHA, BETA],
        'partner',
        '/en/partner?company=2&tab=x',
      );
      expect(result.current.activeCompany).toBe(BETA);
      expect(getActiveCompanyPreference('partner', USER_ID)).toBe(2);
      expect(result.current.search).toBe('?tab=x');
    });

    test('does not undo a later choice', () => {
      const { result } = renderActiveCompany(
        [ALPHA, BETA],
        'partner',
        '/en/partner?company=2',
      );
      act(() => {
        result.current.selectCompany(1);
      });
      expect(result.current.activeCompany).toBe(ALPHA);
    });

    test('waits for the list', () => {
      const { result, rerender } = renderActiveCompany(
        undefined,
        'manager',
        '/en/manager?company=2',
      );
      expect(result.current.activeCompanyId).toBeNull();
      rerender({ companies: [ALPHA, BETA] });
      expect(result.current.activeCompany).toBe(BETA);
    });

    test.each(['99', '-2', '2.5', 'abc', ''])(
      'is ignored when the person may not act for it or it is none (%j)',
      (value) => {
        const { result } = renderActiveCompany(
          [ALPHA, BETA],
          'partner',
          `/en/partner?company=${value}`,
        );
        expect(result.current.activeCompany).toBe(ALPHA);
        expect(getActiveCompanyPreference('partner', USER_ID)).toBeNull();
      },
    );
  });

  test('keeps the Partner and Manager selections independent', () => {
    setActiveCompanyPreference('partner', USER_ID, 2);
    const { result } = renderActiveCompany([ALPHA, BETA], 'manager');
    expect(result.current.activeCompanyId).toBe(1);
  });
});
