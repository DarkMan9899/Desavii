/** A short list of related records: a name, and one fact about each. */

import PropTypes from 'prop-types';
import styles from './RecordRows.module.scss';

export default function RecordRows({ rows }) {
  return (
    <ul className={styles.rows}>
      {rows.map(({ key, name, detail }) => (
        <li key={key} className={styles.row}>
          <span className={styles.name}>{name}</span>
          {detail}
        </li>
      ))}
    </ul>
  );
}

RecordRows.propTypes = {
  rows: PropTypes.arrayOf(
    PropTypes.shape({
      key: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
      name: PropTypes.node.isRequired,
      detail: PropTypes.node,
    }),
  ).isRequired,
};
