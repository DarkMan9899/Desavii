/**
 * CompanyQueueContent — `/:locale/moderator/companies`. Opens on the
 * applications that wait for a decision, the longest waiting first; the
 * filters reach every other company.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import FilterSelect from '../../../../components/workspace/FilterSelect.jsx';
import ListFilters from '../../../../components/workspace/ListFilters.jsx';
import RecordTable from '../../../../components/workspace/RecordTable.jsx';
import SearchField from '../../../../components/workspace/SearchField.jsx';
import SortSelect from '../../../../components/workspace/SortSelect.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import { useListFilters } from '../../../../hooks/useListFilters.js';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { statusOptions } from '../../../../utils/recordStatus.js';
import {
  RecordLink,
  StaffPage,
  companyVisibility,
  useAdminPartnersQuery,
} from '../../../admin/index.js';
import { COMPANY_QUEUE } from '../../constants/queues.js';
import NameCell from '../shared/NameCell.jsx';

const DEFAULT_FILTERS = {
  keyword: '',
  moderationStatus: '',
  ...COMPANY_QUEUE,
};
const VERIFICATION_STATUSES = [
  'DRAFT',
  'PENDING',
  'NEEDS_CHANGES',
  'APPROVED',
  'REJECTED',
];
const VISIBILITY_STATUSES = ['PENDING', 'APPROVED', 'FLAGGED'];

export default function CompanyQueueContent() {
  const { t } = useTranslation();
  const { formatDateTime } = useWorkspaceFormat();
  const { filters, updateFilters, activeCount, clearFilters } =
    useListFilters(DEFAULT_FILTERS);
  const query = useAdminPartnersQuery(filters);
  const companies = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );
  const isQueue =
    filters.verificationStatus === COMPANY_QUEUE.verificationStatus;

  const columns = [
    {
      key: 'name',
      header: t('admin.partners.table.name'),
      render: (company) => (
        <NameCell detail={company.email}>
          <RecordLink kind="partner" id={company.id}>
            {company.display_name}
          </RecordLink>
        </NameCell>
      ),
    },
    {
      key: 'changed',
      header: t('moderator.common.lastChange'),
      render: (company) => formatDateTime(company.updated_at),
    },
    {
      key: 'application',
      header: t('moderator.companies.application'),
      render: (company) => (
        <StatusBadge
          kind="partnerVerification"
          status={company.verification_status}
        />
      ),
    },
    {
      key: 'visibility',
      header: t('admin.partners.table.moderation'),
      render: (company) => (
        <StatusBadge
          kind="partnerModeration"
          status={companyVisibility(company)}
        />
      ),
    },
  ];

  return (
    <StaffPage
      title={t('moderator.nav.companies')}
      description={t('moderator.companies.description')}
    >
      <ListFilters
        activeCount={activeCount}
        onClear={clearFilters}
        search={
          <SearchField
            label={t('moderator.companies.search')}
            placeholder={t('admin.partners.filters.keywordPlaceholder')}
            value={filters.keyword}
            onSearch={(keyword) => updateFilters({ keyword })}
          />
        }
      >
        <FilterSelect
          label={t('moderator.companies.application')}
          allLabel={t('moderator.companies.allApplications')}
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
        <FilterSelect
          label={t('admin.partners.filters.moderationLabel')}
          allLabel={t('moderator.companies.anyVisibility')}
          options={statusOptions(t, 'partnerModeration', VISIBILITY_STATUSES)}
          value={filters.moderationStatus}
          onChange={(moderationStatus) => updateFilters({ moderationStatus })}
        />
        <SortSelect
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />
      </ListFilters>

      <RecordTable
        caption={t('moderator.nav.companies')}
        columns={columns}
        rows={companies}
        query={query}
        emptyTitle={t(
          isQueue ? 'moderator.companies.empty' : 'moderator.companies.none',
        )}
        emptyDescription={t(
          activeCount > 0
            ? 'admin.partners.empty.description'
            : 'moderator.common.emptyNote',
        )}
      />
    </StaffPage>
  );
}
