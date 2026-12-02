/**
 * ReadinessStatusIcon — the met / needs-attention mark the readiness
 * checklist puts beside every row (always next to words, never colour
 * alone). Decorative: the row's text carries the meaning.
 */

import PropTypes from 'prop-types';
import styles from './ListingCompletenessWidget.module.scss';

export default function ReadinessStatusIcon({ isComplete }) {
  return (
    <svg
      className={isComplete ? styles.iconComplete : styles.iconAttention}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {isComplete ? (
        <path
          d="M5 10.5 8.5 14 15 6.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M10 5.5v5.5M10 14.25v.25"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

ReadinessStatusIcon.propTypes = { isComplete: PropTypes.bool.isRequired };
