/**
 * AdminPartnersPageContent — `/:locale/admin/partners`. Every company on
 * the marketplace: whether its application is approved, whether it is
 * visible, how many listings it has. Hiding or restoring a company works
 * from the list; reviewing an application happens on the company's page.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdminListFilters } from '../../hooks/useAdminListFilters.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import usePartnerModerationAction from '../../hooks/usePartnerModerationAction.js';
import SuspendCompanyDialog from '../shared/SuspendCompanyDialog.jsx';
import { companyVisibility } from '../../utils/companyVisibility.js';
import { useAdminPartnersQuery } from '../../queries/useAdminPartnersQuery.js';
import { statusOptions } from '../../utils/adminStatus.js';
import ActionButton from '../shared/ActionButton.jsx';
import AdminFilters from '../shared/AdminFilters.jsx';
import AdminFilterSelect from '../shared/AdminFilterSelect.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminSearchField from '../shared/AdminSearchField.jsx';
import AdminSortSelect, { DEFAULT_SORT } from '../shared/AdminSortSelect.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import RecordLink from '../shared/RecordLink.jsx';

const DEFAULT_FILTERS = {
  keyword: '',
  verificationStatus: '',
  moderationStatus: '',
  sort: DEFAULT_SORT,
};
const VERIFICATION_STATUSES = [
  'DRAFT',
  'PENDING',
  'NEEDS_CHANGES',
  'APPROVED',
  'REJECTED',
];
const MODERATION_STATUSES = ['PENDING', 'APPROVED', 'FLAGGED'];

export default function AdminPartnersPageContent() {
  const { t } = useTranslation();
  const { formatDate, formatNumber } = useAdminFormat();
  const { getModerationAction, suspending, suspend, cancelSuspension } =
    usePartnerModerationAction();
  const { filters, updateFilters, activeCount, clearFilters } =
    useAdminListFilters(DEFAULT_FILTERS);
  const query = useAdminPartnersQuery(filters);
  const partners = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );

  const columns = [
    {
      key: 'name',
      header: t('admin.partners.table.name'),
      render: (partner) => (
        <RecordLink kind="partner" id={partner.id}>
          {partner.display_name}
        </RecordLink>
      ),
    },
    { key: 'email', header: t('admin.partners.table.email') },
    {
      key: 'verification',
      header: t('admin.partners.table.verification'),
      render: (partner) => (
        <AdminStatusBadge
          kind="partnerVerification"
          status={partner.verification_status}
        />
      ),
    },
    {
      key: 'moderation',
      header: t('admin.partners.table.moderation'),
      render: (partner) => (
        <AdminStatusBadge
          kind="partnerModeration"
          status={companyVisibility(partner)}
        />
      ),
    },
    {
      key: 'listings',
      header: t('admin.partners.table.listings'),
      align: 'right',
      render: (partner) => formatNumber(partner.listing_count),
    },
    {
      key: 'registered',
      header: t('admin.partners.table.registered'),
      isNoWrap: true,
      render: (partner) => formatDate(partner.created_at),
    },
    {
      key: 'actions',
      header: '',
      render: (partner) => (
        <ActionButton action={getModerationAction(partner)} />
      ),
    },
  ];

  return (
    <AdminPage
      title={t('admin.partners.heading')}
      description={t('admin.partners.description')}
    >
      <AdminFilters
        activeCount={activeCount}
        onClear={clearFilters}
        search={
          <AdminSearchField
            label={t('admin.partners.filters.keywordLabel')}
            placeholder={t('admin.partners.filters.keywordPlaceholder')}
            value={filters.keyword}
            onSearch={(keyword) => updateFilters({ keyword })}
          />
        }
      >
        <AdminFilterSelect
          label={t('admin.partners.filters.verificationLabel')}
          allLabel={t('admin.partners.filters.verificationAll')}
          options={statusOptions(
            t,
            'partnerVerification',
            VERIFICATION_STATUSES,
          )}
          value={filters.verificationStatus}
          onChange={(verificationStatus) =>
            updateFilters({ verificationStatus })
          }
        />
        <AdminFilterSelect
          label={t('admin.partners.filters.moderationLabel')}
          allLabel={t('admin.partners.filters.moderationAll')}
          options={statusOptions(t, 'partnerModeration', MODERATION_STATUSES)}
          value={filters.moderationStatus}
          onChange={(moderationStatus) => updateFilters({ moderationStatus })}
        />
        <AdminSortSelect
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />
      </AdminFilters>

      <AdminTable
        caption={t('admin.partners.heading')}
        columns={columns}
        rows={partners}
        query={query}
        emptyTitle={t('admin.partners.empty.title')}
        emptyDescription={t('admin.partners.empty.description')}
      />
      {suspending && (
        <SuspendCompanyDialog
          company={suspending}
          onSuspend={suspend}
          onClose={cancelSuspension}
        />
      )}
    </AdminPage>
  );
}
