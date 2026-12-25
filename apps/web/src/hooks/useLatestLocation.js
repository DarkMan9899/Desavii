import { useCallback, useContext } from 'react';
import {
  UNSAFE_NavigationContext as NavigationContext,
  useLocation,
} from 'react-router-dom';

/**
 * useLatestLocation — returns a function that reads the router's latest
 * location at the moment it is called (TD-072).
 *
 * React Router commits every navigation as a React transition and every
 * page is lazy, so while the next page's code loads React keeps the previous
 * page on screen.
 * During that window `useLocation()`/`useParams()` still describe the page
 * being shown, but the URL — the destination the user already chose — has
 * moved on. Anything that builds a new URL from "where the user is" (the
 * language switcher) must read the latest one, or it sends the user back to
 * the page they just left.
 *
 * Call the returned function in event handlers, never during render: render
 * output must keep describing the page on screen.
 *
 * The router's navigator is the history object of `BrowserRouter`/
 * `MemoryRouter`, whose `location` is always the latest entry. A navigator
 * without one (a custom `<Router>`) falls back to the rendered location.
 */
export default function useLatestLocation() {
  const renderedLocation = useLocation();
  const { navigator } = useContext(NavigationContext);

  return useCallback(
    () => navigator.location ?? renderedLocation,
    [navigator, renderedLocation],
  );
}
