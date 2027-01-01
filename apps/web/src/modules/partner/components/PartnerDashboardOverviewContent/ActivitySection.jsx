/**
 * Bookings over a period, next to the equally long one before it: how many
 * came, were confirmed and were cancelled, day by day, and how those that
 * came stand now.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import BarList from '../../../../components/workspace/BarList.jsx';
import DailyChartPanel from '../../../../components/workspace/DailyChartPanel.jsx';
import DashboardSection from '../../../../components/workspace/DashboardSection.jsx';
import MetricGrid from '../../../../components/workspace/MetricGrid.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import PanelPair from '../../../../components/workspace/PanelPair.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { statusOptions } from '../../../../utils/recordStatus.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';

const PREFIX = 'partner.dashboard.activity';

export default function ActivitySection({
  activity,
  range,
  controls,
  isUpdating,
}) {
  const { t } = useTranslation();
  const { formatChange, formatDay, formatNumber } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const { from, to } = range;
  const byDate = { createdFrom: from, createdTo: to };
  const isOneDay = from === to;
  const statuses = activity.by_status;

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
      <MetricGrid
        metrics={['received', 'confirmed', 'cancelled'].map((id) => ({
          id,
          // Only the day a booking came on is something the list filters by.
          href: id === 'received' ? partnerHref('bookings', byDate) : undefined,
          label: t(`${PREFIX}.${id}`),
          value: formatNumber(activity[id].current),
          detail: t('workspace.period.before', {
            value: formatNumber(activity[id].previous),
            change: formatChange(activity[id].current - activity[id].previous),
          }),
        }))}
      />
      <PanelPair>
        {!isOneDay && (
          <DailyChartPanel
            title={t(`${PREFIX}.byDay`)}
            seriesLabel={t(`${PREFIX}.received`)}
            days={activity.by_day}
          />
        )}
        <Panel
          title={t(`${PREFIX}.byStatus`)}
          description={t(`${PREFIX}.byStatusNote`)}
          emptyText={
            statuses.length === 0 ? t('workspace.period.nothing') : undefined
          }
        >
          <BarList
            rows={statusOptions(
              t,
              'booking',
              statuses.map(({ status }) => status),
            ).map(({ value, label }, index) => ({
              key: value,
              name: (
                <TextLink
                  href={partnerHref('bookings', { status: value, ...byDate })}
                >
                  {label}
                </TextLink>
              ),
              value: statuses[index].total,
            }))}
          />
        </Panel>
      </PanelPair>
    </DashboardSection>
  );
}

const comparisonShape = PropTypes.shape({
  current: PropTypes.number.isRequired,
  previous: PropTypes.number.isRequired,
}).isRequired;

ActivitySection.propTypes = {
  activity: PropTypes.shape({
    received: comparisonShape,
    confirmed: comparisonShape,
    cancelled: comparisonShape,
    by_status: PropTypes.arrayOf(
      PropTypes.shape({ status: PropTypes.string, total: PropTypes.number }),
    ).isRequired,
    by_day: PropTypes.arrayOf(
      PropTypes.shape({ day: PropTypes.string, total: PropTypes.number }),
    ).isRequired,
  }).isRequired,
  range: PropTypes.shape({
    from: PropTypes.string.isRequired,
    to: PropTypes.string.isRequired,
  }).isRequired,
  controls: PropTypes.node.isRequired,
  isUpdating: PropTypes.bool.isRequired,
};
