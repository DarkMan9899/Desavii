/** Listings found by title or company, as choices for a `RecordPicker`. */

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { statusLabelKey } from '../utils/adminStatus.js';
import { useAdminListingsQuery } from '../queries/useAdminListingsQuery.js';

export default function useListingOptions() {
  const { t } = useTranslation();
  const [keyword, setKeyword] = useState('');
  const query = useAdminListingsQuery({ keyword });

  const options = useMemo(
    () =>
      (query.data?.pages[0]?.results ?? []).map((listing) => ({
        id: listing.id,
        name: listing.title || t('admin.listingModeration.untitled'),
        detail: [
          listing.partner_display_name,
          `#${listing.id}`,
          t(statusLabelKey('listing', listing.status)),
        ].join(' · '),
      })),
    [query.data, t],
  );

  // Everything a `RecordPicker` needs to search listings.
  return {
    searchLabel: t('admin.listingModeration.filters.keywordLabel'),
    searchPlaceholder: t('admin.listingModeration.filters.keywordPlaceholder'),
    keyword,
    onSearch: setKeyword,
    query,
    options,
    emptyText: t('admin.listingPicker.empty'),
  };
}
