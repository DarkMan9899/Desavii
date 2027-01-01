import { describe, test, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import useSidebarState from './useSidebarState.js';

const COLLAPSED_KEY = 'desavii.admin.sidebarCollapsed';

const render = (activeGroupId, options) =>
  renderHook(
    (props) => useSidebarState('admin', props.activeGroupId, props.options),
    {
      initialProps: { activeGroupId, options },
    },
  );

describe('useSidebarState', () => {
  beforeEach(() => window.localStorage.clear());

  test('until the person chooses, the shape follows the screen and nothing is stored', () => {
    const { result, rerender } = render('people', { isCompact: true });
    expect(result.current.isCollapsed).toBe(true);
    rerender({ activeGroupId: 'people', options: { isCompact: false } });
    expect(result.current.isCollapsed).toBe(false);
    expect(window.localStorage.getItem(COLLAPSED_KEY)).toBeNull();
  });

  test('a choice outweighs the screen and is remembered', () => {
    const first = render('people', { isCompact: true });
    act(() => first.result.current.toggleCollapsed());
    expect(first.result.current.isCollapsed).toBe(false);
    first.unmount();

    const second = render('people', { isCompact: true });
    expect(second.result.current.isCollapsed).toBe(false);
  });

  test('closed groups are remembered', () => {
    const first = render('people');
    act(() => first.result.current.toggleGroup('system'));
    first.unmount();
    expect(render('people').result.current.closedGroups).toEqual(['system']);
  });

  test('the group of the page being opened opens, and can be closed again', () => {
    const { result, rerender } = render('people');
    act(() => result.current.toggleGroup('system'));
    rerender({ activeGroupId: 'system' });
    expect(result.current.closedGroups).toEqual([]);
    act(() => result.current.toggleGroup('system'));
    expect(result.current.closedGroups).toEqual(['system']);
  });

  test('a stored value of the wrong kind is ignored', () => {
    window.localStorage.setItem('desavii.admin.closedGroups', '"system"');
    expect(render('people').result.current.closedGroups).toEqual([]);
  });
});
