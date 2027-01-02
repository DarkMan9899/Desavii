/** One business day (Asia/Yerevan). */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { DatePicker } from '@desavii/ui/components/form-controls';
import { getBusinessToday } from '../../utils/businessDate.js';

export default function DateField({
  label,
  value,
  minDate = undefined,
  onChange,
}) {
  const { t } = useTranslation();
  const { locale } = useParams();
  return (
    <DatePicker
      mode="single"
      label={label}
      placeholder={t('workspace.common.chooseDate')}
      value={value || null}
      onChange={onChange}
      today={getBusinessToday()}
      minDate={minDate}
      openTo={minDate}
      locale={locale}
      previousMonthLabel={t('partner.listingWizard.datePicker.previousMonth')}
      nextMonthLabel={t('partner.listingWizard.datePicker.nextMonth')}
    />
  );
}

DateField.propTypes = {
  label: PropTypes.string.isRequired,
  // `YYYY-MM-DD`, or empty when not chosen.
  value: PropTypes.string.isRequired,
  minDate: PropTypes.string,
  onChange: PropTypes.func.isRequired,
};
