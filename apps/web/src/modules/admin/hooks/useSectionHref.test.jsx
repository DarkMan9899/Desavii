import { describe, test, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import useSectionHref from './useSectionHref.js';
import { useAuth } from '../../../contexts/AuthContext.jsx';

vi.mock('../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

function sectionHref(permissions) {
  useAuth.mockReturnValue({ permissions });
  return renderHook(() => useSectionHref(), {
    // eslint-disable-next-line react/prop-types -- test wrapper
    wrapper: ({ children }) => (
      <MemoryRouter initialEntries={['/ru/admin']}>
        <Routes>
          <Route path="/:locale/admin" element={children} />
        </Routes>
      </MemoryRouter>
    ),
  }).result.current;
}

describe('useSectionHref', () => {
  test('gives an address in the current language, with its filters', () => {
    const href = sectionHref(['user.list']);
    expect(href('dashboard')).toBe('/ru/admin');
    expect(href('users')).toBe('/ru/admin/users');
    expect(href('users', { keyword: 'a&b' })).toBe(
      '/ru/admin/users?keyword=a%26b',
    );
  });

  test('gives none for a section this role cannot open', () => {
    expect(sectionHref([])('users')).toBeNull();
  });
});
