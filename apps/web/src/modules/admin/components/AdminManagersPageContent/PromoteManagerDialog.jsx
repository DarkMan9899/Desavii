/** Gives the Manager role to someone who already has an account. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { usePromoteToManagerMutation } from '../../../managers/index.js';
import UserPickerDialog from '../shared/UserPickerDialog.jsx';

export default function PromoteManagerDialog({ onClose }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const promoteMutation = usePromoteToManagerMutation();

  return (
    <UserPickerDialog
      title={t('admin.managers.promoteHeading')}
      description={t('admin.managers.promoteDescription')}
      roleCode="MANAGER"
      heldNote={t('admin.managers.alreadyManager')}
      confirmLabel={t('admin.managers.promoteAction')}
      onConfirm={async (user) => {
        await promoteMutation.mutateAsync(user.id);
        showToast(t('admin.managers.promoteSuccess'), { variant: 'success' });
      }}
      onClose={onClose}
    />
  );
}

PromoteManagerDialog.propTypes = {
  onClose: PropTypes.func.isRequired,
};
