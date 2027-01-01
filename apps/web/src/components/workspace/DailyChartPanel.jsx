/** How many of something there were on each day of the period. */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Chart } from '@desavii/ui/components/dashboard';
import { Button } from '@desavii/ui/components/primitives';
import useWorkspaceFormat from '../../hooks/useWorkspaceFormat.js';
import Panel from './Panel.jsx';

const HEIGHT = 240;
const MAX_BAR_WIDTH = 24;
// More days than this read better as a line than as thin bars.
const MAX_BARS = 31;

export default function DailyChartPanel({
  title,
  seriesLabel,
  days,
  controls = undefined,
}) {
  const { t } = useTranslation();
  const { formatShortDay } = useWorkspaceFormat();
  const [isTable, setIsTable] = useState(false);
  const isEmpty = days.every(({ total }) => total === 0);

  return (
    <Panel
      title={title}
      actions={
        <>
          {!isEmpty && (
            <Button
              variant="ghost"
              size="sm"
              ariaPressed={isTable}
              onClick={() => setIsTable((shown) => !shown)}
            >
              {t('workspace.period.asTable')}
            </Button>
          )}
          {controls}
        </>
      }
      emptyText={isEmpty ? t('workspace.period.nothing') : undefined}
    >
      <Chart
        type={days.length > MAX_BARS ? 'line' : 'bar'}
        data={days}
        xKey="day"
        yKey="total"
        height={HEIGHT}
        ariaLabel={controls ? `${title}: ${seriesLabel}` : title}
        categoryLabel={t('workspace.period.day')}
        seriesLabel={seriesLabel}
        formatCategory={formatShortDay}
        maxBarSize={MAX_BAR_WIDTH}
        isWholeNumbers
        isTable={isTable}
      />
    </Panel>
  );
}

DailyChartPanel.propTypes = {
  title: PropTypes.string.isRequired,
  // What is counted.
  seriesLabel: PropTypes.string.isRequired,
  // Every day of the period, those with nothing included.
  days: PropTypes.arrayOf(
    PropTypes.shape({
      day: PropTypes.string.isRequired,
      total: PropTypes.number.isRequired,
    }),
  ).isRequired,
  // What chooses the series, when there are several.
  controls: PropTypes.node,
};
