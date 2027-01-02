/**
 * What happened in the chosen period, next to the equally long one before
 * it: what is new, day by day, and how the bookings made in it stand now.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import useSectionHref from '../../hooks/useSectionHref.js';
import { statusOptions } from '../../utils/adminStatus.js';
import AdminLink from '../shared/AdminLink.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import MetricGrid from '../shared/MetricGrid.jsx';
import RecordRows from '../shared/RecordRows.jsx';
import BarList from '../../../../components/workspace/BarList.jsx';
import DailyChartPanel from '../../../../components/workspace/DailyChartPanel.jsx';
import DashboardSection from '../../../../components/workspace/DashboardSection.jsx';
import styles from './PeriodSection.module.scss';

const PREFIX = 'admin.dashboard.period';
// Lists open with the newest first, so what is counted here leads them.
const METRICS = [
  { key: 'users', sectionId: 'users' },
  { key: 'partners', sectionId: 'partners' },
  { key: 'listings', sectionId: 'listings', filters: { status: '' } },
  { key: 'bookings', sectionId: 'bookings', isByDate: true },
  { key: 'reviews', sectionId: 'reviews', filters: { hasReports: '' } },
  { key: 'review_reports', sectionId: 'reviews' },
  { key: 'inquiries', sectionId: 'contact-inquiries' },
];

export default function PeriodSection({ data, controls, isUpdating }) {
  const { t } = useTranslation();
  const { formatAmount, formatChange, formatDay, formatNumber } =
    useAdminFormat();
  const sectionHref = useSectionHref();
  const { from, to } = data.range;
  const byDate = { createdFrom: from, createdTo: to };
  const isOneDay = from === to;

  const metrics = METRICS.map(({ key, sectionId, filters, isByDate }) => ({
    id: key,
    figures: data.period[key],
    href: sectionHref(sectionId, isByDate ? byDate : filters),
  }))
    .filter(({ figures, href }) => Boolean(figures) && href !== null)
    .map(({ id, figures, href }) => ({
      id,
      href,
      label: t(`${PREFIX}.new.${id}`),
      value: formatNumber(figures.current),
      detail: t('workspace.period.before', {
        value: formatNumber(figures.previous),
        change: formatChange(figures.current - figures.previous),
      }),
    }));

  if (metrics.length === 0) return null;

  const statuses = data.bookings_by_status;
  const statusRows =
    statuses &&
    statusOptions(
      t,
      'booking',
      statuses.map(({ status }) => status),
    ).map(({ value, label }, index) => {
      const href = sectionHref('bookings', { status: value, ...byDate });
      return {
        key: value,
        name: href ? <AdminLink href={href}>{label}</AdminLink> : label,
        value: statuses[index].total,
      };
    });
  const amounts = data.booking_value_by_currency;

  return (
    <DashboardSection
      title={t(`${PREFIX}.heading`)}
      description={
        isOneDay
          ? formatDay(from)
          : t('workspace.period.shown', {
              from: formatDay(from),
              to: formatDay(to),
            })
      }
      controls={controls}
      isUpdating={isUpdating}
    >
      <MetricGrid metrics={metrics} />
      <div className={styles.charts}>
        {data.bookings_by_day && !isOneDay && (
          <DailyChartPanel
            title={t(`${PREFIX}.bookingsByDay`)}
            seriesLabel={t(`${PREFIX}.new.bookings`)}
            days={data.bookings_by_day}
          />
        )}
        {data.users_by_day && !isOneDay && (
          <DailyChartPanel
            title={t(`${PREFIX}.usersByDay`)}
            seriesLabel={t(`${PREFIX}.new.users`)}
            days={data.users_by_day}
          />
        )}
        {statusRows && (
          <AdminPanel
            title={t(`${PREFIX}.bookingsByStatus`)}
            description={t(`${PREFIX}.bookingsByStatusNote`)}
            emptyText={
              statusRows.length === 0
                ? t('workspace.period.nothing')
                : undefined
            }
          >
            <BarList rows={statusRows} />
          </AdminPanel>
        )}
        {amounts && (
          <AdminPanel
            title={t('admin.dashboard.bookingValue.heading')}
            description={t('admin.dashboard.bookingValue.note')}
            emptyText={
              amounts.length === 0 ? t('workspace.period.nothing') : undefined
            }
          >
            <RecordRows
              rows={amounts.map(({ currency_code: code, total }) => ({
                key: code,
                name: code,
                detail: <strong>{formatAmount(total, code)}</strong>,
              }))}
            />
          </AdminPanel>
        )}
      </div>
    </DashboardSection>
  );
}

const comparisonShape = PropTypes.shape({
  current: PropTypes.number.isRequired,
  previous: PropTypes.number.isRequired,
});
const daysShape = PropTypes.arrayOf(
  PropTypes.shape({ day: PropTypes.string, total: PropTypes.number }),
);

PeriodSection.propTypes = {
  // The dashboard; `null` where the role may not know.
  data: PropTypes.shape({
    range: PropTypes.shape({
      from: PropTypes.string.isRequired,
      to: PropTypes.string.isRequired,
    }).isRequired,
    period: PropTypes.objectOf(comparisonShape).isRequired,
    bookings_by_day: daysShape,
    users_by_day: daysShape,
    bookings_by_status: PropTypes.arrayOf(
      PropTypes.shape({ status: PropTypes.string, total: PropTypes.number }),
    ),
    booking_value_by_currency: PropTypes.arrayOf(
      PropTypes.shape({
        currency_code: PropTypes.string,
        total: PropTypes.number,
      }),
    ),
  }).isRequired,
  controls: PropTypes.node.isRequired,
  isUpdating: PropTypes.bool.isRequired,
};
