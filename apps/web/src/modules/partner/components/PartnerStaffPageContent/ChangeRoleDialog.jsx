/** Gives a member of the company another role. */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import FormDialog from '../../../../components/workspace/FormDialog.jsx';
import { toAssignableStaffRole } from '../../constants/staffRoles.js';
import RoleChoice from './RoleChoice.jsx';

export default function ChangeRoleDialog({
  member,
  onClose,
  onSave,
  isSending,
}) {
  const { t } = useTranslation();
  const currentRole = toAssignableStaffRole(member.role);
  const [roleCode, setRoleCode] = useState(currentRole);

  return (
    <FormDialog
      title={t('partner.staff.roleDialog.title', {
        name: `${member.first_name} ${member.last_name}`,
      })}
      submitLabel={t('partner.staff.roleDialog.save')}
      onClose={onClose}
      onSubmit={() => onSave(roleCode)}
      isSending={isSending}
      isDisabled={roleCode === currentRole}
    >
      <RoleChoice value={roleCode} onChange={setRoleCode} />
    </FormDialog>
  );
}

ChangeRoleDialog.propTypes = {
  member: PropTypes.shape({
    first_name: PropTypes.string,
    last_name: PropTypes.string,
    role: PropTypes.string.isRequired,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  isSending: PropTypes.bool.isRequired,
};
