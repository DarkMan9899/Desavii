/**
 * AdminSystemHealthPageContent — `/:locale/admin/system-health`. Whether
 * the database, the cache and the background queues answer, and when that
 * was last checked. Nothing here changes anything.
 */

import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';
import { Button, Card } from '@desavii/ui/components/primitives';
import useAdminFormat, { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import { useAdminSystemHealthQuery } from '../../queries/useAdminSystemHealthQuery.js';
import AdminDetailState from '../shared/AdminDetailState.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import DetailList from '../shared/DetailList.jsx';

const PREFIX = 'admin.systemHealth';
const JOB_COUNTS = ['waiting', 'active', 'delayed', 'failed'];
const ICON_SIZE = 16;

export default function AdminSystemHealthPageContent() {
  const { t } = useTranslation();
  const { formatDateTime, formatNumber } = useAdminFormat();
  const query = useAdminSystemHealthQuery();
  const { data, dataUpdatedAt, isFetching, refetch } = query;

  const describeService = (service) => (
    <>
      <AdminStatusBadge kind="service" status={service.status} />
      {service.latency_ms !== null && (
        <>
          {' '}
          {t(`${PREFIX}.latency`, { value: formatNumber(service.latency_ms) })}
        </>
      )}
    </>
  );

  const columns = [
    {
      key: 'name',
      header: t(`${PREFIX}.queues.table.name`),
      render: (queue) =>
        t(`${PREFIX}.queues.name.${queue.name}`, { defaultValue: queue.name }),
    },
    {
      key: 'status',
      header: t(`${PREFIX}.queues.table.status`),
      render: (queue) => (
        <AdminStatusBadge kind="service" status={queue.status} />
      ),
    },
    ...JOB_COUNTS.map((key) => ({
      key,
      header: t(`${PREFIX}.queues.table.${key}`),
      align: 'right',
      render: (queue) =>
        queue[key] === null ? EMPTY_VALUE : formatNumber(queue[key]),
    })),
  ];

  return (
    <AdminPage
      title={t(`${PREFIX}.heading`)}
      description={
        data
          ? t(`${PREFIX}.checkedAt`, {
              time: formatDateTime(new Date(dataUpdatedAt).toISOString()),
            })
          : undefined
      }
      actions={
        <Button
          variant="secondary"
          onClick={() => refetch()}
          loading={isFetching}
          iconLeft={<RefreshCw size={ICON_SIZE} aria-hidden="true" />}
        >
          {t(`${PREFIX}.refresh`)}
        </Button>
      }
    >
      {data ? (
        <>
          <Card padding="lg">
            <DetailList
              items={[
                {
                  label: t(`${PREFIX}.tiles.database`),
                  value: describeService(data.database),
                },
                {
                  label: t(`${PREFIX}.tiles.cache`),
                  value: describeService(data.cache),
                },
                {
                  label: t(`${PREFIX}.tiles.environment`),
                  value: data.environment,
                },
                { label: t(`${PREFIX}.tiles.version`), value: data.version },
              ]}
            />
          </Card>
          <AdminPanel title={t(`${PREFIX}.queues.heading`)} isFlush>
            <AdminTable
              caption={t(`${PREFIX}.queues.heading`)}
              columns={columns}
              rows={data.queues}
              rowKey="name"
              query={{ isPending: false }}
              emptyTitle={t(`${PREFIX}.queues.empty`)}
              isFramed={false}
            />
          </AdminPanel>
        </>
      ) : (
        <AdminDetailState
          query={query}
          errorTitle={t(`${PREFIX}.error.title`)}
        />
      )}
    </AdminPage>
  );
}
