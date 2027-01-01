/**
 * AdminUserDetailContent — `/:locale/admin/users/:id`. One account: its
 * profile, latest bookings and companies. The three are separate requests,
 * and one that fails says so in its own panel without hiding the others.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Badge } from '@desavii/ui/components/primitives';
import { useAdminUserDetailQuery } from '../../queries/useAdminUserDetailQuery.js';
import { useAdminUserBookingsQuery } from '../../queries/useAdminUserBookingsQuery.js';
import { useAdminUserPartnershipsQuery } from '../../queries/useAdminUserPartnershipsQuery.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import useUserStatusAction from '../../hooks/useUserStatusAction.js';
import ActionButton from '../shared/ActionButton.jsx';
import AdminRecordFallback from '../shared/AdminRecordFallback.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import DetailColumns from '../shared/DetailColumns.jsx';
import DetailList from '../shared/DetailList.jsx';
import RecentBookingsPanel from '../shared/RecentBookingsPanel.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import RecordRows from '../shared/RecordRows.jsx';
import UserRoles from '../shared/UserRoles.jsx';

export default function AdminUserDetailContent() {
  const { t } = useTranslation();
  const { id } = useParams();
  const { formatDate, formatDateTime } = useAdminFormat();
  const getStatusAction = useUserStatusAction();

  const userQuery = useAdminUserDetailQuery(id);
  const bookingsQuery = useAdminUserBookingsQuery(id);
  const partnershipsQuery = useAdminUserPartnershipsQuery(id);

  const user = userQuery.data;
  const partnerships = partnershipsQuery.data ?? [];
  const trail = [{ label: t('admin.users.heading'), path: 'users' }];

  if (!user) {
    return (
      <AdminRecordFallback
        trail={trail}
        query={userQuery}
        errorTitle={t('admin.userDetail.error.title')}
      />
    );
  }

  return (
    <AdminPage
      title={`${user.first_name} ${user.last_name}`}
      trail={trail}
      actions={<ActionButton action={getStatusAction(user)} size="md" />}
    >
      <AdminPanel title={t('admin.userDetail.profile')}>
        <DetailList
          items={[
            { label: t('admin.users.table.email'), value: user.email },
            {
              label: t('admin.users.table.status'),
              value: <AdminStatusBadge kind="user" status={user.status_code} />,
            },
            {
              label: t('admin.userDetail.roles'),
              value: <UserRoles roles={user.role_codes} />,
            },
            {
              label: t('admin.users.table.joined'),
              value: formatDate(user.created_at),
            },
            {
              label: t('admin.userDetail.lastSignIn'),
              value: user.last_login_at
                ? formatDateTime(user.last_login_at)
                : t('admin.userDetail.neverSignedIn'),
            },
          ]}
        />
      </AdminPanel>

      <DetailColumns
        aside={
          <AdminPanel
            title={t('admin.userDetail.partnerships.heading')}
            isLoading={partnershipsQuery.isPending}
            isError={partnershipsQuery.isError}
            onRetry={partnershipsQuery.refetch}
            emptyText={
              partnerships.length === 0
                ? t('admin.userDetail.partnerships.empty')
                : undefined
            }
          >
            <RecordRows
              rows={partnerships.map((membership) => ({
                key: membership.partner_id,
                name: (
                  <RecordLink kind="partner" id={membership.partner_id}>
                    {membership.display_name}
                  </RecordLink>
                ),
                detail: (
                  <Badge
                    variant="info"
                    size="sm"
                    label={t(`partner.staff.roles.${membership.role}`, {
                      defaultValue: membership.role,
                    })}
                  />
                ),
              }))}
            />
          </AdminPanel>
        }
      >
        <RecentBookingsPanel
          title={t('admin.userDetail.bookings.heading')}
          emptyText={t('admin.userDetail.bookings.empty')}
          query={bookingsQuery}
        />
      </DetailColumns>
    </AdminPage>
  );
}
