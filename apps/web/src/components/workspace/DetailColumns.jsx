/** A record's main content with a narrower column of facts beside it. */

import PropTypes from 'prop-types';
import styles from './DetailColumns.module.scss';

export default function DetailColumns({ aside, children }) {
  return (
    <div className={styles.container}>
      <div className={styles.columns}>
        <div className={styles.column}>{children}</div>
        <div className={styles.column}>{aside}</div>
      </div>
    </div>
  );
}

DetailColumns.propTypes = {
  aside: PropTypes.node.isRequired,
  children: PropTypes.node.isRequired,
};
