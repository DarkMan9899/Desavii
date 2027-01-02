/**
 * AdminListingModerationPageContent — `/:locale/admin/listings`. Every
 * listing on the marketplace, opening on the ones waiting for a decision
 * (`PENDING_REVIEW`: submitted by their partner, unlike a draft whose
 * moderation is also still pending). Each row offers the decisions its
 * status allows.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Stack } from '@desavii/ui/components/layout';
import { ListingLifecycleStatus } from '../../../listings/index.js';
import { useAdminListFilters } from '../../hooks/useAdminListFilters.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import useListingModeration from '../../hooks/useListingModeration.jsx';
import { useAdminListingsQuery } from '../../queries/useAdminListingsQuery.js';
import { statusOptions } from '../../utils/adminStatus.js';
import ActionButtons from '../shared/ActionButtons.jsx';
import AdminFilters from '../shared/AdminFilters.jsx';
import AdminFilterSelect from '../shared/AdminFilterSelect.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminSearchField from '../shared/AdminSearchField.jsx';
import AdminSortSelect, { DEFAULT_SORT } from '../shared/AdminSortSelect.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import CompanyScope from './CompanyScope.jsx';

const DEFAULT_FILTERS = {
  keyword: '',
  moderationStatus: '',
  status: 'PENDING_REVIEW',
  lifecycleFilter: '',
  // Given by the company's own page.
  partnerId: '',
  sort: DEFAULT_SORT,
};
const STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'PUBLISHED',
  'UNPUBLISHED',
  'ARCHIVED',
];
const MODERATION_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'FLAGGED'];
const LIFECYCLE_STATES = ['ACTIVE', 'EXPIRING_SOON', 'EXPIRED_FROZEN'];

export default function AdminListingModerationPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatDate } = useAdminFormat();
  const { getActions, dialog } = useListingModeration();
  const { filters, updateFilters, activeCount, clearFilters } =
    useAdminListFilters(DEFAULT_FILTERS);
  const query = useAdminListingsQuery(filters);
  const listings = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );

  const columns = [
    {
      key: 'title',
      header: t('admin.listingModeration.table.title'),
      render: (listing) => (
        <RecordLink kind="listing" id={listing.id}>
          {listing.title || t('admin.listingModeration.untitled')}
        </RecordLink>
      ),
    },
    {
      key: 'type',
      header: t('admin.listingDetail.typeLabel'),
      render: (listing) =>
        t(`listings.type.${listing.listing_type}`, {
          defaultValue: listing.listing_type,
        }),
    },
    {
      key: 'partner',
      header: t('admin.listingModeration.table.partner'),
      render: (listing) => (
        <RecordLink kind="partner" id={listing.partner_id}>
          {listing.partner_display_name}
        </RecordLink>
      ),
    },
    {
      key: 'created',
      header: t('admin.listingModeration.table.created'),
      isNoWrap: true,
      render: (listing) => formatDate(listing.created_at),
    },
    {
      key: 'status',
      header: t('admin.listingModeration.table.status'),
      render: (listing) => (
        <Stack gap="1" align="flex-start">
          <AdminStatusBadge kind="listing" status={listing.status} />
          <ListingLifecycleStatus listing={listing} locale={locale} />
        </Stack>
      ),
    },
    {
      key: 'moderation',
      header: t('admin.listingModeration.table.moderation'),
      render: (listing) => (
        <AdminStatusBadge
          kind="listingModeration"
          status={listing.moderation_status}
        />
      ),
    },
    {
      key: 'actions',
      header: '',
      render: (listing) => <ActionButtons actions={getActions(listing)} />,
    },
  ];

  return (
    <AdminPage
      title={t('admin.listingModeration.heading')}
      description={t('admin.listingModeration.description')}
    >
      <AdminFilters
        activeCount={activeCount}
        onClear={clearFilters}
        search={
          <AdminSearchField
            label={t('admin.listingModeration.filters.keywordLabel')}
            placeholder={t(
              'admin.listingModeration.filters.keywordPlaceholder',
            )}
            value={filters.keyword}
            onSearch={(keyword) => updateFilters({ keyword })}
          />
        }
      >
        <AdminFilterSelect
          label={t('admin.listingModeration.filters.statusLabel')}
          allLabel={t('admin.listingModeration.filters.statusAll')}
          options={statusOptions(t, 'listing', STATUSES)}
          value={filters.status}
          onChange={(status) => updateFilters({ status })}
        />
        <AdminFilterSelect
          label={t('admin.listingModeration.filters.moderationLabel')}
          allLabel={t('admin.listingModeration.filters.moderationAll')}
          options={statusOptions(t, 'listingModeration', MODERATION_STATUSES)}
          value={filters.moderationStatus}
          onChange={(moderationStatus) => updateFilters({ moderationStatus })}
        />
        <AdminFilterSelect
          label={t('admin.listingModeration.filters.lifecycleLabel')}
          allLabel={t('admin.listingModeration.filters.lifecycleAll')}
          options={LIFECYCLE_STATES.map((state) => ({
            value: state,
            label: t(`admin.listingModeration.filters.lifecycle.${state}`),
          }))}
          value={filters.lifecycleFilter}
          onChange={(lifecycleFilter) => updateFilters({ lifecycleFilter })}
        />
        <AdminSortSelect
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />
      </AdminFilters>
      {filters.partnerId !== '' && (
        <CompanyScope
          partnerId={filters.partnerId}
          onClear={() => updateFilters({ partnerId: '' })}
        />
      )}

      <AdminTable
        caption={t('admin.listingModeration.heading')}
        columns={columns}
        rows={listings}
        query={query}
        emptyTitle={t('admin.listingModeration.empty.title')}
        emptyDescription={t('admin.listingModeration.empty.description')}
      />
      {dialog}
    </AdminPage>
  );
}
