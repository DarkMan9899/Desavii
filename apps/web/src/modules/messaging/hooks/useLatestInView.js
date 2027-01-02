/**
 * Keeps the newest message in view: a thread opens at its end, and follows
 * new messages for as long as the reader stays there. Someone reading older
 * messages is left where they are.
 *
 * @param {number | undefined} latestMessageId
 * @returns {{ref: object, onScroll: () => void}} for the scrolling element
 */

import { useCallback, useLayoutEffect, useRef } from 'react';

// Close enough to the end to count as reading the newest message.
const NEAR_END_PX = 80;

export default function useLatestInView(latestMessageId) {
  const ref = useRef(null);
  const isAtEnd = useRef(true);

  useLayoutEffect(() => {
    const element = ref.current;
    if (element && isAtEnd.current) element.scrollTop = element.scrollHeight;
  }, [latestMessageId]);

  const onScroll = useCallback(() => {
    const { scrollHeight, scrollTop, clientHeight } = ref.current;
    isAtEnd.current = scrollHeight - scrollTop - clientHeight <= NEAR_END_PX;
  }, []);

  return { ref, onScroll };
}
