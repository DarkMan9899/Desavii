/**
 * Addresses inside the Admin workspace for the person who is signed in:
 * `null` for a section their role cannot open, by the same rule the sidebar
 * and the page guard use.
 */

import { useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import {
  ADMIN_NAV_ITEMS,
  adminSectionHref,
  canOpenAdminSection,
} from '../../../layouts/adminNavigation.js';

export default function useSectionHref() {
  const { locale } = useParams();
  const { permissions } = useAuth();

  return useCallback(
    (sectionId, filters = undefined) => {
      const section = ADMIN_NAV_ITEMS.find(({ id }) => id === sectionId);
      if (!canOpenAdminSection(section, permissions)) return null;
      const search = new URLSearchParams(filters).toString();
      const href = adminSectionHref(locale, section);
      return search ? `${href}?${search}` : href;
    },
    [locale, permissions],
  );
}
