/** The day on screen: a step back, a step forward, any day, and today. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import DateField from '../../../../components/workspace/DateField.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { addBusinessDays } from '../../../../utils/businessDate.js';
import { CalendarNav } from '../../../partner/index.js';
import styles from './DayPicker.module.scss';

const PREFIX = 'employee.schedule';

export default function DayPicker({ day, today, onChange }) {
  const { t } = useTranslation();
  const { formatLongDay } = useWorkspaceFormat();

  return (
    <div className={styles.picker}>
      <div className={styles.steps}>
        <CalendarNav
          label={formatLongDay(day)}
          previousLabel={t(`${PREFIX}.previousDay`)}
          nextLabel={t(`${PREFIX}.nextDay`)}
          onPrevious={() => onChange(addBusinessDays(day, -1))}
          onNext={() => onChange(addBusinessDays(day, 1))}
        >
          {day !== today && (
            <Button variant="secondary" onClick={() => onChange(today)}>
              {t(`${PREFIX}.today`)}
            </Button>
          )}
        </CalendarNav>
      </div>
      <div className={styles.field}>
        <DateField
          label={t(`${PREFIX}.chooseDay`)}
          value={day}
          onChange={onChange}
        />
      </div>
    </div>
  );
}

DayPicker.propTypes = {
  // Both `YYYY-MM-DD`.
  day: PropTypes.string.isRequired,
  today: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
};
