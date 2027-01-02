/** Named counts one below another, each with a bar as long as its share. */

import PropTypes from 'prop-types';
import useWorkspaceFormat from '../../hooks/useWorkspaceFormat.js';
import styles from './BarList.module.scss';

export default function BarList({ rows }) {
  const { formatNumber } = useWorkspaceFormat();
  const longest = Math.max(...rows.map(({ value }) => value));

  return (
    <ul className={styles.rows}>
      {rows.map(({ key, name, value }) => (
        <li key={key} className={styles.row}>
          <span className={styles.name}>{name}</span>
          <span className={styles.value}>{formatNumber(value)}</span>
          <span className={styles.track} aria-hidden="true">
            <span
              className={styles.bar}
              style={{ inlineSize: `${(value / longest) * 100}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

BarList.propTypes = {
  // At least one; no value is zero for all of them.
  rows: PropTypes.arrayOf(
    PropTypes.shape({
      key: PropTypes.string.isRequired,
      name: PropTypes.node.isRequired,
      value: PropTypes.number.isRequired,
    }),
  ).isRequired,
};
