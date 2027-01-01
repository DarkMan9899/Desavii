/**
 * PartnerBookingsPageContent — `/:locale/partner/bookings`. The company's
 * bookings: the usual questions one press away (what waits for an answer,
 * who comes today and next), and any booking by guest, reference, listing,
 * status or days.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import ChoiceButtons from '../../../../components/workspace/ChoiceButtons.jsx';
import DateRangeField from '../../../../components/workspace/DateRangeField.jsx';
import FilterSelect from '../../../../components/workspace/FilterSelect.jsx';
import ListFilters from '../../../../components/workspace/ListFilters.jsx';
import SearchField from '../../../../components/workspace/SearchField.jsx';
import SortSelect, {
  DEFAULT_SORT,
} from '../../../../components/workspace/SortSelect.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import { useListFilters } from '../../../../hooks/useListFilters.js';
import { getBusinessToday } from '../../../../utils/businessDate.js';
import { statusOptions } from '../../../../utils/recordStatus.js';
import {
  BOOKING_STATUS_KEYS,
  usePartnerBookingsQuery,
} from '../../../bookings/index.js';
import ListingFilter from '../shared/ListingFilter.jsx';
import PartnerPage from '../shared/PartnerPage.jsx';
import BookingsTable from './BookingsTable.jsx';
import { activeBookingView, bookingViews } from './bookingViews.js';

const PREFIX = 'partner.bookings';
const PAGE_SIZE = 20;
const DEFAULT_FILTERS = {
  keyword: '',
  status: '',
  listingId: '',
  from: '',
  to: '',
  createdFrom: '',
  createdTo: '',
  sort: DEFAULT_SORT,
};
// A booking reaches the company as a request, never as a draft.
const STATUSES = BOOKING_STATUS_KEYS.filter((status) => status !== 'DRAFT');

export default function PartnerBookingsPageContent() {
  const { t } = useTranslation();
  const { activePartnerId } = usePartnerContext();
  const { filters, updateFilters, activeCount, clearFilters } =
    useListFilters(DEFAULT_FILTERS);
  const query = usePartnerBookingsQuery({
    partnerId: activePartnerId,
    limit: PAGE_SIZE,
    ...filters,
  });
  const bookings = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );
  const views = bookingViews(getBusinessToday());

  return (
    <PartnerPage
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`)}
    >
      <ChoiceButtons
        label={t(`${PREFIX}.views.label`)}
        choices={views.map(({ id }) => ({
          id,
          label: t(`${PREFIX}.views.${id}`),
        }))}
        chosen={activeBookingView(views, filters)}
        onChoose={(id) =>
          updateFilters({
            ...DEFAULT_FILTERS,
            ...views.find((view) => view.id === id).filters,
            sort: filters.sort,
          })
        }
      />

      <ListFilters
        activeCount={activeCount}
        onClear={clearFilters}
        search={
          <SearchField
            label={t(`${PREFIX}.filters.keywordLabel`)}
            placeholder={t(`${PREFIX}.filters.keywordPlaceholder`)}
            value={filters.keyword}
            onSearch={(keyword) => updateFilters({ keyword })}
          />
        }
      >
        <FilterSelect
          label={t(`${PREFIX}.filters.statusLabel`)}
          allLabel={t(`${PREFIX}.filters.statusAll`)}
          options={statusOptions(t, 'booking', STATUSES)}
          value={filters.status}
          onChange={(status) => updateFilters({ status })}
        />
        <ListingFilter
          value={filters.listingId}
          onChange={(listingId) => updateFilters({ listingId })}
        />
        <DateRangeField
          label={t(`${PREFIX}.filters.stayLabel`)}
          from={filters.from}
          to={filters.to}
          isFutureAllowed
          onChange={(days) => updateFilters(days)}
        />
        <DateRangeField
          label={t(`${PREFIX}.filters.createdLabel`)}
          from={filters.createdFrom}
          to={filters.createdTo}
          onChange={({ from, to }) =>
            updateFilters({ createdFrom: from, createdTo: to })
          }
        />
        <SortSelect
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />
      </ListFilters>

      <BookingsTable
        bookings={bookings}
        query={query}
        emptyKey={activeCount > 0 ? 'filtered' : 'none'}
      />
    </PartnerPage>
  );
}
