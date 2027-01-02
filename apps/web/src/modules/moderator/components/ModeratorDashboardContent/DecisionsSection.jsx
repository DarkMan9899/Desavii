/**
 * The decisions already made in a period. Every number opens the history
 * with the same period, so it can be checked against the records.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import DashboardSection from '../../../../components/workspace/DashboardSection.jsx';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import MetricGrid from '../../../../components/workspace/MetricGrid.jsx';
import PeriodPicker from '../../../../components/workspace/PeriodPicker.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { statusLabelKey } from '../../../../utils/recordStatus.js';
import { STATUS_KINDS } from '../../constants/decisions.js';
import useModeratorHref from '../../hooks/useModeratorHref.js';

const PREFIX = 'moderator.dashboard.decisions';

export default function DecisionsSection({ summary }) {
  const { t } = useTranslation();
  const { formatDay, formatNumber } = useWorkspaceFormat();
  const href = useModeratorHref();
  const { period, isTooLong, changePeriod, query } = summary;
  const { data } = query;

  const historyHref = (filters) =>
    href('history', {
      ...filters,
      dateFrom: data.period.from,
      dateTo: data.period.to,
    });
  const describeResults = (results) =>
    results
      .map(({ action, decision, total }) =>
        t(`${PREFIX}.result`, {
          status: t(statusLabelKey(STATUS_KINDS[action], decision)),
          value: formatNumber(total),
        }),
      )
      .join(' · ');

  return (
    <DashboardSection
      title={t(`${PREFIX}.heading`)}
      description={
        data &&
        t(`${PREFIX}.description`, {
          from: formatDay(data.period.from),
          to: formatDay(data.period.to),
        })
      }
      controls={
        <PeriodPicker
          period={period}
          isTooLong={isTooLong}
          onChange={changePeriod}
        />
      }
      isUpdating={query.isPlaceholderData}
    >
      {data ? (
        <MetricGrid
          metrics={[
            {
              id: 'all',
              label: t(`${PREFIX}.all`),
              value: formatNumber(data.total),
              detail: t(`${PREFIX}.allNote`),
              href: historyHref(),
            },
            {
              id: 'own',
              label: t(`${PREFIX}.own`),
              value: formatNumber(data.own),
              detail: t(`${PREFIX}.ownNote`),
              href: historyHref({ isOwn: 'true' }),
            },
            ...data.subjects.map(({ subject, total, results }) => ({
              id: subject,
              label: t(`moderator.history.subject.${subject}`),
              value: formatNumber(total),
              detail: describeResults(results) || t('workspace.period.nothing'),
              href: historyHref({ subject }),
            })),
          ]}
        />
      ) : (
        <DetailState query={query} errorTitle={t(`${PREFIX}.error`)} />
      )}
    </DashboardSection>
  );
}

DecisionsSection.propTypes = {
  // What `useDecisionSummary` returns.
  summary: PropTypes.shape({
    period: PropTypes.shape({}).isRequired,
    isTooLong: PropTypes.bool.isRequired,
    changePeriod: PropTypes.func.isRequired,
    query: PropTypes.shape({
      data: PropTypes.shape({
        period: PropTypes.shape({
          from: PropTypes.string,
          to: PropTypes.string,
        }),
        total: PropTypes.number,
        own: PropTypes.number,
        subjects: PropTypes.arrayOf(PropTypes.shape({})),
      }),
      isPlaceholderData: PropTypes.bool,
    }).isRequired,
  }).isRequired,
};
