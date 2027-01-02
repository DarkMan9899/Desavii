/** The dates on screen, with a step back, a step forward and today. */

import PropTypes from 'prop-types';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Icon } from '@desavii/ui/components/primitives';
import styles from './CalendarNav.module.scss';

export default function CalendarNav({
  label,
  previousLabel,
  nextLabel,
  onPrevious,
  onNext,
  children = undefined,
}) {
  return (
    <div className={styles.nav}>
      <button
        type="button"
        className={styles.step}
        aria-label={previousLabel}
        onClick={onPrevious}
      >
        <Icon icon={ChevronLeft} size="sm" />
      </button>
      <span className={styles.label} aria-live="polite">
        {label}
      </span>
      <button
        type="button"
        className={styles.step}
        aria-label={nextLabel}
        onClick={onNext}
      >
        <Icon icon={ChevronRight} size="sm" />
      </button>
      {children}
    </div>
  );
}

CalendarNav.propTypes = {
  label: PropTypes.string.isRequired,
  previousLabel: PropTypes.string.isRequired,
  nextLabel: PropTypes.string.isRequired,
  onPrevious: PropTypes.func.isRequired,
  onNext: PropTypes.func.isRequired,
  // The way back to today, when today is out of sight.
  children: PropTypes.node,
};
