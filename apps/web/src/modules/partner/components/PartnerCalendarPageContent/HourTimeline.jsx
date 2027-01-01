/**
 * The departures of a listing on the hours they run, for one day or seven.
 * Each departure is a unit of its own and loads its days once for all the
 * dates on screen.
 */

import { useMemo } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@desavii/ui/components/feedback-overlays';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { buildHourAxis } from './hourAxis.js';
import assignLanes from './slotLanes.js';
import TimeSlotBlock from './TimeSlotBlock.jsx';
import useCalendarDays from './useCalendarDays.js';
import styles from './HourTimeline.module.scss';

function UnitSlots({ slot, axis, listingId, dates, selected, onSelect }) {
  const { unit } = slot;
  const { days } = useCalendarDays({
    listingId,
    unitId: unit.id,
    from: dates[0],
    to: dates[dates.length - 1],
  });
  return dates.map((date, column) => (
    <div key={date} className={styles.slot} style={{ gridColumn: column + 1 }}>
      <TimeSlotBlock
        slot={slot}
        axis={axis}
        day={days[date]}
        isSelected={selected.unitId === unit.id && selected.date === date}
        onSelect={() => onSelect(unit.id, date)}
      />
    </div>
  ));
}

const selectedShape = PropTypes.shape({
  unitId: PropTypes.number.isRequired,
  date: PropTypes.string,
});

UnitSlots.propTypes = {
  slot: PropTypes.shape({
    unit: PropTypes.shape({ id: PropTypes.number.isRequired }).isRequired,
  }).isRequired,
  axis: PropTypes.shape({}).isRequired,
  listingId: PropTypes.number.isRequired,
  dates: PropTypes.arrayOf(PropTypes.string).isRequired,
  selected: selectedShape.isRequired,
  onSelect: PropTypes.func.isRequired,
};

export default function HourTimeline({
  listingId,
  units,
  dates,
  selected,
  onSelect,
}) {
  const { t } = useTranslation();
  const { formatWeekday } = useWorkspaceFormat();
  const slots = useMemo(
    () => assignLanes(units.filter((unit) => unit.time_slot_start)),
    [units],
  );
  if (slots.length === 0) {
    return <EmptyState title={t('partner.calendar.timeline.noSlots')} />;
  }

  const axis = buildHourAxis(slots.map(({ unit }) => unit));
  const columns = { gridTemplateColumns: `repeat(${dates.length}, 1fr)` };
  return (
    // A week of hours is wider than a phone: it scrolls on its own.
    <div
      className={styles.scroll}
      role="region"
      aria-label={t('partner.calendar.timeline.label')}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrollable region must be reachable by keyboard
      tabIndex={0}
    >
      <div
        className={[
          styles.timeline,
          dates.length > 1 && styles['timeline--week'],
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className={styles.dates} style={columns}>
          {dates.map((date) => (
            <span key={date} className={styles.date}>
              {formatWeekday(date)}
            </span>
          ))}
        </div>
        <div className={styles.hours} aria-hidden="true">
          {axis.labels.map((hour) => (
            <span key={hour} className={styles.hour}>
              {hour}
            </span>
          ))}
        </div>
        <div className={styles.days} style={columns}>
          {slots.map((slot) => (
            <UnitSlots
              key={slot.unit.id}
              slot={slot}
              axis={axis}
              listingId={listingId}
              dates={dates}
              selected={selected}
              onSelect={onSelect}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

HourTimeline.propTypes = {
  listingId: PropTypes.number.isRequired,
  units: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.number.isRequired,
      time_slot_start: PropTypes.string,
    }),
  ).isRequired,
  // One day, or the seven of a week.
  dates: PropTypes.arrayOf(PropTypes.string).isRequired,
  selected: selectedShape.isRequired,
  // (unitId, date)
  onSelect: PropTypes.func.isRequired,
};
