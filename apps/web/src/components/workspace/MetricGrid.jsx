/**
 * Headline numbers side by side. A number that has a page behind it is a
 * link to the records it counts.
 */

import PropTypes from 'prop-types';
import RouterLink from '../RouterLink.jsx';
import styles from './MetricGrid.module.scss';

// Six fill one row of a desktop and two of a laptop; more go four in a row.
const FULL_ROW = 6;

function gridClassName(count) {
  if (count === FULL_ROW) return `${styles.grid} ${styles['grid--full']}`;
  return count > FULL_ROW
    ? `${styles.grid} ${styles['grid--many']}`
    : styles.grid;
}

function MetricText({ label, value, detail = undefined }) {
  return (
    <>
      <span className={styles.label}>{label}</span>
      <span className={styles.value}>{value}</span>
      {detail && <span className={styles.detail}>{detail}</span>}
    </>
  );
}

const metricShape = {
  label: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  detail: PropTypes.node,
};

MetricText.propTypes = metricShape;

export default function MetricGrid({ metrics }) {
  return (
    <ul className={gridClassName(metrics.length)}>
      {metrics.map(({ id, href, label, value, detail }) => (
        <li key={id} className={styles.item}>
          {href ? (
            <RouterLink
              href={href}
              className={`${styles.metric} ${styles['metric--link']}`}
            >
              <MetricText label={label} value={value} detail={detail} />
            </RouterLink>
          ) : (
            <div className={styles.metric}>
              <MetricText label={label} value={value} detail={detail} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

MetricGrid.propTypes = {
  metrics: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      href: PropTypes.string,
      ...metricShape,
    }),
  ).isRequired,
};
