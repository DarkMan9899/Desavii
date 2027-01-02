/**
 * Which of the person's companies a listing belongs to, read from the lists
 * of listings the server gives each company's members. The selected company
 * is asked first; the others only when the listing is not among its own.
 *
 * @returns {{companyId: number|null, title: string|undefined,
 *   isPending: boolean, isError: boolean, refetch: Function}} `companyId` is
 *   `null` for a listing of none of them; `title` is the one in the list,
 *   known before the listing itself is
 */

import { useQueries } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { usePartnerContext } from '../../../contexts/PartnerContext.jsx';
import { companyListingsQuery } from '../../listings/index.js';

export default function useCompanyOfListing(listingId) {
  const { i18n } = useTranslation();
  const { partnerships, activePartnerId } = usePartnerContext();
  const listingIn = (query) => query?.data?.find(({ id }) => id === listingId);

  const [own] = useQueries({
    queries: [companyListingsQuery(activePartnerId, i18n.language)],
  });
  const isOwn = Boolean(listingIn(own));
  const otherIds = partnerships
    .map(({ partner_id: id }) => id)
    .filter((id) => id !== activePartnerId);
  const others = useQueries({
    queries: otherIds.map((id) => ({
      ...companyListingsQuery(id, i18n.language),
      enabled: own.isSuccess && !isOwn,
    })),
  });

  const other = others.findIndex(listingIn);
  const companyId = isOwn ? activePartnerId : (otherIds[other] ?? null);
  const isUnknown = companyId === null;
  const failed = [own, ...others].find((query) => query.isError);

  return {
    companyId,
    title: listingIn(isOwn ? own : others[other])?.title,
    isPending:
      isUnknown && !failed && [own, ...others].some((query) => query.isPending),
    isError: isUnknown && Boolean(failed),
    refetch: () => failed?.refetch(),
  };
}
