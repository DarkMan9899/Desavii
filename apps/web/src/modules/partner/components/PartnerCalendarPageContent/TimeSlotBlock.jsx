/**
 * One departure on one day, placed on the hour axis: when it runs, whether
 * it can be booked and how many places are left.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { placeOnAxis } from './hourAxis.js';
import { toTime } from '../../utils/unitName.js';
import styles from './TimeSlotBlock.module.scss';

const toPercent = (share) => `${share * 100}%`;

export default function TimeSlotBlock({
  slot,
  axis,
  day = undefined,
  isSelected,
  onSelect,
}) {
  const { t } = useTranslation();
  const { unit, lane, laneCount } = slot;
  const start = toTime(unit.time_slot_start);
  const end = toTime(unit.time_slot_end);
  const { top, height } = placeOnAxis(unit, axis);
  const status = day?.status;

  return (
    <button
      type="button"
      className={[
        styles.block,
        status && styles[`block--${status}`],
        isSelected && styles['block--selected'],
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        top: toPercent(top),
        height: toPercent(height),
        left: toPercent(lane / laneCount),
        width: toPercent(1 / laneCount),
      }}
      onClick={onSelect}
      aria-pressed={isSelected}
      aria-label={t('partner.calendar.timeline.slotAriaLabel', {
        label: unit.unit_label ?? `${start}–${end}`,
        start,
        end,
        status: t(`partner.calendar.timeline.status.${status ?? 'loading'}`),
      })}
    >
      <span className={styles.label}>
        {unit.unit_label ?? `${start}–${end}`}
      </span>
      <span className={styles.range}>
        {start}–{end}
      </span>
      {day?.inventory && (
        <span className={styles.capacity}>
          {day.isClosed
            ? t('partner.calendar.timeline.status.blocked')
            : t('partner.calendar.breakdown.available', {
                count: Math.max(day.inventory.available, 0),
              })}
        </span>
      )}
    </button>
  );
}

TimeSlotBlock.propTypes = {
  slot: PropTypes.shape({
    unit: PropTypes.shape({
      unit_label: PropTypes.string,
      time_slot_start: PropTypes.string.isRequired,
      time_slot_end: PropTypes.string.isRequired,
    }).isRequired,
    lane: PropTypes.number.isRequired,
    laneCount: PropTypes.number.isRequired,
  }).isRequired,
  // What `buildHourAxis` returns.
  axis: PropTypes.shape({
    first: PropTypes.number.isRequired,
    count: PropTypes.number.isRequired,
  }).isRequired,
  // Missing until the day is loaded.
  day: PropTypes.shape({
    status: PropTypes.string,
    isClosed: PropTypes.bool.isRequired,
    inventory: PropTypes.shape({ available: PropTypes.number.isRequired }),
  }),
  isSelected: PropTypes.bool.isRequired,
  onSelect: PropTypes.func.isRequired,
};
