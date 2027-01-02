/**
 * Addresses inside the Moderator Workspace: `href('listings')`, or with the
 * filters the list should open with.
 */

import { useCallback } from 'react';
import { useParams } from 'react-router-dom';

export default function useModeratorHref() {
  const { locale } = useParams();
  return useCallback(
    (path = '', filters = undefined) => {
      const address = [`/${locale}/moderator`, path].filter(Boolean).join('/');
      return filters ? `${address}?${new URLSearchParams(filters)}` : address;
    },
    [locale],
  );
}
