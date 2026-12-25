import { describe, expect, test } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import PropTypes from 'prop-types';
import {
  MemoryRouter,
  Router,
  UNSAFE_NavigationContext as NavigationContext,
} from 'react-router-dom';
import { useContext } from 'react';
import useLatestLocation from './useLatestLocation.js';

function inMemoryRouter(path) {
  function Wrapper({ children }) {
    return <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>;
  }
  Wrapper.propTypes = { children: PropTypes.node.isRequired };
  return Wrapper;
}

const NAVIGATOR_WITHOUT_LOCATION = {
  createHref: (to) => String(to),
  go: () => {},
  push: () => {},
  replace: () => {},
};

function RouterWithoutLiveLocation({ children }) {
  return (
    <Router location="/ru/partner" navigator={NAVIGATOR_WITHOUT_LOCATION}>
      {children}
    </Router>
  );
}
RouterWithoutLiveLocation.propTypes = { children: PropTypes.node.isRequired };

describe('useLatestLocation (TD-072)', () => {
  test('reads the router history at call time, not at render time', () => {
    const { result } = renderHook(
      () => ({
        getLatestLocation: useLatestLocation(),
        navigator: useContext(NavigationContext).navigator,
      }),
      { wrapper: inMemoryRouter('/en/manager?tab=1') },
    );

    expect(result.current.getLatestLocation()).toMatchObject({
      pathname: '/en/manager',
      search: '?tab=1',
    });

    // A getter handed out by an earlier render still reads the newest
    // entry — what a page left on screen by a pending transition holds.
    const staleGetter = result.current.getLatestLocation;
    act(() => result.current.navigator.push('/en/marketing'));
    expect(staleGetter().pathname).toBe('/en/marketing');
  });

  test('falls back to the rendered location for a navigator without one', () => {
    const { result } = renderHook(() => useLatestLocation(), {
      wrapper: RouterWithoutLiveLocation,
    });

    expect(result.current().pathname).toBe('/ru/partner');
  });
});
