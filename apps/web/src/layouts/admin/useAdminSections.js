/** The Admin sections this person's platform permissions open. */

import { useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import useWorkspaceSections from '../workspace/useWorkspaceSections.js';
import {
  ADMIN_NAV_ITEMS,
  ADMIN_NAV_GROUP_ORDER,
  adminSectionHref,
  canOpenAdminSection,
} from '../adminNavigation.js';

const ADMIN_MAP = {
  items: ADMIN_NAV_ITEMS,
  groupOrder: ADMIN_NAV_GROUP_ORDER,
  groupLabelPrefix: 'admin.nav.groups',
  hrefOf: adminSectionHref,
};

export default function useAdminSections() {
  const { permissions } = useAuth();
  const canOpen = useCallback(
    (item) => canOpenAdminSection(item, permissions),
    [permissions],
  );
  return useWorkspaceSections(ADMIN_MAP, canOpen);
}
