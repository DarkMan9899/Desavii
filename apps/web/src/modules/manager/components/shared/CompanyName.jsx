/**
 * An assigned company by its logo and name, marked when it is selected. The
 * name opens the company's pages: a button, because that also selects it.
 */

import PropTypes from 'prop-types';
import CompanyAvatar from '../../../../components/CompanyAvatar/CompanyAvatar.jsx';
import SelectedBadge from './SelectedBadge.jsx';
import styles from './CompanyName.module.scss';

const AVATAR_SIZE = 32;

export default function CompanyName({
  company,
  isSelected,
  openLabel,
  onOpen,
}) {
  return (
    <span className={styles.company}>
      <CompanyAvatar
        name={company.display_name}
        logoUrl={company.logo_url}
        seed={company.partner_id}
        size={AVATAR_SIZE}
      />
      <span className={styles.text}>
        <button
          type="button"
          className={styles.name}
          aria-label={openLabel}
          onClick={onOpen}
        >
          {company.display_name}
        </button>
        {isSelected && <SelectedBadge />}
      </span>
    </span>
  );
}

CompanyName.propTypes = {
  company: PropTypes.shape({
    partner_id: PropTypes.number.isRequired,
    display_name: PropTypes.string.isRequired,
    logo_url: PropTypes.string,
  }).isRequired,
  isSelected: PropTypes.bool.isRequired,
  // What opening it does, the name included.
  openLabel: PropTypes.string.isRequired,
  onOpen: PropTypes.func.isRequired,
};
