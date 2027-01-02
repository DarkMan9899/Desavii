import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import * as api from '../../../../api/messaging.js';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import PartnerMessagesPageContent from './PartnerMessagesPageContent.jsx';

vi.mock('../../../../api/messaging.js');
vi.mock('../../../../contexts/PartnerContext.jsx', () => ({
  usePartnerContext: vi.fn(),
}));
vi.mock('../../../../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({ user: { id: 1 }, permissions: [] }),
}));

const COMPANY = { id: 15, name: 'Hotel Ani' };
const CONVERSATION = {
  id: 7,
  context_type: 'booking',
  context_id: 42,
  company: COMPANY,
  booking_reference: 'BK-42',
  participants: [{ user_id: 2, first_name: 'Ani', last_name: 'Guest' }],
  last_message_preview: 'Hello',
  unread_count: 0,
  is_archived_for_participant: false,
};

function renderThread(conversation, workspace = 'partner') {
  api.listConversations.mockResolvedValue({ data: [conversation], meta: {} });
  api.getConversation.mockResolvedValue({ data: conversation });
  api.listMessages.mockResolvedValue({ data: [], meta: {} });
  api.listTypingUsers.mockResolvedValue({ data: [] });
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={[`/hy/${workspace}/messages/7`]}>
        <Routes>
          <Route
            path={`/:locale/${workspace}/messages/:conversationId`}
            element={
              <ToastProvider>
                <ConfirmProvider>
                  <PartnerMessagesPageContent />
                </ConfirmProvider>
              </ToastProvider>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const worksAs = (role) =>
  usePartnerContext.mockReturnValue({
    partnerships: [{ partner_id: COMPANY.id, role }],
  });

describe('PartnerMessagesPageContent', () => {
  beforeEach(() => vi.resetAllMocks());

  test('names the company and booking of a conversation and leads to it', async () => {
    worksAs('BOOKING_MANAGER');
    renderThread(CONVERSATION);
    expect(
      await screen.findByRole('link', { name: /Hotel Ani · .*BK-42/ }),
    ).toHaveAttribute('href', '/hy/partner/bookings/42');
    // In the list as well.
    expect(screen.getAllByText(/Hotel Ani · .*BK-42/)).toHaveLength(2);
  });

  test('does not lead an employee to a listing they may not open', async () => {
    worksAs('BOOKING_MANAGER');
    renderThread({
      ...CONVERSATION,
      context_type: 'listing',
      booking_reference: null,
    });
    expect((await screen.findAllByText('Hotel Ani')).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole('link', { name: 'Hotel Ani' }),
    ).not.toBeInTheDocument();
  });

  test('leads an employee to the listing they may read in their workspace', async () => {
    worksAs('BOOKING_MANAGER');
    renderThread(
      { ...CONVERSATION, context_type: 'listing', booking_reference: null },
      'employee',
    );
    expect(
      await screen.findByRole('link', { name: 'Hotel Ani' }),
    ).toHaveAttribute('href', '/hy/employee/listings/42');
  });

  test("does not lead into a company the person is only somebody's guest of", async () => {
    usePartnerContext.mockReturnValue({
      partnerships: [{ partner_id: 99, role: 'OWNER' }],
    });
    renderThread(CONVERSATION);
    await screen.findAllByText(/Hotel Ani/);
    expect(
      screen.queryByRole('link', { name: /Hotel Ani/ }),
    ).not.toBeInTheDocument();
  });

  test('says nothing about a conversation between colleagues', async () => {
    worksAs('OWNER');
    renderThread({
      ...CONVERSATION,
      context_type: null,
      context_id: null,
      company: null,
      booking_reference: null,
    });
    // In the list and above the thread.
    await waitFor(() =>
      expect(screen.getAllByText('Ani Guest')).toHaveLength(2),
    );
    expect(screen.queryByText(/Hotel Ani/)).not.toBeInTheDocument();
  });
});
