/** Moves a promotion's last day further away. */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { addBusinessDays } from '../../../../utils/businessDate.js';
import { useExtendAdvertisementMutation } from '../../../advertising/index.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import AdminDateField from '../shared/AdminDateField.jsx';
import FormDialog from '../shared/FormDialog.jsx';
import PromotionErrorAlert from './PromotionErrorAlert.jsx';

const PREFIX = 'admin.promotions.actions';

export default function ExtendPromotionDialog({ promotion, onClose }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { formatDay } = useAdminFormat();
  const mutation = useExtendAdvertisementMutation();
  const [endDate, setEndDate] = useState('');
  const [error, setError] = useState(null);

  const handleSubmit = async () => {
    setError(null);
    try {
      await mutation.mutateAsync({ id: promotion.id, endDate });
      showToast(t(`${PREFIX}.extendSuccess`), { variant: 'success' });
      onClose();
    } catch (failure) {
      setError(failure);
    }
  };

  return (
    <FormDialog
      onClose={onClose}
      title={t(`${PREFIX}.extendTitle`)}
      submitLabel={t(`${PREFIX}.extendAction`)}
      onSubmit={handleSubmit}
      isSending={mutation.isPending}
      isDisabled={!endDate}
    >
      <PromotionErrorAlert error={error} />
      <p>
        {t(`${PREFIX}.extendCurrentEnd`, {
          date: formatDay(promotion.end_date),
        })}
      </p>
      <AdminDateField
        label={t(`${PREFIX}.extendNewEndDateLabel`)}
        value={endDate}
        minDate={addBusinessDays(promotion.end_date, 1)}
        onChange={setEndDate}
      />
    </FormDialog>
  );
}

ExtendPromotionDialog.propTypes = {
  promotion: PropTypes.shape({
    id: PropTypes.number.isRequired,
    end_date: PropTypes.string.isRequired,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
};
