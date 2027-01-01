/**
 * BookingsPageContent — `/:locale/account/bookings`: the customer's
 * bookings by where they stand, with the group, status and order kept in
 * the address, so Back returns to the same list.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { TicketsPlane } from 'lucide-react';
import {
  EmptyState,
  ErrorState,
  Skeleton,
} from '@desavii/ui/components/feedback-overlays';
import AccountPage from '../../../../components/AccountPage/AccountPage.jsx';
import FilterSelect from '../../../../components/workspace/FilterSelect.jsx';
import ListFooter from '../../../../components/workspace/ListFooter.jsx';
import ScrollTabs from '../../../../components/workspace/ScrollTabs.jsx';
import { useListFilters } from '../../../../hooks/useListFilters.js';
import {
  BOOKING_SORTS,
  CUSTOMER_BOOKING_GROUPS,
} from '../../constants/customerBookings.js';
import { BOOKING_STATUS_KEYS } from '../../constants/bookingStatuses.js';
import { useMyBookingsQuery } from '../../queries/useMyBookingsQuery.js';
import BookingTicket from '../BookingTicket/BookingTicket.jsx';
import styles from './BookingsPageContent.module.scss';

const PREFIX = 'bookings.list';
const ALL = 'all';
const DEFAULT_FILTERS = Object.freeze({ group: ALL, status: '', sort: '' });
const SKELETON_IDS = ['first', 'second', 'third'];
const SKELETON_HEIGHT = 168;
const ICON_SIZE = 40;

// A trip ahead is looked for by its day; everything else by when it was made.
const defaultSortOf = (group) =>
  group === 'upcoming' ? BOOKING_SORTS.SOONEST : BOOKING_SORTS.NEWEST;

export default function BookingsPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const navigate = useNavigate();
  const { filters, updateFilters, clearFilters } =
    useListFilters(DEFAULT_FILTERS);

  // The address may name a group or status that does not exist.
  const group = CUSTOMER_BOOKING_GROUPS.find(({ id }) => id === filters.group);
  const groupId = group?.id ?? ALL;
  const statuses = group?.statuses ?? BOOKING_STATUS_KEYS;
  const status = statuses.includes(filters.status) ? filters.status : '';
  const sort = Object.values(BOOKING_SORTS).includes(filters.sort)
    ? filters.sort
    : defaultSortOf(groupId);

  const query = useMyBookingsQuery({
    group: group?.id,
    status: status || undefined,
    sort,
  });
  const bookings = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );
  const isNarrowed = groupId !== ALL || status !== '';

  function renderList() {
    if (query.isPending) {
      return SKELETON_IDS.map((id) => (
        <Skeleton key={id} variant="rect" height={SKELETON_HEIGHT} />
      ));
    }
    if (query.isError && bookings.length === 0) {
      return (
        <ErrorState
          title={t(`${PREFIX}.error.title`)}
          headingLevel={2}
          retryLabel={t(`${PREFIX}.error.retry`)}
          onRetry={query.refetch}
        />
      );
    }
    if (bookings.length > 0) {
      return (
        <ul className={styles.tickets}>
          {bookings.map((booking) => (
            <li key={booking.id}>
              <BookingTicket booking={booking} />
            </li>
          ))}
        </ul>
      );
    }
    return isNarrowed ? (
      <EmptyState
        title={
          status
            ? t(`${PREFIX}.emptyFilter`)
            : t(`${PREFIX}.emptyGroup.${groupId}`)
        }
        headingLevel={2}
        actionLabel={t(`${PREFIX}.showAll`)}
        onAction={clearFilters}
      />
    ) : (
      <EmptyState
        illustration={<TicketsPlane size={ICON_SIZE} />}
        title={t(`${PREFIX}.empty.title`)}
        headingLevel={2}
        description={t(`${PREFIX}.empty.description`)}
        actionLabel={t(`${PREFIX}.findPlace`)}
        onAction={() => navigate(`/${locale}/search`)}
      />
    );
  }

  return (
    <AccountPage
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`)}
    >
      <ScrollTabs
        label={t(`${PREFIX}.groupsLabel`)}
        tabs={[{ id: ALL }, ...CUSTOMER_BOOKING_GROUPS].map(({ id }) => ({
          id,
          label: t(`${PREFIX}.groups.${id}`),
        }))}
        activeTab={groupId}
        onChange={(id) => updateFilters({ group: id, status: '' })}
      />
      <div className={styles.controls}>
        {statuses.length > 1 && (
          <FilterSelect
            label={t(`${PREFIX}.statusLabel`)}
            allLabel={t(`${PREFIX}.anyStatus`)}
            options={statuses.map((value) => ({
              value,
              label: t(`bookings.status.${value}`),
            }))}
            value={status}
            onChange={(value) => updateFilters({ status: value })}
          />
        )}
        <FilterSelect
          label={t('workspace.common.sort.label')}
          options={[
            {
              value: BOOKING_SORTS.NEWEST,
              label: t('workspace.common.sort.newest'),
            },
            {
              value: BOOKING_SORTS.OLDEST,
              label: t('workspace.common.sort.oldest'),
            },
            {
              value: BOOKING_SORTS.SOONEST,
              label: t(`${PREFIX}.sort.soonest`),
            },
          ]}
          value={sort}
          onChange={(value) =>
            updateFilters({
              sort: value === defaultSortOf(groupId) ? '' : value,
            })
          }
        />
      </div>
      <div className={styles.list} aria-busy={query.isPending}>
        {renderList()}
        {bookings.length > 0 && (
          <ListFooter query={query} count={bookings.length} />
        )}
      </div>
    </AccountPage>
  );
}
