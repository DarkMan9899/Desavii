/**
 * What was typed for each language but not saved yet. An editor with one
 * tab per language keeps it here, outside the tabs, so looking at another
 * language never loses it; leaving the site while something is unsaved
 * makes the browser ask first.
 */

import { useCallback, useState } from 'react';
import useLeaveWarning from './useLeaveWarning.js';

export default function useLocaleDrafts() {
  const [drafts, setDrafts] = useState({});
  useLeaveWarning(Object.keys(drafts).length > 0);

  /** Adds changed fields to what is already typed for this language. */
  const changeDraft = useCallback((code, fields) => {
    setDrafts((current) => ({
      ...current,
      [code]: { ...current[code], ...fields },
    }));
  }, []);

  /** Forgets what was typed for this language, once it is saved. */
  const clearDraft = useCallback((code) => {
    setDrafts(({ [code]: saved, ...others }) => others);
  }, []);

  return { drafts, changeDraft, clearDraft };
}
