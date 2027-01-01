/**
 * BookingsByCompanyPageContent — `/:locale/manager/bookings-by-company`.
 * The bookings of every assigned company side by side: how many each
 * received, how they ended, for which listings, and what they were worth in
 * each currency. Counted by the API over the current assignments; the
 * selected company changes nothing here, so the page has its own filter.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import DateRangeField from '../../../../components/workspace/DateRangeField.jsx';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import FilterSelect from '../../../../components/workspace/FilterSelect.jsx';
import ListFilters from '../../../../components/workspace/ListFilters.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import { useListFilters } from '../../../../hooks/useListFilters.js';
import { statusOptions } from '../../../../utils/recordStatus.js';
import { BOOKING_STATUS_KEYS } from '../../../bookings/index.js';
import { useMyManagerAnalyticsQuery } from '../../../managers/index.js';
import { PartnerPage } from '../../../partner/index.js';
import BookingFigures from './BookingFigures.jsx';

const PREFIX = 'manager.bookingsByCompany';
const DEFAULT_FILTERS = { companyId: '', status: '', from: '', to: '' };
// A booking reaches the company as a request, never as a draft.
const STATUSES = BOOKING_STATUS_KEYS.filter((status) => status !== 'DRAFT');

export default function BookingsByCompanyPageContent() {
  const { t } = useTranslation();
  const { partnerships } = usePartnerContext();
  const { filters, updateFilters, activeCount, clearFilters } =
    useListFilters(DEFAULT_FILTERS);
  const request = useMemo(
    () => ({
      companyId: filters.companyId || undefined,
      statusCode: filters.status || undefined,
      dateFrom: filters.from || undefined,
      dateTo: filters.to || undefined,
    }),
    [filters],
  );
  const query = useMyManagerAnalyticsQuery(request);

  return (
    <PartnerPage
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`)}
    >
      <ListFilters activeCount={activeCount} onClear={clearFilters}>
        {partnerships.length > 1 && (
          <FilterSelect
            label={t(`${PREFIX}.filters.company`)}
            allLabel={t(`${PREFIX}.filters.allCompanies`)}
            options={partnerships.map((company) => ({
              value: String(company.partner_id),
              label: company.display_name,
            }))}
            value={filters.companyId}
            onChange={(companyId) => updateFilters({ companyId })}
          />
        )}
        <FilterSelect
          label={t('partner.bookings.filters.statusLabel')}
          allLabel={t('partner.bookings.filters.statusAll')}
          options={statusOptions(t, 'booking', STATUSES)}
          value={filters.status}
          onChange={(status) => updateFilters({ status })}
        />
        <DateRangeField
          label={t('partner.bookings.filters.createdLabel')}
          from={filters.from}
          to={filters.to}
          onChange={(days) => updateFilters(days)}
        />
      </ListFilters>

      {query.data ? (
        <BookingFigures
          figures={query.data}
          isUpdating={query.isPlaceholderData}
        />
      ) : (
        <DetailState query={query} errorTitle={t(`${PREFIX}.error`)} />
      )}
    </PartnerPage>
  );
}
