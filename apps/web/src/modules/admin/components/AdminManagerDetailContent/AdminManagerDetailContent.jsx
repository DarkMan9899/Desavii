/**
 * AdminManagerDetailContent — `/:locale/admin/managers/:id`. The companies
 * one manager looks after, with assigning and removing them, and the size
 * of that work: companies, their bookings, listings the manager created.
 */

import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import {
  useManagerDetailQuery,
  useUnassignCompanyMutation,
} from '../../../managers/index.js';
import useAdminAction from '../../hooks/useAdminAction.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import ActionButton from '../shared/ActionButton.jsx';
import AdminRecordFallback from '../shared/AdminRecordFallback.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import MetricGrid from '../shared/MetricGrid.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import AssignCompanyDialog from './AssignCompanyDialog.jsx';

const ICON_SIZE = 16;

export default function AdminManagerDetailContent() {
  const { t } = useTranslation();
  const { id } = useParams();
  const managerUserId = Number(id);
  const { formatDate, formatNumber } = useAdminFormat();
  const runAction = useAdminAction();
  const query = useManagerDetailQuery(managerUserId);
  const unassignMutation = useUnassignCompanyMutation();
  const [isAssigning, setIsAssigning] = useState(false);
  const closeDialog = useCallback(() => setIsAssigning(false), []);
  const trail = [{ label: t('admin.managers.heading'), path: 'managers' }];

  if (!query.data) {
    return (
      <AdminRecordFallback
        trail={trail}
        query={query}
        errorTitle={t('admin.managerDetail.error.title')}
      />
    );
  }

  const { manager, assignments, dashboard } = query.data;

  const getUnassignAction = (assignment) => ({
    label: t('admin.managerDetail.unassignAction'),
    isRunning:
      unassignMutation.isPending &&
      unassignMutation.variables?.partnerId === assignment.partner_id,
    run: () =>
      runAction({
        confirmation: {
          title: t('admin.managerDetail.unassignConfirmTitle', {
            name: assignment.display_name,
          }),
          description: t('admin.managerDetail.unassignConfirmDescription'),
          confirmLabel: t('admin.managerDetail.unassignAction'),
          isDestructive: true,
        },
        perform: () =>
          unassignMutation.mutateAsync({
            userId: managerUserId,
            partnerId: assignment.partner_id,
          }),
        successMessage: t('admin.managerDetail.unassignSuccess'),
        errorMessage: t('admin.managerDetail.unassignError'),
      }),
  });

  const columns = [
    {
      key: 'name',
      header: t('admin.partners.table.name'),
      render: (assignment) => (
        <RecordLink kind="partner" id={assignment.partner_id}>
          {assignment.display_name}
        </RecordLink>
      ),
    },
    {
      key: 'verification',
      header: t('admin.partners.table.verification'),
      render: (assignment) => (
        <AdminStatusBadge
          kind="partnerVerification"
          status={assignment.verification_status}
        />
      ),
    },
    {
      key: 'assigned',
      header: t('admin.managerDetail.assignedAt'),
      isNoWrap: true,
      render: (assignment) => formatDate(assignment.assigned_at),
    },
    {
      key: 'actions',
      header: '',
      render: (assignment) => (
        <ActionButton action={getUnassignAction(assignment)} />
      ),
    },
  ];

  return (
    <AdminPage
      title={`${manager.first_name} ${manager.last_name}`}
      description={manager.email}
      trail={trail}
    >
      <MetricGrid
        metrics={[
          {
            id: 'companies',
            label: t('admin.managerDetail.stats.companies'),
            value: formatNumber(dashboard.counts.companies),
          },
          {
            id: 'bookings',
            label: t('admin.managerDetail.stats.bookings'),
            value: formatNumber(dashboard.counts.bookings),
          },
          {
            id: 'listings',
            label: t('admin.managerDetail.stats.listingsCreated'),
            value: formatNumber(query.data.listings_created_count),
          },
        ]}
      />
      <AdminPanel
        title={t('admin.managerDetail.assignmentsHeading')}
        actions={
          <Button
            size="sm"
            onClick={() => setIsAssigning(true)}
            iconLeft={<Plus size={ICON_SIZE} aria-hidden="true" />}
          >
            {t('admin.managerDetail.assignHeading')}
          </Button>
        }
        emptyText={
          assignments.length === 0
            ? t('admin.managerDetail.assignments.empty')
            : undefined
        }
        isFlush={assignments.length > 0}
      >
        <AdminTable
          caption={t('admin.managerDetail.assignmentsHeading')}
          columns={columns}
          rows={assignments}
          rowKey="partner_id"
          query={query}
          emptyTitle={t('admin.managerDetail.assignments.empty')}
          isFramed={false}
        />
      </AdminPanel>
      {isAssigning && (
        <AssignCompanyDialog
          managerUserId={managerUserId}
          assignedPartnerIds={assignments.map((row) => row.partner_id)}
          onClose={closeDialog}
        />
      )}
    </AdminPage>
  );
}
