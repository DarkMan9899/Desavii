import { describe, expect, test, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import useAlignActiveCompany from './useAlignActiveCompany.js';

describe('useAlignActiveCompany (apps/web/src/hooks)', () => {
  test('asks to switch to the company that owns the loaded resource', () => {
    const selectCompany = vi.fn(() => true);
    renderHook(() => useAlignActiveCompany(5, 3, selectCompany));
    expect(selectCompany).toHaveBeenCalledWith(5);
  });

  test('does nothing when the resource already belongs to the active company', () => {
    const selectCompany = vi.fn(() => true);
    renderHook(() => useAlignActiveCompany(3, 3, selectCompany));
    expect(selectCompany).not.toHaveBeenCalled();
  });

  test('does nothing before the resource has loaded', () => {
    const selectCompany = vi.fn(() => true);
    renderHook(() => useAlignActiveCompany(undefined, 3, selectCompany));
    expect(selectCompany).not.toHaveBeenCalled();
  });

  test('a refused company (not one of the user’s) is asked once, not in a loop', () => {
    const selectCompany = vi.fn(() => false);
    const { rerender } = renderHook(() =>
      useAlignActiveCompany(99, 3, selectCompany),
    );
    rerender();
    rerender();
    expect(selectCompany).toHaveBeenCalledTimes(1);
  });
});
