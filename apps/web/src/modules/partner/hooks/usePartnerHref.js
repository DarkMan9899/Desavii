/**
 * Addresses of company pages, in the current language and in the workspace
 * the reader is in (`/partner` or `/manager`):
 * `partnerHref('bookings', { status: 'CONFIRMED' })`. The company is never
 * part of an address: it is the one selected in the header.
 */

import { useCallback } from 'react';
import { useParams } from 'react-router-dom';
import useCompanyWorkspace from '../../../hooks/useCompanyWorkspace.js';

export default function usePartnerHref() {
  const { locale } = useParams();
  const workspace = useCompanyWorkspace();

  return useCallback(
    (path = '', filters = undefined) => {
      const query = filters ? `?${new URLSearchParams(filters)}` : '';
      return `/${locale}/${workspace}${path && `/${path}`}${query}`;
    },
    [locale, workspace],
  );
}
