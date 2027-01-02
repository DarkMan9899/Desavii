/**
 * ListingQueueContent — `/:locale/moderator/listings`. Opens on what waits
 * for a decision, the longest waiting first; the filters reach every other
 * listing. Deciding happens on the listing's own page, after reading it.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import FilterSelect from '../../../../components/workspace/FilterSelect.jsx';
import ListFilters from '../../../../components/workspace/ListFilters.jsx';
import RecordTable from '../../../../components/workspace/RecordTable.jsx';
import SearchField from '../../../../components/workspace/SearchField.jsx';
import SortSelect from '../../../../components/workspace/SortSelect.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import { useListFilters } from '../../../../hooks/useListFilters.js';
import useWorkspaceFormat, {
  EMPTY_VALUE,
} from '../../../../hooks/useWorkspaceFormat.js';
import { statusOptions } from '../../../../utils/recordStatus.js';
import {
  RecordLink,
  StaffPage,
  useAdminListingsQuery,
} from '../../../admin/index.js';
import { useListingCategoriesQuery } from '../../../listings/index.js';
import { LISTING_QUEUE } from '../../constants/queues.js';
import NameCell from '../shared/NameCell.jsx';
import CompanyFilter from './CompanyFilter.jsx';

const DEFAULT_FILTERS = {
  keyword: '',
  moderationStatus: '',
  categoryId: '',
  partnerId: '',
  ...LISTING_QUEUE,
};
const STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'PUBLISHED',
  'UNPUBLISHED',
  'ARCHIVED',
];
const MODERATION_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'FLAGGED'];

export default function ListingQueueContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatDateTime } = useWorkspaceFormat();
  const { filters, updateFilters, activeCount, clearFilters } =
    useListFilters(DEFAULT_FILTERS);
  const query = useAdminListingsQuery(filters);
  const { data: categories = [] } = useListingCategoriesQuery(locale);
  const listings = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );
  const isQueue = filters.status === LISTING_QUEUE.status;

  const columns = [
    {
      key: 'title',
      header: t('admin.listingModeration.table.title'),
      render: (listing) => (
        <NameCell
          detail={t(`listings.type.${listing.listing_type}`, {
            defaultValue: listing.listing_type,
          })}
        >
          <RecordLink kind="listing" id={listing.id}>
            {listing.title || t('admin.listingModeration.untitled')}
          </RecordLink>
        </NameCell>
      ),
    },
    {
      key: 'company',
      header: t('admin.listingDetail.partner.heading'),
      render: (listing) => (
        <RecordLink kind="partner" id={listing.partner_id}>
          {listing.partner_display_name ?? EMPTY_VALUE}
        </RecordLink>
      ),
    },
    {
      key: 'changed',
      header: t('moderator.common.lastChange'),
      render: (listing) => formatDateTime(listing.updated_at),
    },
    {
      key: 'status',
      header: t('admin.listingModeration.table.status'),
      render: (listing) => (
        <StatusBadge kind="listing" status={listing.status} />
      ),
    },
    {
      key: 'moderation',
      header: t('moderator.common.decision'),
      render: (listing) => (
        <StatusBadge
          kind="listingModeration"
          status={listing.moderation_status}
        />
      ),
    },
  ];

  return (
    <StaffPage
      title={t('moderator.nav.listings')}
      description={t('moderator.listings.description')}
    >
      <ListFilters
        activeCount={activeCount}
        onClear={clearFilters}
        search={
          <SearchField
            label={t('admin.listingModeration.filters.keywordLabel')}
            placeholder={t('moderator.listings.searchPlaceholder')}
            value={filters.keyword}
            onSearch={(keyword) => updateFilters({ keyword })}
          />
        }
      >
        <FilterSelect
          label={t('admin.listingModeration.filters.statusLabel')}
          allLabel={t('admin.listingModeration.filters.statusAll')}
          options={statusOptions(t, 'listing', STATUSES)}
          value={filters.status}
          onChange={(status) => updateFilters({ status })}
        />
        <FilterSelect
          label={t('moderator.common.decision')}
          allLabel={t('moderator.common.allDecisions')}
          options={statusOptions(t, 'listingModeration', MODERATION_STATUSES)}
          value={filters.moderationStatus}
          onChange={(moderationStatus) => updateFilters({ moderationStatus })}
        />
        <FilterSelect
          label={t('moderator.listings.category')}
          allLabel={t('moderator.listings.allCategories')}
          options={categories.map(({ id, name }) => ({
            value: String(id),
            label: name,
          }))}
          value={filters.categoryId}
          onChange={(categoryId) => updateFilters({ categoryId })}
        />
        <SortSelect
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />
        <CompanyFilter
          partnerId={filters.partnerId}
          onChange={(partnerId) => updateFilters({ partnerId })}
        />
      </ListFilters>

      <RecordTable
        caption={t('moderator.nav.listings')}
        columns={columns}
        rows={listings}
        query={query}
        emptyTitle={t(
          isQueue
            ? 'moderator.listings.empty'
            : 'admin.listingModeration.empty.title',
        )}
        emptyDescription={t(
          activeCount > 0
            ? 'admin.listingModeration.empty.description'
            : 'moderator.common.emptyNote',
        )}
      />
    </StaffPage>
  );
}
