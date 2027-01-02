import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import PartnerStaffPageContent from './PartnerStaffPageContent.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import { useStaffQuery } from '../../queries/useStaffQuery.js';
import { useStaffInvitationsQuery } from '../../queries/useStaffInvitationsQuery.js';
import { useInviteStaffMutation } from '../../mutations/useInviteStaffMutation.js';
import { useRevokeInvitationMutation } from '../../mutations/useRevokeInvitationMutation.js';
import { useUpdateStaffRoleMutation } from '../../mutations/useUpdateStaffRoleMutation.js';
import { useRemoveStaffMutation } from '../../mutations/useRemoveStaffMutation.js';
import hy from '../../../../../public/locales/hy/common.json';

vi.mock('../../../../contexts/PartnerContext.jsx', () => ({
  usePartnerContext: vi.fn(),
}));
vi.mock('../../queries/useStaffQuery.js', () => ({ useStaffQuery: vi.fn() }));
vi.mock('../../queries/useStaffInvitationsQuery.js', () => ({
  useStaffInvitationsQuery: vi.fn(),
}));
vi.mock('../../mutations/useInviteStaffMutation.js', () => ({
  useInviteStaffMutation: vi.fn(),
}));
vi.mock('../../mutations/useRevokeInvitationMutation.js', () => ({
  useRevokeInvitationMutation: vi.fn(),
}));
vi.mock('../../mutations/useUpdateStaffRoleMutation.js', () => ({
  useUpdateStaffRoleMutation: vi.fn(),
}));
vi.mock('../../mutations/useRemoveStaffMutation.js', () => ({
  useRemoveStaffMutation: vi.fn(),
}));

const STAFF = [
  {
    id: 1,
    user_id: 10,
    email: 'owner@example.com',
    first_name: 'Ann',
    last_name: 'Owner',
    role: 'OWNER',
    role_name: 'Owner',
    since: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 2,
    user_id: 20,
    email: 'editor@example.com',
    first_name: 'Ed',
    last_name: 'Itor',
    role: 'EDITOR',
    role_name: 'Editor',
    since: '2026-02-01T00:00:00.000Z',
  },
];

const INVITATIONS = [
  {
    id: 5,
    email: 'pending@example.com',
    role: 'MANAGER',
    role_name: 'Manager',
    expires_at: '2026-12-01T00:00:00.000Z',
    created_at: '2026-06-01T00:00:00.000Z',
  },
];

// The tests run in the default language, Armenian.
const texts = hy.partner.staff;

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/hy/partner/staff']}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route
              path="/:locale/partner/staff"
              element={<PartnerStaffPageContent />}
            />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

const rowOf = (text) => screen.getByText(text).closest('tr');
const signInAs = (role) =>
  usePartnerContext.mockReturnValue({
    activePartnerId: 3,
    activePartner: { role, display_name: 'Sevan Tours' },
  });
const idle = (mutateAsync) => ({ mutateAsync, isPending: false });

describe('PartnerStaffPageContent', () => {
  let invite;
  let remove;
  let revoke;
  let updateRole;

  beforeEach(() => {
    vi.clearAllMocks();
    invite = vi.fn().mockResolvedValue({ is_email_sent: true });
    remove = vi.fn().mockResolvedValue({});
    revoke = vi.fn().mockResolvedValue({});
    updateRole = vi.fn().mockResolvedValue({});
    signInAs('OWNER');
    useStaffQuery.mockReturnValue({ data: STAFF, isPending: false });
    useStaffInvitationsQuery.mockReturnValue({
      data: INVITATIONS,
      isPending: false,
    });
    useInviteStaffMutation.mockReturnValue(idle(invite));
    useRevokeInvitationMutation.mockReturnValue(idle(revoke));
    useUpdateStaffRoleMutation.mockReturnValue(idle(updateRole));
    useRemoveStaffMutation.mockReturnValue(idle(remove));
  });

  async function inviteSomebody(user, email) {
    await user.click(screen.getByRole('button', { name: texts.inviteAction }));
    if (email) {
      await user.type(
        screen.getByLabelText(new RegExp(texts.inviteModal.emailLabel)),
        email,
      );
    }
    await user.click(
      screen.getByRole('button', { name: texts.inviteModal.submitAction }),
    );
  }

  test('shows the owner the team and the open invitations', () => {
    renderPage();
    const team = screen.getByRole('table', { name: texts.membersHeading });
    expect(within(team).getByText('owner@example.com')).toBeVisible();
    expect(within(team).getByText('editor@example.com')).toBeVisible();
    const invitations = screen.getByRole('table', {
      name: texts.pendingInvitationsHeading,
    });
    expect(within(invitations).getByText('pending@example.com')).toBeVisible();
  });

  test('shows the invitations after the team, never pushed down by it', () => {
    useStaffQuery.mockReturnValue({ data: undefined, isPending: true });
    renderPage();
    expect(
      screen.queryByText(texts.pendingInvitationsHeading),
    ).not.toBeInTheDocument();
  });

  test('sends an invitation, as an employee unless said otherwise', async () => {
    const user = userEvent.setup();
    renderPage();
    await inviteSomebody(user, 'newperson@example.com');
    expect(invite).toHaveBeenCalledWith({
      email: 'newperson@example.com',
      // Phase 1.4 (D24): an employee is stored as BOOKING_MANAGER.
      roleCode: 'BOOKING_MANAGER',
      locale: 'hy',
    });
    expect(await screen.findByText(texts.inviteSuccess)).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('sends nothing without a proper email address', async () => {
    const user = userEvent.setup();
    renderPage();
    await inviteSomebody(user);
    expect(screen.getByText(texts.inviteModal.emailRequired)).toBeVisible();
    await user.type(
      screen.getByLabelText(new RegExp(texts.inviteModal.emailLabel)),
      'somebody',
    );
    await user.click(
      screen.getByRole('button', { name: texts.inviteModal.submitAction }),
    );
    expect(screen.getByText(texts.inviteModal.emailInvalid)).toBeVisible();
    expect(invite).not.toHaveBeenCalled();
  });

  test('says so when the invitation exists but its email was not sent', async () => {
    invite.mockResolvedValue({ is_email_sent: false });
    const user = userEvent.setup();
    renderPage();
    await inviteSomebody(user, 'newperson@example.com');
    expect(await screen.findByText(texts.inviteEmailFailed)).toBeVisible();
    expect(screen.queryByText(texts.inviteSuccess)).not.toBeInTheDocument();
  });

  test('keeps the dialog open when the invitation fails', async () => {
    invite.mockRejectedValue(new Error('refused'));
    const user = userEvent.setup();
    renderPage();
    await inviteSomebody(user, 'newperson@example.com');
    expect(await screen.findByText(texts.inviteError)).toBeVisible();
    expect(screen.getByRole('dialog')).toBeVisible();
  });

  test('changes a role once another one is chosen and saved', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      within(rowOf('editor@example.com')).getByRole('button', {
        name: texts.changeRoleAction,
      }),
    );
    const save = screen.getByRole('button', { name: texts.roleDialog.save });
    expect(save).toBeDisabled();
    await user.click(
      screen.getByRole('radio', { name: new RegExp(texts.roles.MANAGER) }),
    );
    expect(updateRole).not.toHaveBeenCalled();
    await user.click(save);
    expect(updateRole).toHaveBeenCalledWith({
      employeeId: 2,
      roleCode: 'MANAGER',
    });
    expect(await screen.findByText(texts.roleChangeSuccess)).toBeVisible();
  });

  test('offers nothing to do with the owner', () => {
    renderPage();
    expect(
      within(rowOf('owner@example.com')).queryByRole('button'),
    ).not.toBeInTheDocument();
  });

  test('removes a member only after asking', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      within(rowOf('editor@example.com')).getByRole('button', {
        name: texts.removeAction,
      }),
    );
    expect(
      screen.getByText(texts.removeConfirmTitle.replace('{{name}}', 'Ed Itor')),
    ).toBeVisible();
    expect(remove).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole('button', { name: texts.removeConfirmAction }),
    );
    expect(remove).toHaveBeenCalledWith(2);
  });

  test('revokes an invitation only after asking', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      within(rowOf('pending@example.com')).getByRole('button', {
        name: texts.revokeAction,
      }),
    );
    expect(revoke).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole('button', { name: texts.revokeConfirmAction }),
    );
    expect(revoke).toHaveBeenCalledWith(5);
  });

  test('says why somebody of the company is not invited, and keeps the form', async () => {
    invite.mockRejectedValue({ status: 409, code: 'ALREADY_STAFF_MEMBER' });
    const user = userEvent.setup();
    renderPage();
    await inviteSomebody(user, 'editor@example.com');
    expect(
      await screen.findByText(hy.apiErrors.codes.ALREADY_STAFF_MEMBER),
    ).toBeVisible();
    expect(screen.getByDisplayValue('editor@example.com')).toBeVisible();
  });

  test('shows an employee the team, and nothing to change', () => {
    signInAs('EDITOR');
    renderPage();
    expect(screen.getByText('owner@example.com')).toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(
      screen.queryByText(texts.pendingInvitationsHeading),
    ).not.toBeInTheDocument();
    expect(useStaffInvitationsQuery).toHaveBeenCalledWith(3, {
      enabled: false,
    });
  });

  test('says so, with a way to retry, when the team cannot be loaded', async () => {
    const refetch = vi.fn();
    useStaffQuery.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      refetch,
    });
    const user = userEvent.setup();
    renderPage();
    await user.click(
      screen.getByRole('button', { name: hy.workspace.common.retry }),
    );
    expect(refetch).toHaveBeenCalled();
  });
});
