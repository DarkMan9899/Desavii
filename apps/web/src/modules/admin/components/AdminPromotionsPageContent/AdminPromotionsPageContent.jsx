/**
 * AdminPromotionsPageContent — `/:locale/admin/promotions`. Paid places on
 * Home and at the top of a category: who has one, until when, and what the
 * promotion is waiting for. `?listingId=` ("Manage promotion" on a
 * listing's page) narrows the page to one listing.
 */

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Megaphone } from 'lucide-react';
import { Stack } from '@desavii/ui/components/layout';
import { Badge, Button } from '@desavii/ui/components/primitives';
import {
  PLACEMENT_CODES,
  useAdvertisementsQuery,
} from '../../../advertising/index.js';
import { getLocalizedTranslation } from '../../../listings/index.js';
import { useAdminListFilters } from '../../hooks/useAdminListFilters.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import { useAdminListingDetailQuery } from '../../queries/useAdminListingDetailQuery.js';
import { ADMIN_STATUS_KINDS, statusOptions } from '../../utils/adminStatus.js';
import ActionButtons from '../shared/ActionButtons.jsx';
import AdminFilters from '../shared/AdminFilters.jsx';
import AdminFilterSelect from '../shared/AdminFilterSelect.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminSearchField from '../shared/AdminSearchField.jsx';
import AdminSortSelect, { DEFAULT_SORT } from '../shared/AdminSortSelect.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import CreatePromotionDialog from './CreatePromotionDialog.jsx';
import ExtendPromotionDialog from './ExtendPromotionDialog.jsx';
import usePromotionActions from './usePromotionActions.js';

const DEFAULT_FILTERS = {
  keyword: '',
  listingId: '',
  placement: '',
  status: '',
  sort: DEFAULT_SORT,
};
const STATUSES = Object.keys(ADMIN_STATUS_KINDS.promotion.variants);
const ICON_SIZE = 18;

/** The one listing the page is narrowed to, once it is known. */
function useNarrowedListing(listingId) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { data } = useAdminListingDetailQuery(listingId);
  if (!data) return null;
  const translation = getLocalizedTranslation(data.translations, locale);
  return {
    id: data.id,
    name: translation?.title ?? t('admin.listingModeration.untitled'),
  };
}

export default function AdminPromotionsPageContent() {
  const { t } = useTranslation();
  const { formatDay, formatNumber } = useAdminFormat();
  const { filters, updateFilters, activeCount, clearFilters } =
    useAdminListFilters(DEFAULT_FILTERS);
  const listingId = Number(filters.listingId) || undefined;
  const listing = useNarrowedListing(listingId);
  const query = useAdvertisementsQuery({
    listingId,
    placementCode: filters.placement || undefined,
    statusCode: filters.status || undefined,
    keyword: filters.keyword || undefined,
    sort: filters.sort,
  });
  const promotions = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );
  const [isCreating, setIsCreating] = useState(false);
  const [extended, setExtended] = useState(null);
  const getActions = usePromotionActions({ onExtend: setExtended });

  const columns = [
    {
      key: 'listing',
      header: t('admin.promotions.columns.listing'),
      render: (row) => (
        <RecordLink kind="listing" id={row.listing_id}>
          {row.listing_title || t('admin.listingModeration.untitled')}
        </RecordLink>
      ),
    },
    {
      key: 'partner',
      header: t('admin.promotions.columns.partner'),
      render: (row) => (
        <RecordLink kind="partner" id={row.partner_id}>
          {row.partner_display_name}
        </RecordLink>
      ),
    },
    {
      key: 'placement',
      header: t('admin.promotions.columns.placement'),
      render: (row) => t(`advertising.placements.${row.placement_code}`),
    },
    {
      key: 'dates',
      header: t('admin.promotions.columns.dates'),
      isNoWrap: true,
      render: (row) => (
        <>
          {formatDay(row.start_date)} –<br />
          {formatDay(row.end_date)}
        </>
      ),
    },
    {
      key: 'priority',
      header: t('admin.promotions.columns.priority'),
      align: 'right',
      render: (row) => formatNumber(row.display_priority),
    },
    {
      key: 'status',
      header: t('admin.promotions.columns.status'),
      render: (row) => (
        <Stack gap="1" align="flex-start">
          <AdminStatusBadge kind="promotion" status={row.status_code} />
          <Badge
            size="sm"
            variant={row.payment_marked_paid_at ? 'success' : 'warning'}
            label={t(
              `admin.promotions.payment.${row.payment_marked_paid_at ? 'confirmed' : 'pending'}`,
            )}
          />
        </Stack>
      ),
    },
    {
      key: 'actions',
      header: '',
      render: (row) => <ActionButtons actions={getActions(row)} />,
    },
  ];

  return (
    <AdminPage
      title={t('admin.promotions.heading')}
      description={
        listing
          ? t('admin.promotions.onlyListing', { title: listing.name })
          : t('admin.promotions.description')
      }
      actions={
        <Button
          onClick={() => setIsCreating(true)}
          iconLeft={<Megaphone size={ICON_SIZE} aria-hidden="true" />}
        >
          {t('admin.promotions.create.openAction')}
        </Button>
      }
    >
      <AdminFilters
        search={
          <AdminSearchField
            label={t('admin.promotions.filters.keywordLabel')}
            placeholder={t('admin.promotions.filters.keywordPlaceholder')}
            value={filters.keyword}
            onSearch={(keyword) => updateFilters({ keyword })}
          />
        }
        activeCount={activeCount}
        onClear={clearFilters}
      >
        <AdminFilterSelect
          label={t('admin.promotions.filters.placementLabel')}
          allLabel={t('admin.promotions.filters.allPlacements')}
          options={Object.values(PLACEMENT_CODES).map((code) => ({
            value: code,
            label: t(`advertising.placements.${code}`),
          }))}
          value={filters.placement}
          onChange={(placement) => updateFilters({ placement })}
        />
        <AdminFilterSelect
          label={t('admin.promotions.filters.statusLabel')}
          allLabel={t('admin.promotions.filters.allStatuses')}
          options={statusOptions(t, 'promotion', STATUSES)}
          value={filters.status}
          onChange={(status) => updateFilters({ status })}
        />
        <AdminSortSelect
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />
      </AdminFilters>

      <AdminTable
        caption={t('admin.promotions.heading')}
        columns={columns}
        rows={promotions}
        query={query}
        emptyTitle={t('admin.promotions.emptyTitle')}
        emptyDescription={t('admin.promotions.emptyDescription')}
      />

      {isCreating && (
        <CreatePromotionDialog
          initialListing={listing}
          onClose={() => setIsCreating(false)}
        />
      )}
      {extended && (
        <ExtendPromotionDialog
          promotion={extended}
          onClose={() => setExtended(null)}
        />
      )}
    </AdminPage>
  );
}
