/** The days the figures cover, chosen from the periods analytics keeps. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import ChoiceButtons from '../../../../components/workspace/ChoiceButtons.jsx';
import { ALLOWED_RANGE_DAYS } from '../../../partnerAnalytics/index.js';

export default function AnalyticsRange({ value, onChange }) {
  const { t } = useTranslation();
  return (
    <ChoiceButtons
      label={t('partner.analytics.rangeSelectorLabel')}
      choices={ALLOWED_RANGE_DAYS.map((days) => ({
        id: String(days),
        label: t('partner.analytics.rangeOption', { count: days }),
      }))}
      chosen={String(value)}
      onChoose={(days) => onChange(Number(days))}
    />
  );
}

AnalyticsRange.propTypes = {
  // Days.
  value: PropTypes.number.isRequired,
  onChange: PropTypes.func.isRequired,
};
