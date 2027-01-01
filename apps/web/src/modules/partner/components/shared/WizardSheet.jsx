/** The surface the listing wizard lies on, when creating and editing. */

import PropTypes from 'prop-types';
import styles from './WizardSheet.module.scss';

export default function WizardSheet({ children }) {
  return <div className={styles.sheet}>{children}</div>;
}

WizardSheet.propTypes = { children: PropTypes.node.isRequired };
