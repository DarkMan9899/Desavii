/**
 * PartnerCalendarEditor — COMPONENT_LIBRARY.md Part II §8 "Partner
 * Calendar Editor": an always-open month grid for choosing a date or a
 * range. What a day means is the caller's: it gives each date a status
 * from a closed list, the sources that touch it (a dot each) and, where a
 * cell has the room, a line or two of text such as the free units and the
 * price of the night. The same words are part of the cell's accessible
 * name at every size.
 *
 * `viewMonth` is a plain `{year, month}` pair (0-indexed month) and dates
 * are `YYYY-MM-DD` strings; `today` is the caller's, in the business time
 * zone. Every status also has a cue that is not a color: a hatch for
 * blocked, a struck-through number for full, a bar for partial.
 *
 * The grid is one tab stop: the arrow keys, Home and End move inside the
 * month, Enter or Space chooses.
 */

import { useId, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import Skeleton from '../../feedback-overlays/Skeleton/Skeleton.jsx';
import { createDateFormatter } from '../../../utils/dateFormat.js';
import styles from './PartnerCalendarEditor.module.scss';

const DAYS_PER_WEEK = 7;
// Sunday 4 January 1970: a fixed reference week, so the weekday header
// only ever depends on `locale` and `weekStartsOn`.
const REFERENCE_SUNDAY = { year: 1970, month: 0, day: 4 };

function addMonths({ year, month }, delta) {
  const total = month + delta;
  return {
    year: year + Math.floor(total / 12),
    month: ((total % 12) + 12) % 12,
  };
}

function toISODate(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function buildMonthGrid({ year, month }, weekStartsOn) {
  const leadingDays =
    (new Date(year, month, 1).getDay() - weekStartsOn + DAYS_PER_WEEK) %
    DAYS_PER_WEEK;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < leadingDays; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1)
    cells.push(new Date(year, month, day));
  return cells;
}

function EmptyDayCell() {
  return <span role="presentation" className={styles.emptyCell} />;
}

function chunkIntoWeeks(cells) {
  const weeks = [];
  for (let i = 0; i < cells.length; i += DAYS_PER_WEEK)
    weeks.push(cells.slice(i, i + DAYS_PER_WEEK));
  const lastWeek = weeks[weeks.length - 1];
  while (lastWeek && lastWeek.length < DAYS_PER_WEEK) lastWeek.push(null);
  return weeks;
}

const SOURCE_KEYS = ['booking', 'hold', 'block', 'external'];

function isWithin(selection, iso) {
  if (!selection?.start) return false;
  return iso >= selection.start && iso <= (selection.end ?? selection.start);
}

function DayCell({
  iso,
  dayNumber,
  dateLabel,
  status = undefined,
  statusLabels,
  sources = undefined,
  sourceLabels = null,
  details = undefined,
  isToday,
  isPast,
  isSelected,
  isTabStop,
  disabled,
  onFocus,
  onChoose,
}) {
  const presentSources = SOURCE_KEYS.filter((key) => sources?.[key]);
  const name = [
    dateLabel,
    status && (statusLabels[status] ?? status),
    ...presentSources.map((key) => sourceLabels?.[key]),
    ...(details ?? []),
  ].filter(Boolean);

  return (
    <button
      type="button"
      role="gridcell"
      data-date={iso}
      tabIndex={isTabStop ? 0 : -1}
      disabled={disabled}
      aria-label={name.join(', ')}
      aria-selected={isSelected || undefined}
      aria-current={isToday ? 'date' : undefined}
      className={[
        styles.day,
        status && styles[`day--${status}`],
        isPast && styles['day--past'],
        isToday && styles['day--today'],
        isSelected && styles['day--selected'],
      ]
        .filter(Boolean)
        .join(' ')}
      onFocus={onFocus}
      onClick={onChoose}
    >
      <span className={styles.dayCellInner}>
        <span className={styles.dayNumber}>{dayNumber}</span>
        {presentSources.length > 0 && (
          <span className={styles.sourceDots} aria-hidden="true">
            {presentSources.map((key) => (
              <span
                key={key}
                className={[styles.sourceDot, styles[`sourceDot--${key}`]].join(
                  ' ',
                )}
              />
            ))}
          </span>
        )}
      </span>
      {details && (
        <span className={styles.details} aria-hidden="true">
          {details.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
      )}
    </button>
  );
}

DayCell.propTypes = {
  iso: PropTypes.string.isRequired,
  dayNumber: PropTypes.number.isRequired,
  dateLabel: PropTypes.string.isRequired,
  status: PropTypes.string,
  statusLabels: PropTypes.objectOf(PropTypes.string).isRequired,
  sources: PropTypes.objectOf(PropTypes.bool),
  sourceLabels: PropTypes.objectOf(PropTypes.string),
  details: PropTypes.arrayOf(PropTypes.string),
  isToday: PropTypes.bool.isRequired,
  isPast: PropTypes.bool.isRequired,
  isSelected: PropTypes.bool.isRequired,
  isTabStop: PropTypes.bool.isRequired,
  disabled: PropTypes.bool.isRequired,
  onFocus: PropTypes.func.isRequired,
  onChoose: PropTypes.func.isRequired,
};

export default function PartnerCalendarEditor({
  viewMonth,
  onViewMonthChange,
  statusByDate,
  statusLabels,
  selection = null,
  onSelectionChange,
  locale = 'en',
  previousMonthLabel,
  nextMonthLabel,
  disabled = false,
  isLoading = false,
  sourceIndicatorsByDate = null,
  sourceLabels = null,
  detailsByDate = null,
  headerAction = null,
  today = null,
  weekStartsOn = 0,
}) {
  const monthLabelId = useId();
  const weeks = useMemo(
    () => chunkIntoWeeks(buildMonthGrid(viewMonth, weekStartsOn)),
    [viewMonth, weekStartsOn],
  );
  // `createDateFormatter`, not bare `Intl`: a browser without Armenian
  // ICU data would otherwise render English month and weekday names.
  const monthYearFormatter = useMemo(
    () => createDateFormatter(locale, { month: 'long', year: 'numeric' }),
    [locale],
  );
  const dayFormatter = useMemo(
    () =>
      createDateFormatter(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    [locale],
  );
  const weekdayLabels = useMemo(() => {
    const formatter = createDateFormatter(locale, { weekday: 'short' });
    return Array.from({ length: DAYS_PER_WEEK }, (_, index) =>
      formatter.format(
        new Date(
          REFERENCE_SUNDAY.year,
          REFERENCE_SUNDAY.month,
          REFERENCE_SUNDAY.day + weekStartsOn + index,
        ),
      ),
    );
  }, [locale, weekStartsOn]);
  const monthLabelDate = useMemo(
    () => new Date(viewMonth.year, viewMonth.month, 1),
    [viewMonth],
  );

  const [focusedDate, setFocusedDate] = useState(null);
  const monthDates = weeks.flat().filter(Boolean).map(toISODate);
  const tabStop =
    [focusedDate, selection?.start, today].find((iso) =>
      monthDates.includes(iso),
    ) ?? monthDates[0];

  function handleGridKeyDown(event) {
    const position = monthDates.indexOf(tabStop);
    const target = {
      Home: 0,
      End: monthDates.length - 1,
      ArrowLeft: position - 1,
      ArrowRight: position + 1,
      ArrowUp: position - DAYS_PER_WEEK,
      ArrowDown: position + DAYS_PER_WEEK,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    event.currentTarget
      .querySelector(`[data-date="${monthDates[target]}"]`)
      ?.focus();
  }

  function handleDayClick(iso) {
    if (!selection?.start || (selection.start && selection.end)) {
      onSelectionChange({ start: iso, end: null });
    } else if (iso < selection.start) {
      onSelectionChange({ start: iso, end: null });
    } else {
      onSelectionChange({ start: selection.start, end: iso });
    }
  }

  return (
    <div className={styles.editor}>
      <div className={styles.header}>
        <button
          type="button"
          className={styles.navButton}
          aria-label={previousMonthLabel}
          disabled={disabled}
          onClick={() => onViewMonthChange(addMonths(viewMonth, -1))}
        >
          &lsaquo;
        </button>
        <span
          id={monthLabelId}
          className={styles.monthLabel}
          aria-live="polite"
        >
          {monthYearFormatter.format(monthLabelDate)}
        </span>
        <button
          type="button"
          className={styles.navButton}
          aria-label={nextMonthLabel}
          disabled={disabled}
          onClick={() => onViewMonthChange(addMonths(viewMonth, 1))}
        >
          &rsaquo;
        </button>
        {headerAction}
      </div>

      <ul className={styles.legend}>
        {Object.entries(statusLabels).map(([status, label]) => (
          <li key={status} className={styles.legendItem}>
            <span
              className={[
                styles.legendSwatch,
                styles[`legendSwatch--${status}`],
              ].join(' ')}
              aria-hidden="true"
            />
            {label}
          </li>
        ))}
        {sourceLabels &&
          SOURCE_KEYS.filter((key) => sourceLabels[key]).map((key) => (
            <li key={key} className={styles.legendItem}>
              <span
                className={[styles.sourceDot, styles[`sourceDot--${key}`]].join(
                  ' ',
                )}
                aria-hidden="true"
              />
              {sourceLabels[key]}
            </li>
          ))}
      </ul>

      {isLoading ? (
        <Skeleton variant="rect" height={240} />
      ) : (
        <div
          role="grid"
          // The tab stop is a day; -1 only marks the grid as focusable.
          tabIndex={-1}
          className={[styles.grid, detailsByDate && styles['grid--detailed']]
            .filter(Boolean)
            .join(' ')}
          aria-labelledby={monthLabelId}
          aria-multiselectable="true"
          onKeyDown={handleGridKeyDown}
        >
          <div role="row" className={styles.weekRow}>
            {weekdayLabels.map((weekday) => (
              <span
                key={weekday}
                role="columnheader"
                className={styles.weekday}
              >
                {weekday}
              </span>
            ))}
          </div>
          {weeks.map((week, weekIndex) => (
            // eslint-disable-next-line react/no-array-index-key -- weeks never reorder within a static month grid
            <div role="row" className={styles.weekRow} key={weekIndex}>
              {week.map((day, dayIndex) => {
                if (!day) {
                  // eslint-disable-next-line react/no-array-index-key -- empty leading/trailing cells have no date identity
                  return <EmptyDayCell key={dayIndex} />;
                }
                const iso = toISODate(day);
                return (
                  <DayCell
                    key={iso}
                    iso={iso}
                    dayNumber={day.getDate()}
                    dateLabel={dayFormatter.format(day)}
                    status={statusByDate[iso]}
                    statusLabels={statusLabels}
                    sources={sourceIndicatorsByDate?.[iso]}
                    sourceLabels={sourceLabels}
                    details={detailsByDate?.[iso]}
                    isToday={iso === today}
                    isPast={Boolean(today) && iso < today}
                    isSelected={isWithin(selection, iso)}
                    isTabStop={iso === tabStop}
                    disabled={disabled}
                    onFocus={() => setFocusedDate(iso)}
                    onChoose={() => handleDayClick(iso)}
                  />
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

PartnerCalendarEditor.propTypes = {
  viewMonth: PropTypes.shape({
    year: PropTypes.number.isRequired,
    month: PropTypes.number.isRequired,
  }).isRequired,
  onViewMonthChange: PropTypes.func.isRequired,
  // Date -> `available`, `partial`, `full`, `blocked` or `booked`.
  statusByDate: PropTypes.objectOf(PropTypes.string).isRequired,
  // The names of the statuses in use, in the order of the legend.
  statusLabels: PropTypes.objectOf(PropTypes.string).isRequired,
  selection: PropTypes.shape({
    start: PropTypes.string,
    end: PropTypes.string,
  }),
  onSelectionChange: PropTypes.func.isRequired,
  locale: PropTypes.string,
  previousMonthLabel: PropTypes.string.isRequired,
  nextMonthLabel: PropTypes.string.isRequired,
  disabled: PropTypes.bool,
  isLoading: PropTypes.bool,
  // Date -> which of `booking`, `hold`, `block`, `external` touch it.
  sourceIndicatorsByDate: PropTypes.objectOf(
    PropTypes.objectOf(PropTypes.bool),
  ),
  sourceLabels: PropTypes.objectOf(PropTypes.string),
  // Date -> short lines shown under its number where there is room.
  detailsByDate: PropTypes.objectOf(PropTypes.arrayOf(PropTypes.string)),
  // Beside the month: a way back to today, for example.
  headerAction: PropTypes.node,
  // `YYYY-MM-DD`, resolved by the caller in the business timezone.
  today: PropTypes.string,
  // 0 = Sunday, 1 = Monday.
  weekStartsOn: PropTypes.oneOf([0, 1]),
};
