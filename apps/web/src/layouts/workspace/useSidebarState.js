/**
 * Which shape a workspace's sidebar has and which of its groups are open,
 * remembered in this browser. Until the person chooses, a screen too
 * narrow for wide tables starts with the icon-only shape. The group of the
 * page being opened always opens, even if the person had closed it —
 * otherwise the highlighted entry would be hidden.
 */

import { useCallback, useEffect, useState } from 'react';
import { readPreference, writePreference } from './displayPreferences.js';

const COLLAPSED = 'sidebarCollapsed';
const CLOSED_GROUPS = 'closedGroups';

function readClosedGroups(workspace) {
  const stored = readPreference(workspace, CLOSED_GROUPS, []);
  return Array.isArray(stored) ? stored : [];
}

export default function useSidebarState(
  workspace,
  activeGroupId,
  { isCompact = false } = {},
) {
  // `null`: the person has not chosen yet.
  const [chosen, setChosen] = useState(() =>
    readPreference(workspace, COLLAPSED, null),
  );
  const isCollapsed = typeof chosen === 'boolean' ? chosen : isCompact;
  const [closedGroups, setClosedGroups] = useState(() =>
    readClosedGroups(workspace),
  );

  const toggleCollapsed = useCallback(() => {
    setChosen(!isCollapsed);
  }, [isCollapsed]);
  const toggleGroup = useCallback((groupId) => {
    setClosedGroups((current) =>
      current.includes(groupId)
        ? current.filter((id) => id !== groupId)
        : [...current, groupId],
    );
  }, []);

  useEffect(() => {
    if (!activeGroupId) return;
    setClosedGroups((current) =>
      current.includes(activeGroupId)
        ? current.filter((id) => id !== activeGroupId)
        : current,
    );
  }, [activeGroupId]);

  useEffect(() => {
    if (typeof chosen === 'boolean')
      writePreference(workspace, COLLAPSED, chosen);
  }, [workspace, chosen]);
  useEffect(
    () => writePreference(workspace, CLOSED_GROUPS, closedGroups),
    [workspace, closedGroups],
  );

  return { isCollapsed, toggleCollapsed, closedGroups, toggleGroup };
}
