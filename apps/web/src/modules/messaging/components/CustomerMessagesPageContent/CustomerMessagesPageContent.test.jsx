import { describe, test, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import hy from '../../../../../public/locales/hy/common.json';
import renderAccountPage from '../../../../../tests/renderAccountPage.jsx';
import {
  getConversation,
  listConversations,
  listMessages,
  listTypingUsers,
  markConversationRead,
} from '../../../../api/messaging.js';
import CustomerMessagesPageContent from './CustomerMessagesPageContent.jsx';

vi.mock('../../../../api/messaging.js');

const CONVERSATION = {
  id: 5,
  status: 'ACTIVE',
  context_type: 'booking',
  context_id: 7,
  booking_reference: 'BK-7',
  company: { id: 3, name: 'Ararat Travel' },
  participants: [
    { user_id: 1, first_name: 'Ana', last_name: 'Smith' },
    { user_id: 2, first_name: 'Ada', last_name: 'Lovelace' },
  ],
  unread_count: 0,
};
const NO_ROWS = { data: [], meta: { next_cursor: null } };

const renderThread = (auth) =>
  renderAccountPage(<CustomerMessagesPageContent />, {
    path: '/messages/:conversationId',
    url: '/messages/5',
    auth,
  });

describe('CustomerMessagesPageContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listConversations.mockResolvedValue({ ...NO_ROWS, data: [CONVERSATION] });
    getConversation.mockResolvedValue({ data: CONVERSATION });
    listMessages.mockResolvedValue(NO_ROWS);
    listTypingUsers.mockResolvedValue({ data: { typing_user_ids: [] } });
    markConversationRead.mockResolvedValue({ data: {} });
  });

  test('a conversation leads to the booking it is about', async () => {
    renderThread();
    expect(
      await screen.findByRole('link', { name: /Ararat Travel.*BK-7/ }),
    ).toHaveAttribute('href', '/hy/account/bookings/7');
  });

  test('someone of that company is not sent to a booking that is not theirs', async () => {
    renderThread({ partnerships: [{ partner_id: 3 }] });
    await screen.findAllByText(/Ararat Travel.*BK-7/);
    expect(
      screen.queryByRole('link', { name: /Ararat Travel.*BK-7/ }),
    ).not.toBeInTheDocument();
  });

  test("another person's conversation is not found, and nothing is offered to retry", async () => {
    getConversation.mockRejectedValue(
      Object.assign(new Error('no'), { status: 404 }),
    );
    listMessages.mockRejectedValue(
      Object.assign(new Error('no'), { status: 404 }),
    );
    renderThread();
    expect(
      await screen.findByRole('heading', {
        name: hy.workspace.common.notFound.title,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: hy.workspace.common.retry }),
    ).not.toBeInTheDocument();
  });
});
