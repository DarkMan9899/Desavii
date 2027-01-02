import { describe, test, expect } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import useLocaleDrafts from './useLocaleDrafts.js';

/** Whether the browser would ask before the page is left. */
const isLeavingQuestioned = () =>
  !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

describe('useLocaleDrafts', () => {
  test('keeps each language apart and adds field to field', () => {
    const { result } = renderHook(() => useLocaleDrafts());
    act(() => result.current.changeDraft('hy', { title: 'Ա' }));
    act(() => result.current.changeDraft('hy', { body: 'Բ' }));
    act(() => result.current.changeDraft('en', { title: 'A' }));
    expect(result.current.drafts).toEqual({
      hy: { title: 'Ա', body: 'Բ' },
      en: { title: 'A' },
    });
  });

  test('the browser asks before leaving only while something is unsaved', () => {
    const { result, unmount } = renderHook(() => useLocaleDrafts());
    expect(isLeavingQuestioned()).toBe(false);
    act(() => result.current.changeDraft('ru', { title: 'А' }));
    expect(isLeavingQuestioned()).toBe(true);
    act(() => result.current.clearDraft('ru'));
    expect(result.current.drafts).toEqual({});
    expect(isLeavingQuestioned()).toBe(false);
    act(() => result.current.changeDraft('ru', { title: 'А' }));
    unmount();
    expect(isLeavingQuestioned()).toBe(false);
  });
});
