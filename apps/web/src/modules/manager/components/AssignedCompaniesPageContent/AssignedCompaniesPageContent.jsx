/**
 * AssignedCompaniesPageContent — `/:locale/manager/companies`. The
 * companies an administrator assigned to the manager: how each stands, and
 * the way into the pages of each.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import ListFilters from '../../../../components/workspace/ListFilters.jsx';
import MetricGrid from '../../../../components/workspace/MetricGrid.jsx';
import RecordCards from '../../../../components/workspace/RecordCards.jsx';
import SearchField from '../../../../components/workspace/SearchField.jsx';
import { useListFilters } from '../../../../hooks/useListFilters.js';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { useMyManagerDashboardQuery } from '../../../managers/index.js';
import { PartnerPage } from '../../../partner/index.js';
import AssignedCompanyCard from './AssignedCompanyCard.jsx';

const PREFIX = 'manager.companies';
const DEFAULT_FILTERS = { keyword: '' };

const sumOf = (companies, valueOf) =>
  companies.reduce((total, company) => total + valueOf(company), 0);

function findByName(companies, keyword, locale) {
  const wanted = keyword.trim().toLocaleLowerCase(locale);
  return companies.filter(({ display_name: name }) =>
    name.toLocaleLowerCase(locale).includes(wanted),
  );
}

export default function AssignedCompaniesPageContent() {
  const { t, i18n } = useTranslation();
  const { formatNumber } = useWorkspaceFormat();
  const { filters, updateFilters, activeCount, clearFilters } =
    useListFilters(DEFAULT_FILTERS);
  const query = useMyManagerDashboardQuery();
  const { data } = query;
  const found = useMemo(
    () => findByName(data?.companies ?? [], filters.keyword, i18n.language),
    [data, filters.keyword, i18n.language],
  );

  return (
    <PartnerPage
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`)}
    >
      {data ? (
        <>
          <MetricGrid
            metrics={[
              ['assigned', data.counts.companies],
              [
                'published',
                sumOf(
                  data.companies,
                  ({ listings }) => listings.by_status.PUBLISHED ?? 0,
                ),
              ],
              ['created', data.listings_created_count],
            ].map(([id, value]) => ({
              id,
              label: t(`${PREFIX}.figures.${id}`),
              value: formatNumber(value),
            }))}
          />
          {data.companies.length > 1 && (
            <ListFilters
              activeCount={activeCount}
              onClear={clearFilters}
              search={
                <SearchField
                  label={t(`${PREFIX}.search.label`)}
                  placeholder={t(`${PREFIX}.search.placeholder`)}
                  value={filters.keyword}
                  onSearch={(keyword) => updateFilters({ keyword })}
                />
              }
            />
          )}
          <RecordCards
            label={t(`${PREFIX}.heading`)}
            rows={found}
            query={query}
            emptyTitle={t(`${PREFIX}.search.empty`)}
            renderCard={(company) => <AssignedCompanyCard company={company} />}
          />
        </>
      ) : (
        <DetailState query={query} errorTitle={t(`${PREFIX}.error`)} />
      )}
    </PartnerPage>
  );
}
