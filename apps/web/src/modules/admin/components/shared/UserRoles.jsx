/** The platform roles of an account, in words. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import { roleName } from '../../utils/platformRoles.js';

export default function UserRoles({ roles }) {
  const { t } = useTranslation();
  return roles.map((code) => roleName(t, code)).join(', ') || EMPTY_VALUE;
}

UserRoles.propTypes = {
  roles: PropTypes.arrayOf(PropTypes.string).isRequired,
};
