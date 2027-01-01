/**
 * Light or dark theme of a workspace; each one remembers its own.
 *
 * Follows the device until the person picks one, then remembers the pick
 * (`displayPreferences.js`). The theme is an attribute on `<html>`, not on
 * the layout, because dialogs, menus and messages are drawn outside it;
 * it is removed with the layout, so no page outside is ever themed.
 * The colors behind it are in `workspaceTheme.scss`.
 */

import { useCallback, useLayoutEffect, useState } from 'react';
import useMediaQuery from '../../hooks/useMediaQuery.js';
import { readPreference, writePreference } from './displayPreferences.js';

export const WORKSPACE_THEME_ATTRIBUTE = 'data-workspace-theme';
const PREFERENCE = 'theme';
const LIGHT = 'light';
const DARK = 'dark';

function readTheme(workspace) {
  const stored = readPreference(workspace, PREFERENCE, null);
  return stored === LIGHT || stored === DARK ? stored : null;
}

export default function useWorkspaceTheme(workspace) {
  const deviceIsDark = useMediaQuery('(prefers-color-scheme: dark)');
  const [chosen, setChosen] = useState(() => readTheme(workspace));
  const theme = chosen ?? (deviceIsDark ? DARK : LIGHT);

  // Before paint, so the page never flashes in the other theme.
  useLayoutEffect(() => {
    document.documentElement.setAttribute(WORKSPACE_THEME_ATTRIBUTE, theme);
    return () =>
      document.documentElement.removeAttribute(WORKSPACE_THEME_ATTRIBUTE);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    const next = theme === DARK ? LIGHT : DARK;
    writePreference(workspace, PREFERENCE, next);
    setChosen(next);
  }, [workspace, theme]);

  return { isDark: theme === DARK, toggleTheme };
}
