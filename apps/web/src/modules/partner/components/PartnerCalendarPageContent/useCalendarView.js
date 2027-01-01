/**
 * What the calendar shows — the listing, the unit, month/week/day and the
 * date — kept in the address, so a refresh, a shared link and the browser's
 * back button all return to the same calendar.
 */

import { useListFilters } from '../../../../hooks/useListFilters.js';
import { isCalendarDate } from '../../../../utils/businessDate.js';
import { addDays, startOfWeek, todayIso } from './calendarDateGrid.js';

export const CALENDAR_VIEWS = ['month', 'week', 'day'];

const [MONTH, WEEK, DAY] = CALENDAR_VIEWS;
const DEFAULTS = { listingId: '', unitId: '', view: MONTH, date: '' };
const DAYS_PER_WEEK = 7;

const toMonth = (iso) => {
  const [year, month] = iso.split('-').map(Number);
  return { year, month: month - 1 };
};

const firstOfMonth = ({ year, month }) =>
  `${year}-${String(month + 1).padStart(2, '0')}-01`;

function visibleRange(view, date) {
  if (view === DAY) return { from: date, to: date };
  if (view === WEEK) {
    const from = startOfWeek(date);
    return { from, to: addDays(from, DAYS_PER_WEEK - 1) };
  }
  const { year, month } = toMonth(date);
  const next =
    month === 11 ? { year: year + 1, month: 0 } : { year, month: month + 1 };
  return {
    from: firstOfMonth({ year, month }),
    to: addDays(firstOfMonth(next), -1),
  };
}

export default function useCalendarView() {
  const { filters, updateFilters } = useListFilters(DEFAULTS);
  const today = todayIso();
  const view = CALENDAR_VIEWS.includes(filters.view) ? filters.view : MONTH;
  const date = isCalendarDate(filters.date) ? filters.date : today;
  const range = visibleRange(view, date);

  // Paging through dates is one step back in the browser, not twenty.
  const showDate = (iso) =>
    updateFilters({ date: iso === today ? '' : iso }, { replace: true });

  return {
    listingId: Number(filters.listingId) || null,
    unitId: Number(filters.unitId) || null,
    view,
    date,
    month: toMonth(date),
    range,
    isTodayShown: today >= range.from && today <= range.to,
    showListing: (listingId) => updateFilters({ listingId, unitId: '' }),
    showUnit: (unitId) => updateFilters({ unitId: String(unitId) }),
    showView: (next) => updateFilters({ view: next }),
    showDate,
    showMonth: (month) => showDate(firstOfMonth(month)),
    showToday: () => showDate(today),
  };
}
