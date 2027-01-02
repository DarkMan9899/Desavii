/** Who holds the Marketing role, with ways to give it and take it away. */

import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import {
  useDemoteFromMarketingMutation,
  usePromoteToMarketingMutation,
} from '../../../blog/index.js';
import useAdminAction from '../../hooks/useAdminAction.js';
import { useAdminUsersQuery } from '../../queries/useAdminUsersQuery.js';
import ActionButton from '../shared/ActionButton.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import UserPickerDialog from '../shared/UserPickerDialog.jsx';

const ROLE = 'MARKETING';
const ICON_SIZE = 16;
const fullName = (user) => `${user.first_name} ${user.last_name}`;

export default function MarketingAccessPanel() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const runAction = useAdminAction();
  const queryClient = useQueryClient();
  const query = useAdminUsersQuery({ role: ROLE });
  const promoteMutation = usePromoteToMarketingMutation();
  const demoteMutation = useDemoteFromMarketingMutation();
  const [isChoosing, setIsChoosing] = useState(false);
  const closeDialog = useCallback(() => setIsChoosing(false), []);
  const holders = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );

  const reloadUsers = () =>
    queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });

  const revokeAction = (user) => ({
    label: t('admin.blog.revokeAction'),
    isRunning: demoteMutation.isPending && demoteMutation.variables === user.id,
    run: () =>
      runAction({
        confirmation: {
          title: t('admin.blog.revokeConfirmTitle', { name: fullName(user) }),
          description: t('admin.blog.revokeConfirmDescription'),
          confirmLabel: t('admin.blog.revokeAction'),
          isDestructive: true,
        },
        perform: async () => {
          await demoteMutation.mutateAsync(user.id);
          await reloadUsers();
        },
        successMessage: t('admin.blog.revokeSuccess'),
        errorMessage: t('admin.blog.roleError'),
      }),
  });

  const columns = [
    {
      key: 'name',
      header: t('admin.users.table.name'),
      render: (user) => (
        <RecordLink kind="user" id={user.id}>
          {fullName(user)}
        </RecordLink>
      ),
    },
    { key: 'email', header: t('admin.users.table.email') },
    {
      key: 'actions',
      header: '',
      render: (user) => <ActionButton action={revokeAction(user)} />,
    },
  ];

  return (
    <AdminPanel
      title={t('admin.blog.marketingRoleHeading')}
      description={t('admin.blog.marketingRoleDescription')}
      actions={
        <Button
          variant="secondary"
          onClick={() => setIsChoosing(true)}
          iconLeft={<UserPlus size={ICON_SIZE} aria-hidden="true" />}
        >
          {t('admin.blog.grantAction')}
        </Button>
      }
      isFlush
    >
      <AdminTable
        caption={t('admin.blog.marketingRoleHeading')}
        columns={columns}
        rows={holders}
        query={query}
        emptyTitle={t('admin.blog.marketingRoleEmpty')}
        isFramed={false}
      />
      {isChoosing && (
        <UserPickerDialog
          title={t('admin.blog.grantAction')}
          description={t('admin.blog.grantDescription')}
          roleCode={ROLE}
          heldNote={t('admin.blog.alreadyMarketing')}
          confirmLabel={t('admin.blog.grantConfirmAction')}
          onConfirm={async (user) => {
            await promoteMutation.mutateAsync(user.id);
            reloadUsers();
            showToast(t('admin.blog.grantSuccess'), { variant: 'success' });
          }}
          onClose={closeDialog}
        />
      )}
    </AdminPanel>
  );
}
