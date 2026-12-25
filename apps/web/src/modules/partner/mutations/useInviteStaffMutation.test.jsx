/** The page reads `is_email_sent` from what this mutation returns. */
import { describe, test, expect, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import PropTypes from 'prop-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import apiClient from '../../../api/client.js';
import { useInviteStaffMutation } from './useInviteStaffMutation.js';

vi.mock('../../../api/client.js', () => ({ default: { post: vi.fn() } }));

const PARTNER_ID = 5;
const INVITEE = {
  email: 'ani@example.test',
  roleCode: 'EDITOR',
  locale: 'hy',
};

function Wrapper({ children }) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      {children}
    </QueryClientProvider>
  );
}
Wrapper.propTypes = { children: PropTypes.node.isRequired };

describe('useInviteStaffMutation', () => {
  test('returns the invitation itself, not the envelope the API sends it in', async () => {
    const invitation = { id: 9, is_email_sent: true };
    // What axios resolves to: the API's `{ data }` envelope is the body.
    apiClient.post.mockResolvedValue({ data: { data: invitation } });
    const { result } = renderHook(() => useInviteStaffMutation(PARTNER_ID), {
      wrapper: Wrapper,
    });

    let returned;
    await act(async () => {
      returned = await result.current.mutateAsync(INVITEE);
    });

    expect(returned).toEqual(invitation);
    expect(apiClient.post).toHaveBeenCalledWith(
      `/partners/${PARTNER_ID}/staff/invitations`,
      INVITEE,
    );
  });
});
