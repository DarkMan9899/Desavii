/**
 * A period of business days (Asia/Yerevan), today at the latest unless the
 * days asked about are still ahead (`isFutureAllowed`: the days of a stay).
 * After the first day is picked the period is open: from that day on.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { DatePicker } from '@desavii/ui/components/form-controls';
import { getBusinessToday } from '../../utils/businessDate.js';

export default function DateRangeField({
  label,
  from,
  to,
  error = undefined,
  isFutureAllowed = false,
  onChange,
}) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const today = getBusinessToday();

  return (
    <DatePicker
      mode="range"
      label={label}
      placeholder={t('workspace.common.anyDate')}
      error={error}
      value={{ start: from || null, end: to || null }}
      onChange={({ start, end }) => onChange({ from: start, to: end ?? '' })}
      today={today}
      maxDate={isFutureAllowed ? undefined : today}
      locale={locale}
      previousMonthLabel={t('partner.listingWizard.datePicker.previousMonth')}
      nextMonthLabel={t('partner.listingWizard.datePicker.nextMonth')}
    />
  );
}

DateRangeField.propTypes = {
  label: PropTypes.string.isRequired,
  // `YYYY-MM-DD`, or empty when not chosen.
  from: PropTypes.string.isRequired,
  to: PropTypes.string.isRequired,
  error: PropTypes.string,
  isFutureAllowed: PropTypes.bool,
  onChange: PropTypes.func.isRequired,
};
