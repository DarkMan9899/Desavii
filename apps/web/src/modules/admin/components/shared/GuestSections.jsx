/** Sections of the public listing page, shown inside an Admin page. */

import PropTypes from 'prop-types';
import styles from './GuestSections.module.scss';

export default function GuestSections({ children }) {
  return <div className={styles.sections}>{children}</div>;
}

GuestSections.propTypes = { children: PropTypes.node.isRequired };
