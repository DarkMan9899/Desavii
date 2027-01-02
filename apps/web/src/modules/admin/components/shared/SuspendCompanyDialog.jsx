/** Asks why a company is suspended (`usePartnerModerationAction`). */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import OwnerReasonDialog from './OwnerReasonDialog.jsx';

const PREFIX = 'admin.partners';

export default function SuspendCompanyDialog({ company, onSuspend, onClose }) {
  const { t } = useTranslation();
  return (
    <OwnerReasonDialog
      onClose={onClose}
      title={t(`${PREFIX}.suspendConfirmTitle`, {
        name: company.display_name,
      })}
      description={t(`${PREFIX}.suspendConfirmDescription`)}
      placeholder={t(`${PREFIX}.suspendReasonPlaceholder`)}
      confirmLabel={t(`${PREFIX}.suspendConfirmAction`)}
      isDestructive
      onConfirm={onSuspend}
    />
  );
}

SuspendCompanyDialog.propTypes = {
  company: PropTypes.shape({ display_name: PropTypes.string.isRequired })
    .isRequired,
  // Gets the reason; rejects when the suspension failed.
  onSuspend: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
