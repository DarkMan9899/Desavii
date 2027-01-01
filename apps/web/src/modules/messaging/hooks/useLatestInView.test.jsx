import { describe, test, expect } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import useLatestInView from './useLatestInView.js';

/** The hook on a thread 1000 high, of which 200 are in view. */
function openThread(messageId) {
  const thread = { scrollHeight: 1000, clientHeight: 200, scrollTop: 0 };
  const view = renderHook(
    ({ id }) => {
      const latest = useLatestInView(id);
      latest.ref.current = thread;
      return latest;
    },
    { initialProps: { id: messageId } },
  );
  return {
    thread,
    scrollTo(top) {
      thread.scrollTop = top;
      act(() => view.result.current.onScroll());
    },
    receive(id) {
      thread.scrollHeight += 100;
      view.rerender({ id });
    },
  };
}

describe('useLatestInView', () => {
  test('opens at the newest message', () => {
    expect(openThread(1).thread.scrollTop).toBe(1000);
  });

  test('follows new messages while the reader is at the end', () => {
    const { thread, scrollTo, receive } = openThread(1);
    scrollTo(760);
    receive(2);
    expect(thread.scrollTop).toBe(1100);
  });

  test('leaves someone who reads older messages where they are', () => {
    const { thread, scrollTo, receive } = openThread(1);
    scrollTo(300);
    receive(2);
    expect(thread.scrollTop).toBe(300);
  });
});
