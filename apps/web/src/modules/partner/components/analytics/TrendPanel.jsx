/** One figure day by day; which one is chosen beside the heading. */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import DailyChartPanel from '../../../../components/workspace/DailyChartPanel.jsx';
import FilterSelect from '../../../../components/workspace/FilterSelect.jsx';

export default function TrendPanel({ daily, series }) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState(series[0].id);
  const { label } = series.find(({ id }) => id === chosen);

  return (
    <DailyChartPanel
      title={t('partner.analytics.chart.heading')}
      seriesLabel={label}
      controls={
        <FilterSelect
          label={t('partner.analytics.chart.metricLabel')}
          options={series.map(({ id, label: name }) => ({
            value: id,
            label: name,
          }))}
          value={chosen}
          onChange={setChosen}
        />
      }
      days={daily.map((point) => ({ day: point.day, total: point[chosen] }))}
    />
  );
}

TrendPanel.propTypes = {
  // Every day of the period with a number for each series.
  daily: PropTypes.arrayOf(PropTypes.shape({ day: PropTypes.string }))
    .isRequired,
  series: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
    }),
  ).isRequired,
};
