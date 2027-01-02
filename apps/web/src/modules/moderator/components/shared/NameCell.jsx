/** A record's name in a list, with the one fact that tells it apart. */

import PropTypes from 'prop-types';
import styles from './NameCell.module.scss';

export default function NameCell({ detail = undefined, children }) {
  return (
    <span className={styles.cell}>
      {children}
      {detail && <span className={styles.detail}>{detail}</span>}
    </span>
  );
}

NameCell.propTypes = {
  detail: PropTypes.node,
  children: PropTypes.node.isRequired,
};
