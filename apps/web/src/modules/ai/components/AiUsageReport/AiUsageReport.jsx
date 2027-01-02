/**
 * How much the AI features are used, how often they fail, and the last
 * calls: the same report for the whole platform (Admin) and for one company
 * (Partner). The page supplies the query. Read only.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Badge } from '@desavii/ui/components/primitives';
import { ErrorState } from '@desavii/ui/components/feedback-overlays';
import MetricGrid from '../../../../components/workspace/MetricGrid.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import RecordTable from '../../../../components/workspace/RecordTable.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';

const PREFIX = 'ai.usageDashboard';

const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

export default function AiUsageReport({ query }) {
  const { t } = useTranslation();
  const { formatDateTime, formatNumber } = useWorkspaceFormat();
  const { data, isPending, isError, refetch } = query;
  const text = (key) => t(`${PREFIX}.${key}`);
  const stats = data?.stats ?? [];

  const nameColumns = ['feature', 'provider'].map((name) => ({
    key: name,
    header: text(`statsTable.${name}`),
    render: (row) =>
      t(`${PREFIX}.${name}.${row[`${name}_code`]}`, {
        defaultValue: row[`${name}_code`],
      }),
  }));
  const numberColumn = (key, header) => ({
    key,
    header,
    align: 'right',
    render: (row) => formatNumber(row[key]),
  });

  const statsColumns = [
    ...nameColumns,
    numberColumn('call_count', text('statsTable.callCount')),
    numberColumn('total_tokens', text('statsTable.totalTokens')),
    numberColumn('cache_hits', text('statsTable.cacheHits')),
    numberColumn('failure_count', text('statsTable.failureCount')),
    numberColumn('avg_latency_ms', text('statsTable.avgLatencyMs')),
  ];
  const recentColumns = [
    {
      key: 'created_at',
      header: text('recentTable.timestamp'),
      isNoWrap: true,
      render: (row) => formatDateTime(row.created_at),
    },
    ...nameColumns,
    numberColumn('total_tokens', text('recentTable.totalTokens')),
    numberColumn('latency_ms', text('recentTable.latencyMs')),
    {
      key: 'succeeded',
      header: text('recentTable.succeeded'),
      render: (row) => (
        <Badge
          size="sm"
          variant={row.succeeded ? 'success' : 'danger'}
          label={text(
            `recentTable.${row.succeeded ? 'succeededYes' : 'succeededNo'}`,
          )}
        />
      ),
    },
  ];

  if (isError && !data) {
    return (
      <ErrorState
        title={text('error.title')}
        headingLevel={2}
        retryLabel={text('error.retry')}
        onRetry={refetch}
      />
    );
  }

  return (
    <>
      {data && (
        <MetricGrid
          metrics={[
            ['callCount', 'call_count'],
            ['totalTokens', 'total_tokens'],
            ['failureCount', 'failure_count'],
          ].map(([id, key]) => ({
            id,
            label: text(`tiles.${id}`),
            value: formatNumber(sum(stats, key)),
          }))}
        />
      )}
      <Panel title={text('statsTable.heading')} isFlush>
        <RecordTable
          caption={text('statsTable.heading')}
          columns={statsColumns}
          rows={stats}
          rowKey={(row) => `${row.feature_code}:${row.provider_code}`}
          query={{ isPending }}
          emptyTitle={text('statsTable.empty')}
          isFramed={false}
        />
      </Panel>
      <Panel title={text('recentTable.heading')} isFlush>
        <RecordTable
          caption={text('recentTable.heading')}
          columns={recentColumns}
          rows={data?.recent ?? []}
          query={{ isPending }}
          emptyTitle={text('recentTable.empty')}
          isFramed={false}
        />
      </Panel>
    </>
  );
}

AiUsageReport.propTypes = {
  // What React Query returned for `GET /ai/{admin,partner}/usage`.
  query: PropTypes.shape({
    data: PropTypes.shape({
      stats: PropTypes.arrayOf(PropTypes.shape({})),
      recent: PropTypes.arrayOf(PropTypes.shape({})),
    }),
    isPending: PropTypes.bool,
    isError: PropTypes.bool,
    refetch: PropTypes.func,
  }).isRequired,
};
