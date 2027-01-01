import { describe, test, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import useAdminTab from './useAdminTab.js';

const TABS = ['categories', 'countries'];

const renderAt = (address) =>
  renderHook(() => ({ tab: useAdminTab(TABS), search: useLocation().search }), {
    // eslint-disable-next-line react/prop-types -- test wrapper
    wrapper: ({ children }) => (
      <MemoryRouter initialEntries={[address]}>{children}</MemoryRouter>
    ),
  }).result;

describe('useAdminTab', () => {
  test('opens the tab in the address, and the first one for none or an unknown one', () => {
    expect(renderAt('/?tab=countries').current.tab[0]).toBe('countries');
    expect(renderAt('/').current.tab[0]).toBe('categories');
    expect(renderAt('/?tab=nope').current.tab[0]).toBe('categories');
  });

  test('keeps the rest of the address, and leaves the default tab out of it', () => {
    const result = renderAt('/?keyword=a');
    act(() => result.current.tab[1]('countries'));
    expect(result.current.search).toBe('?keyword=a&tab=countries');
    act(() => result.current.tab[1]('categories'));
    expect(result.current.search).toBe('?keyword=a');
  });
});
