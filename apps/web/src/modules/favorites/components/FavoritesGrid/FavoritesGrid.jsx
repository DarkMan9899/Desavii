/** Saved listings side by side, as many as fit beside the account's menu. */

import PropTypes from 'prop-types';
import styles from './FavoritesGrid.module.scss';

export default function FavoritesGrid({ children }) {
  return <div className={styles.grid}>{children}</div>;
}

FavoritesGrid.propTypes = {
  children: PropTypes.node.isRequired,
};
