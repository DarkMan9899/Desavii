import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import useWorkspaceTheme, {
  WORKSPACE_THEME_ATTRIBUTE,
} from './useWorkspaceTheme.js';

const shownTheme = () =>
  document.documentElement.getAttribute(WORKSPACE_THEME_ATTRIBUTE);

function deviceIsDark(isDark) {
  vi.spyOn(window, 'matchMedia').mockImplementation((media) => ({
    media,
    matches: isDark && media.includes('dark'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

describe('useWorkspaceTheme', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  test('follows the device until the person picks a theme', () => {
    deviceIsDark(true);
    const { result } = renderHook(() => useWorkspaceTheme('admin'));
    expect(result.current.isDark).toBe(true);
    expect(shownTheme()).toBe('dark');
  });

  test('the pick outweighs the device and is remembered', () => {
    deviceIsDark(true);
    const first = renderHook(() => useWorkspaceTheme('admin'));
    act(() => first.result.current.toggleTheme());
    expect(shownTheme()).toBe('light');
    first.unmount();
    expect(
      renderHook(() => useWorkspaceTheme('admin')).result.current.isDark,
    ).toBe(false);
  });

  test('leaving the workspace takes the theme off the page', () => {
    deviceIsDark(false);
    const { unmount } = renderHook(() => useWorkspaceTheme('admin'));
    expect(shownTheme()).toBe('light');
    unmount();
    expect(shownTheme()).toBeNull();
  });

  test('an unknown stored theme is ignored', () => {
    deviceIsDark(false);
    window.localStorage.setItem('desavii.admin.theme', '"neon"');
    renderHook(() => useWorkspaceTheme('admin'));
    expect(shownTheme()).toBe('light');
  });
});
