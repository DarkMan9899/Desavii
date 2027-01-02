/**
 * Asks why before a decision about a company that its owner has to
 * understand. The owner reads the text as it is written, and the dialog says
 * so: nothing internal belongs in it. The server refuses these decisions
 * without a reason too.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import ReasonDialog from './ReasonDialog.jsx';

const PREFIX = 'admin.companyDecision';
const REASON_MAX_LENGTH = 2000;

export default function OwnerReasonDialog({
  onClose,
  title,
  description,
  placeholder,
  confirmLabel,
  isDestructive = false,
  onConfirm,
}) {
  const { t } = useTranslation();
  return (
    <ReasonDialog
      isOpen
      onClose={onClose}
      title={title}
      description={description}
      reasonLabel={t(`${PREFIX}.reasonLabel`)}
      placeholder={placeholder}
      helperText={t(`${PREFIX}.reasonHint`)}
      requiredMessage={t(`${PREFIX}.reasonRequired`)}
      maxLength={REASON_MAX_LENGTH}
      confirmLabel={confirmLabel}
      isDestructive={isDestructive}
      onConfirm={onConfirm}
    />
  );
}

OwnerReasonDialog.propTypes = {
  onClose: PropTypes.func.isRequired,
  title: PropTypes.string.isRequired,
  description: PropTypes.string.isRequired,
  placeholder: PropTypes.string.isRequired,
  confirmLabel: PropTypes.string.isRequired,
  isDestructive: PropTypes.bool,
  // Gets the reason; rejects when the decision failed.
  onConfirm: PropTypes.func.isRequired,
};
