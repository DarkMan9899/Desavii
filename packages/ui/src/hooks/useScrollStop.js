/**
 * Whether a box that scrolls sideways has to be a tab stop of its own. Its
 * content can be reached by keyboard when something in it takes the focus;
 * with nothing there, as in an empty table, only the box itself can. A box
 * that does not scroll is never one, so that it does not hold up the way
 * through the page.
 */

import { useCallback, useEffect, useState } from 'react';
import { FOCUSABLE_SELECTOR } from './useFocusTrap.js';

const isStopNeeded = (box) =>
  box.scrollWidth > box.clientWidth && !box.querySelector(FOCUSABLE_SELECTOR);

/** @param {{current: HTMLElement|null}} boxRef - the element that scrolls */
export default function useScrollStop(boxRef) {
  const [isStop, setIsStop] = useState(false);
  const measure = useCallback(
    () => setIsStop(isStopNeeded(boxRef.current)),
    [boxRef],
  );

  // What is in the box changes with a render, its room without one.
  useEffect(measure);
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(boxRef.current);
    return () => observer.disconnect();
  }, [boxRef, measure]);

  return isStop;
}
