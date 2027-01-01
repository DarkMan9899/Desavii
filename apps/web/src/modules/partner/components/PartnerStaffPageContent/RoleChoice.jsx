/** The role to give somebody, each with what it lets them do. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import DescribedChoice from '../../../../components/workspace/DescribedChoice.jsx';
import { ASSIGNABLE_STAFF_ROLES } from '../../constants/staffRoles.js';

export default function RoleChoice({ value, onChange }) {
  const { t } = useTranslation();
  return (
    <DescribedChoice
      label={t('partner.staff.inviteModal.roleLabel')}
      options={ASSIGNABLE_STAFF_ROLES.map((code) => ({
        value: code,
        label: t(`partner.staff.roles.${code}`),
        summary: t(`partner.staff.roleSummaries.${code}`),
      }))}
      value={value}
      onChange={onChange}
    />
  );
}

RoleChoice.propTypes = {
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
};
