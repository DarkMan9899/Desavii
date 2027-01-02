/** Chooses the period: a usual one with one press, or any dates. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import ChoiceButtons from './ChoiceButtons.jsx';
import DateRangeField from './DateRangeField.jsx';
import {
  CUSTOM_RANGE,
  DASHBOARD_RANGES,
  MAX_CUSTOM_DAYS,
} from '../../utils/dashboardPeriod.js';
import styles from './PeriodPicker.module.scss';

const PREFIX = 'workspace.period';

export default function PeriodPicker({ period, isTooLong, onChange }) {
  const { t } = useTranslation();

  return (
    <div className={styles.picker}>
      <ChoiceButtons
        label={t(`${PREFIX}.choose`)}
        choices={DASHBOARD_RANGES.map((range) => ({
          id: range,
          label: t(`${PREFIX}.range.${range}`),
        }))}
        chosen={period.range}
        onChoose={(range) => onChange({ range, from: '', to: '' })}
      />
      {period.range === CUSTOM_RANGE && (
        <DateRangeField
          label={t(`${PREFIX}.dates`)}
          from={period.from}
          to={period.to}
          error={
            isTooLong
              ? t(`${PREFIX}.tooLong`, { value: MAX_CUSTOM_DAYS })
              : undefined
          }
          onChange={onChange}
        />
      )}
    </div>
  );
}

PeriodPicker.propTypes = {
  period: PropTypes.shape({
    range: PropTypes.string.isRequired,
    from: PropTypes.string.isRequired,
    to: PropTypes.string.isRequired,
  }).isRequired,
  isTooLong: PropTypes.bool.isRequired,
  // Gets the changed fields of `period`.
  onChange: PropTypes.func.isRequired,
};
