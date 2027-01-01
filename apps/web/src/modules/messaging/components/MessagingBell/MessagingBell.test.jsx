import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MessagingBell from './MessagingBell.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import {
  getUnreadConversationCount,
  listConversations,
} from '../../../../api/messaging.js';

vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));
vi.mock('../../../../api/messaging.js', () => ({
  getUnreadConversationCount: vi.fn(),
  listConversations: vi.fn(),
}));

function renderBell(props = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/hy']}>
        <Routes>
          <Route
            path="/:locale"
            // eslint-disable-next-line react/jsx-props-no-spreading -- test-only prop passthrough
            element={<MessagingBell {...props} />}
          />
          <Route
            path="/:locale/partner/messages/7"
            element={<p>partner-thread</p>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('MessagingBell (apps/web/src/modules/messaging)', () => {
  beforeEach(() => {
    getUnreadConversationCount.mockReset();
    listConversations.mockReset();
  });

  test('renders nothing for a logged-out visitor', () => {
    useAuth.mockReturnValue({ isAuthenticated: false, isBootstrapping: false });
    renderBell();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('shows an unread count badge when there are unread conversations', async () => {
    useAuth.mockReturnValue({ isAuthenticated: true, isBootstrapping: false });
    getUnreadConversationCount.mockResolvedValue({
      data: { unread_count: 2 },
    });
    renderBell();
    expect(await screen.findByText('2')).toBeInTheDocument();
  });

  test('caps the displayed badge at "9+"', async () => {
    useAuth.mockReturnValue({ isAuthenticated: true, isBootstrapping: false });
    getUnreadConversationCount.mockResolvedValue({
      data: { unread_count: 15 },
    });
    renderBell();
    expect(await screen.findByText('9+')).toBeInTheDocument();
  });

  test('shows no badge when there are zero unread conversations', async () => {
    useAuth.mockReturnValue({ isAuthenticated: true, isBootstrapping: false });
    getUnreadConversationCount.mockResolvedValue({
      data: { unread_count: 0 },
    });
    renderBell();
    await waitFor(() => expect(getUnreadConversationCount).toHaveBeenCalled());
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  test('opens the dropdown on click', async () => {
    useAuth.mockReturnValue({ isAuthenticated: true, isBootstrapping: false });
    getUnreadConversationCount.mockResolvedValue({
      data: { unread_count: 1 },
    });
    listConversations.mockResolvedValue({
      data: [],
      meta: { has_more: false },
    });
    renderBell();
    const user = userEvent.setup();

    const trigger = await screen.findByRole('button');
    await user.click(trigger);

    expect(
      await screen.findByText('Խոսակցություններ դեռ չկան'),
    ).toBeInTheDocument();
  });

  test('opens a conversation in the workspace it stands in', async () => {
    useAuth.mockReturnValue({ isAuthenticated: true, isBootstrapping: false });
    getUnreadConversationCount.mockResolvedValue({ data: { unread_count: 0 } });
    listConversations.mockResolvedValue({
      data: [
        {
          id: 7,
          participants: [{ user_id: 2, first_name: 'Ani', last_name: 'Guest' }],
          last_message_preview: 'Hello',
        },
      ],
      meta: {},
    });
    renderBell({ workspace: 'partner' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button'));
    expect(await screen.findByRole('link')).toHaveAttribute(
      'href',
      '/hy/partner/messages',
    );
    await user.click(screen.getByText('Hello'));
    expect(await screen.findByText('partner-thread')).toBeVisible();
  });
});
