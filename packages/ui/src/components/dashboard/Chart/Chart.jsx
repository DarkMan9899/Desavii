/**
 * Chart — COMPONENT_LIBRARY.md Part II §5 "Chart". A thin wrapper around
 * `recharts` (this package's first charting dependency) supporting
 * exactly one bar/line/donut time-series shape — extend when a second
 * real chart shape is needed, not preemptively. An accompanying
 * visually-hidden data table gives screen-reader users the same
 * information, per the spec's accessibility clause.
 *
 * `ResponsiveContainer` clones its single child directly to inject
 * measured `width`/`height` (recharts' own sizing mechanism), so the
 * three chart shapes are built as plain elements assigned to a local
 * variable rather than through a wrapper component — a wrapper would
 * receive those injected props instead of forwarding them to the real
 * `<BarChart>`/`<PieChart>`/`<LineChart>`, breaking auto-sizing.
 *
 * `isTable` shows that table in the chart's place, for whoever cannot point
 * at the chart to read a value; the page offers the switch.
 */

import PropTypes from 'prop-types';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from 'recharts';
import Skeleton from '../../feedback-overlays/Skeleton/Skeleton.jsx';
import EmptyState from '../../feedback-overlays/EmptyState/EmptyState.jsx';
import usePrefersReducedMotion from '../../../hooks/usePrefersReducedMotion.js';
import styles from './Chart.module.scss';

const TYPES = ['line', 'bar', 'donut'];
// recharts takes color strings as SVG props, not CSS classes; the values
// behind these properties come from the theme (`Chart.module.scss`).
// Primary series, then gold only for a secondary comparison series, per
// COMPONENT_LIBRARY.md's "never a rainbow palette" rule.
const SERIES_COLORS = ['var(--chart-series)', 'var(--chart-series-second)'];
const GRID_COLOR = 'var(--chart-grid)';
const AXIS_COLOR = 'var(--chart-axis)';
const TICK = { fontSize: 12, fill: AXIS_COLOR };
const TOOLTIP_STYLE = {
  background: 'var(--chart-tooltip)',
  borderColor: 'var(--chart-tooltip-border)',
};
const CURSOR = { stroke: 'var(--chart-cursor)', fill: 'var(--chart-cursor)' };

function buildChartElement({
  type,
  data,
  xKey,
  yKey,
  xAxisLabel,
  yAxisLabel,
  seriesLabel,
  formatCategory,
  isWholeNumbers,
  maxBarSize,
  isAnimationActive,
}) {
  // recharts' own focusable layer is off: the table beside the chart is what
  // a screen reader and the keyboard use.
  const xAxis = (
    <XAxis
      dataKey={xKey}
      tick={TICK}
      stroke={AXIS_COLOR}
      label={xAxisLabel}
      tickFormatter={formatCategory}
    />
  );
  const yAxis = (
    <YAxis
      tick={TICK}
      stroke={AXIS_COLOR}
      label={yAxisLabel}
      allowDecimals={!isWholeNumbers}
    />
  );
  const tooltip = (
    <RechartsTooltip
      contentStyle={TOOLTIP_STYLE}
      cursor={CURSOR}
      labelFormatter={formatCategory}
    />
  );

  if (type === 'bar') {
    return (
      <BarChart data={data} accessibilityLayer={false}>
        <CartesianGrid
          strokeDasharray="3 3"
          stroke={GRID_COLOR}
          vertical={false}
        />
        {xAxis}
        {yAxis}
        {tooltip}
        <Bar
          dataKey={yKey}
          name={seriesLabel}
          maxBarSize={maxBarSize}
          fill={SERIES_COLORS[0]}
          radius={[4, 4, 0, 0]}
          isAnimationActive={isAnimationActive}
        />
      </BarChart>
    );
  }

  if (type === 'donut') {
    return (
      <PieChart accessibilityLayer={false}>
        <Pie
          data={data}
          dataKey={yKey}
          nameKey={xKey}
          innerRadius="60%"
          outerRadius="90%"
          isAnimationActive={isAnimationActive}
        >
          {data.map((entry, index) => (
            <Cell
              key={entry[xKey]}
              fill={SERIES_COLORS[index % SERIES_COLORS.length]}
            />
          ))}
        </Pie>
        {tooltip}
      </PieChart>
    );
  }

  return (
    <LineChart data={data} accessibilityLayer={false}>
      <CartesianGrid
        strokeDasharray="3 3"
        stroke={GRID_COLOR}
        vertical={false}
      />
      {xAxis}
      {yAxis}
      {tooltip}
      <Line
        type="monotone"
        dataKey={yKey}
        name={seriesLabel}
        stroke={SERIES_COLORS[0]}
        strokeWidth={2}
        dot={false}
        isAnimationActive={isAnimationActive}
      />
    </LineChart>
  );
}

export default function Chart({
  type,
  data = [],
  xKey,
  yKey,
  height = 240,
  loading = false,
  emptyMessage = 'Not enough data yet',
  xAxisLabel = undefined,
  yAxisLabel = undefined,
  categoryLabel = undefined,
  seriesLabel = undefined,
  formatCategory = undefined,
  isWholeNumbers = false,
  maxBarSize = undefined,
  isTable = false,
  ariaLabel = undefined,
}) {
  const prefersReducedMotion = usePrefersReducedMotion();

  if (loading) {
    return <Skeleton variant="rect" height={height} />;
  }

  if (!data || data.length === 0) {
    return <EmptyState title={emptyMessage} />;
  }

  const table = (
    <table
      className={isTable ? styles.table : undefined}
      aria-label={ariaLabel}
    >
      <thead>
        <tr>
          <th scope="col">{categoryLabel ?? xAxisLabel ?? xKey}</th>
          <th scope="col">{seriesLabel ?? yAxisLabel ?? yKey}</th>
        </tr>
      </thead>
      <tbody>
        {data.map((row) => (
          <tr key={row[xKey]}>
            <td>{formatCategory ? formatCategory(row[xKey]) : row[xKey]}</td>
            <td>{row[yKey]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  if (isTable) {
    return (
      <div
        className={[styles.chart, styles.tableArea].join(' ')}
        style={{ height }}
        role="region"
        aria-label={ariaLabel}
        // Scrolls, so the keyboard has to reach it.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
      >
        {table}
      </div>
    );
  }

  const chartElement = buildChartElement({
    type,
    data,
    xKey,
    yKey,
    xAxisLabel,
    yAxisLabel,
    seriesLabel,
    formatCategory,
    isWholeNumbers,
    maxBarSize,
    isAnimationActive: !prefersReducedMotion,
  });

  return (
    <div className={styles.chart}>
      <div style={{ height }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          {chartElement}
        </ResponsiveContainer>
      </div>

      <div className={styles.visuallyHiddenTable}>{table}</div>
    </div>
  );
}

Chart.propTypes = {
  type: PropTypes.oneOf(TYPES).isRequired,
  // eslint-disable-next-line react/forbid-prop-types -- data point shape is caller-defined, keyed only by xKey/yKey
  data: PropTypes.arrayOf(PropTypes.object),
  xKey: PropTypes.string.isRequired,
  yKey: PropTypes.string.isRequired,
  height: PropTypes.number,
  loading: PropTypes.bool,
  emptyMessage: PropTypes.string,
  xAxisLabel: PropTypes.string,
  yAxisLabel: PropTypes.string,
  // What the rows and the values are called in the tooltip and the table,
  // for a chart whose title already says it and whose axes stay bare.
  categoryLabel: PropTypes.string,
  seriesLabel: PropTypes.string,
  // Turns an `xKey` value into what is shown for it.
  formatCategory: PropTypes.func,
  // Counts have no halves: keeps fractions off the value axis.
  isWholeNumbers: PropTypes.bool,
  // The widest a bar may get when there are only a few, in pixels.
  maxBarSize: PropTypes.number,
  // Shows the values as a table in the chart's place.
  isTable: PropTypes.bool,
  ariaLabel: PropTypes.string,
};
