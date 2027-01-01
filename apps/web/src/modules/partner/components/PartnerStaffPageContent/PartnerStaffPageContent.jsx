/**
 * Staff (`/:locale/partner/staff`): who works in the company and with which
 * role. Every member sees the team; its owner also invites people, changes
 * their role and removes them. The owner's own row has no actions: ownership
 * is not handed over here, and the server refuses it.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Badge, Button } from '@desavii/ui/components/primitives';
import ActionButtons from '../../../../components/workspace/ActionButtons.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import RecordTable from '../../../../components/workspace/RecordTable.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import {
  usePartnerCapability,
  PARTNER_CAPABILITIES,
} from '../../../availability/index.js';
import { useStaffQuery } from '../../queries/useStaffQuery.js';
import { useStaffInvitationsQuery } from '../../queries/useStaffInvitationsQuery.js';
import { useInviteStaffMutation } from '../../mutations/useInviteStaffMutation.js';
import { useRevokeInvitationMutation } from '../../mutations/useRevokeInvitationMutation.js';
import { useUpdateStaffRoleMutation } from '../../mutations/useUpdateStaffRoleMutation.js';
import { useRemoveStaffMutation } from '../../mutations/useRemoveStaffMutation.js';
import { OWNER_ROLE_CODE } from '../../constants/staffRoles.js';
import PartnerPage from '../shared/PartnerPage.jsx';
import ChangeRoleDialog from './ChangeRoleDialog.jsx';
import InviteDialog from './InviteDialog.jsx';

const DIALOGS = Object.freeze({ INVITE: 'invite', ROLE: 'role' });

const fullName = (member) => `${member.first_name} ${member.last_name}`;

export default function PartnerStaffPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatDate } = useWorkspaceFormat();
  const runAction = useWorkspaceAction();
  const { activePartner, activePartnerId } = usePartnerContext();
  const canManage = usePartnerCapability(PARTNER_CAPABILITIES.MANAGE_STAFF);
  // { kind, member }
  const [dialog, setDialog] = useState(null);

  const staffQuery = useStaffQuery(activePartnerId);
  const invitationsQuery = useStaffInvitationsQuery(activePartnerId, {
    enabled: canManage,
  });
  const invite = useInviteStaffMutation(activePartnerId);
  const revoke = useRevokeInvitationMutation(activePartnerId);
  const updateRole = useUpdateStaffRoleMutation(activePartnerId);
  const remove = useRemoveStaffMutation(activePartnerId);
  const closeDialog = () => setDialog(null);

  async function sendInvitation(invitee) {
    const isDone = await runAction({
      perform: () => invite.mutateAsync({ ...invitee, locale }),
      successMessage: (invitation) =>
        invitation.is_email_sent
          ? { text: t('partner.staff.inviteSuccess'), variant: 'success' }
          : { text: t('partner.staff.inviteEmailFailed'), variant: 'warning' },
      errorMessage: t('partner.staff.inviteError'),
    });
    if (isDone) closeDialog();
  }

  async function saveRole(member, roleCode) {
    const isDone = await runAction({
      perform: () =>
        updateRole.mutateAsync({ employeeId: member.id, roleCode }),
      successMessage: t('partner.staff.roleChangeSuccess'),
      errorMessage: t('partner.staff.roleChangeError'),
    });
    if (isDone) closeDialog();
  }

  const removeMember = (member) =>
    runAction({
      confirmation: {
        title: t('partner.staff.removeConfirmTitle', {
          name: fullName(member),
        }),
        description: t('partner.staff.removeConfirmDescription'),
        confirmLabel: t('partner.staff.removeConfirmAction'),
        isDestructive: true,
      },
      perform: () => remove.mutateAsync(member.id),
      successMessage: t('partner.staff.removeSuccess'),
      errorMessage: t('partner.staff.removeError'),
    });

  const revokeInvitation = (invitation) =>
    runAction({
      confirmation: {
        title: t('partner.staff.revokeConfirmTitle', {
          email: invitation.email,
        }),
        description: t('partner.staff.revokeConfirmDescription'),
        confirmLabel: t('partner.staff.revokeConfirmAction'),
        isDestructive: true,
      },
      perform: () => revoke.mutateAsync(invitation.id),
      successMessage: t('partner.staff.revokeSuccess'),
      errorMessage: t('partner.staff.revokeError'),
    });

  const emailColumn = {
    key: 'email',
    header: t('partner.staff.table.email'),
    render: ({ email }) => (
      <TextLink href={`mailto:${email}`}>{email}</TextLink>
    ),
  };
  const roleColumn = {
    key: 'role',
    header: t('partner.staff.table.role'),
    render: ({ role }) => (
      <Badge
        variant={role === OWNER_ROLE_CODE ? 'info' : 'neutral'}
        label={t(`partner.staff.roles.${role}`)}
      />
    ),
  };

  const memberActions = (member) =>
    member.role === OWNER_ROLE_CODE
      ? []
      : [
          {
            id: 'role',
            label: t('partner.staff.changeRoleAction'),
            run: () => setDialog({ kind: DIALOGS.ROLE, member }),
          },
          {
            id: 'remove',
            label: t('partner.staff.removeAction'),
            isRunning: remove.isPending && remove.variables === member.id,
            run: () => removeMember(member),
          },
        ];

  const memberColumns = [
    {
      key: 'name',
      header: t('partner.staff.table.name'),
      render: (member) => fullName(member),
    },
    emailColumn,
    roleColumn,
    {
      key: 'since',
      header: t('partner.staff.table.since'),
      render: ({ since }) => formatDate(since),
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            render: (member) => (
              <ActionButtons actions={memberActions(member)} />
            ),
          },
        ]
      : []),
  ];

  const invitationColumns = [
    emailColumn,
    roleColumn,
    {
      key: 'created_at',
      header: t('partner.staff.table.invited'),
      render: (invitation) => formatDate(invitation.created_at),
    },
    {
      key: 'expires_at',
      header: t('partner.staff.table.expires'),
      render: (invitation) => formatDate(invitation.expires_at),
    },
    {
      key: 'actions',
      render: (invitation) => (
        <ActionButtons
          actions={[
            {
              id: 'revoke',
              label: t('partner.staff.revokeAction'),
              isRunning: revoke.isPending && revoke.variables === invitation.id,
              run: () => revokeInvitation(invitation),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <PartnerPage
      title={t('partner.staff.heading')}
      description={t('partner.staff.description', {
        company: activePartner.display_name,
      })}
      actions={
        canManage && (
          <Button onClick={() => setDialog({ kind: DIALOGS.INVITE })}>
            {t('partner.staff.inviteAction')}
          </Button>
        )
      }
    >
      <Panel title={t('partner.staff.membersHeading')} isFlush>
        <RecordTable
          caption={t('partner.staff.membersHeading')}
          columns={memberColumns}
          rows={staffQuery.data ?? []}
          query={staffQuery}
          emptyTitle={t('partner.staff.emptyStaff')}
          isFramed={false}
        />
      </Panel>
      {/* After the team, which would push it down while loading. */}
      {canManage && !staffQuery.isPending && (
        <Panel
          title={t('partner.staff.pendingInvitationsHeading')}
          description={t('partner.staff.invitationsDescription')}
          isFlush
        >
          <RecordTable
            caption={t('partner.staff.pendingInvitationsHeading')}
            columns={invitationColumns}
            rows={invitationsQuery.data ?? []}
            query={invitationsQuery}
            emptyTitle={t('partner.staff.emptyInvitations')}
            isFramed={false}
          />
        </Panel>
      )}

      {dialog?.kind === DIALOGS.INVITE && (
        <InviteDialog
          onClose={closeDialog}
          onInvite={(invitee) => sendInvitation(invitee)}
          isSending={invite.isPending}
        />
      )}
      {dialog?.kind === DIALOGS.ROLE && (
        <ChangeRoleDialog
          member={dialog.member}
          onClose={closeDialog}
          onSave={(roleCode) => saveRole(dialog.member, roleCode)}
          isSending={updateRole.isPending}
        />
      )}
    </PartnerPage>
  );
}
