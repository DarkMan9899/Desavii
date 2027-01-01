/** Seven days of a unit booked by the date, each with all it has to say. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Badge } from '@desavii/ui/components/primitives';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import {
  dayDetails,
  dayStatusLabels,
  presentSources,
  sourceLabels,
} from './calendarTexts.js';
import styles from './WeekDays.module.scss';

const BADGE_VARIANTS = {
  available: 'success',
  partial: 'warning',
  full: 'danger',
  blocked: 'neutral',
};

export default function WeekDays({
  dates,
  days,
  eventsByDate,
  unit,
  today,
  selectedDate = null,
  onSelect,
}) {
  const { t } = useTranslation();
  const { formatAmount, formatWeekday } = useWorkspaceFormat();
  const statuses = dayStatusLabels(t);
  const sources = sourceLabels(t);

  return (
    <ul className={styles.week}>
      {dates.map((date) => {
        const day = days[date];
        const taken = Object.keys(presentSources(eventsByDate.get(date)));
        return (
          <li key={date}>
            <button
              type="button"
              className={styles.day}
              aria-pressed={date === selectedDate}
              aria-current={date === today ? 'date' : undefined}
              onClick={() => onSelect(date)}
            >
              <span className={styles.date}>{formatWeekday(date)}</span>
              {day?.status && (
                <Badge
                  size="sm"
                  variant={BADGE_VARIANTS[day.status]}
                  label={statuses[day.status]}
                />
              )}
              {day && (
                <span className={styles.details}>
                  {dayDetails(day, unit, { t, formatAmount }).map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </span>
              )}
              {taken.length > 0 && (
                <span className={styles.sources}>
                  {taken.map((source) => sources[source]).join(', ')}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

WeekDays.propTypes = {
  dates: PropTypes.arrayOf(PropTypes.string).isRequired,
  days: PropTypes.objectOf(PropTypes.shape({ status: PropTypes.string }))
    .isRequired,
  eventsByDate: PropTypes.instanceOf(Map).isRequired,
  unit: PropTypes.shape({ bookable_unit_type: PropTypes.string.isRequired })
    .isRequired,
  today: PropTypes.string.isRequired,
  selectedDate: PropTypes.string,
  onSelect: PropTypes.func.isRequired,
};
