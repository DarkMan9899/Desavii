/** Two panels side by side from a laptop on, one under the other below it. */

import PropTypes from 'prop-types';
import styles from './PanelPair.module.scss';

export default function PanelPair({ children }) {
  return <div className={styles.pair}>{children}</div>;
}

PanelPair.propTypes = { children: PropTypes.node.isRequired };
