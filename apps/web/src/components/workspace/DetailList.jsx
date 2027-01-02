/** The facts of one record: what each is, and its value. */

import PropTypes from 'prop-types';
import { EMPTY_VALUE } from '../../hooks/useWorkspaceFormat.js';
import styles from './DetailList.module.scss';

const isMissing = (value) =>
  value === null || value === undefined || value === '';

export default function DetailList({ items }) {
  return (
    <dl className={styles.list}>
      {items.map(({ label, value, isWide }) => (
        <div
          key={label}
          className={[styles.item, isWide && styles['item--wide']]
            .filter(Boolean)
            .join(' ')}
        >
          <dt className={styles.label}>{label}</dt>
          <dd className={styles.value}>
            {isMissing(value) ? EMPTY_VALUE : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

DetailList.propTypes = {
  items: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.string.isRequired,
      value: PropTypes.node,
      // Long text: the whole width.
      isWide: PropTypes.bool,
    }),
  ).isRequired,
};
