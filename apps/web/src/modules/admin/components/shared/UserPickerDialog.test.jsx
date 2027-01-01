import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import UserPickerDialog from './UserPickerDialog.jsx';
import { useAdminUsersQuery } from '../../queries/useAdminUsersQuery.js';

vi.mock('../../queries/useAdminUsersQuery.js', () => ({
  useAdminUsersQuery: vi.fn(),
}));

const user = (id, name, roleCodes) => ({
  id,
  first_name: name,
  last_name: 'Petrosyan',
  email: `${name.toLowerCase()}@example.com`,
  role_codes: roleCodes,
});
const USERS = [user(1, 'Anna', ['CUSTOMER']), user(2, 'Aram', ['MANAGER'])];
const GIVE = { name: 'Give' };

function renderPicker(onConfirm = vi.fn().mockResolvedValue()) {
  const onClose = vi.fn();
  render(
    <UserPickerDialog
      title="New manager"
      description="Pick a person"
      roleCode="MANAGER"
      heldNote="Already a manager"
      confirmLabel="Give"
      onConfirm={onConfirm}
      onClose={onClose}
    />,
  );
  return { onConfirm, onClose };
}

const showUsers = (results) =>
  useAdminUsersQuery.mockReturnValue({
    data: { pages: [{ results }] },
    isPending: false,
    isError: false,
  });

describe('UserPickerDialog', () => {
  beforeEach(() => showUsers(USERS));

  test('looks among active users only', () => {
    renderPicker();
    expect(useAdminUsersQuery).toHaveBeenCalledWith({
      keyword: '',
      status: 'ACTIVE',
    });
  });

  test('whoever holds the role is shown, marked, and cannot be chosen', () => {
    renderPicker();
    expect(screen.getByRole('radio', { name: /Aram/ })).toBeDisabled();
    expect(screen.getByText('Already a manager')).toBeInTheDocument();
    expect(screen.getByRole('button', GIVE)).toBeDisabled();
  });

  test('gives the role to the chosen person, then closes', async () => {
    const { onConfirm, onClose } = renderPicker();
    await userEvent.click(screen.getByRole('radio', { name: /Anna/ }));
    await userEvent.click(screen.getByRole('button', GIVE));
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  test('a failure keeps the dialog and the choice, and says why', async () => {
    const { onClose } = renderPicker(
      vi.fn().mockRejectedValue({ status: 500 }),
    );
    await userEvent.click(screen.getByRole('radio', { name: /Anna/ }));
    await userEvent.click(screen.getByRole('button', GIVE));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Anna/ })).toBeChecked();
    expect(onClose).not.toHaveBeenCalled();
  });

  test('says when nobody is found', () => {
    showUsers([]);
    renderPicker();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).not.toBeEmptyDOMElement();
  });
});
