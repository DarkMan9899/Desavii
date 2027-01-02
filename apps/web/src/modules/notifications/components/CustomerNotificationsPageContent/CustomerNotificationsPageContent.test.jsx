import { describe, test, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import hy from '../../../../../public/locales/hy/common.json';
import renderAccountPage, {
  address,
} from '../../../../../tests/renderAccountPage.jsx';
import {
  archiveNotification,
  deleteNotification,
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../../../api/notifications.js';
import CustomerNotificationsPageContent from './CustomerNotificationsPageContent.jsx';

vi.mock('../../../../api/notifications.js');

const texts = hy.notifications;

const NEWS = {
  id: 9,
  event_type: 'booking.confirmed',
  category: 'BOOKING',
  resource_type: 'booking',
  resource_id: 7,
  payload: { bookingReference: 'BK-7' },
  is_read: false,
  is_archived: false,
  created_at: '2026-07-01T00:00:00Z',
};

const renderPage = (search = '') =>
  renderAccountPage(<CustomerNotificationsPageContent />, {
    path: '/notifications',
    url: `/notifications${search}`,
  });
const lastAsked = () => listNotifications.mock.lastCall[0];

describe('CustomerNotificationsPageContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listNotifications.mockResolvedValue({ data: [NEWS], meta: {} });
    getUnreadCount.mockResolvedValue({ data: { unread_count: 1 } });
  });

  test('opens the booking it tells about, and is read by that', async () => {
    markNotificationRead.mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('link', { name: /BK-7/ }));
    expect(address()).toBe('/hy/account/bookings/7');
    await waitFor(() =>
      expect(markNotificationRead.mock.calls[0]?.[0]).toBe(9),
    );
  });

  test.each([
    [texts.actions.markAsRead, markNotificationRead],
    [texts.actions.archive, archiveNotification],
    [texts.actions.delete, deleteNotification],
  ])('"%s" does it, and says so when it fails', async (name, call) => {
    call.mockRejectedValue(new Error('down'));
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name }));
    expect(call.mock.calls[0][0]).toBe(9);
    expect(await screen.findByText(texts.actions.error)).toBeInTheDocument();
  });

  test('everything can be read at once', async () => {
    markAllNotificationsRead.mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: texts.actions.markAllAsRead }),
    );
    expect(markAllNotificationsRead).toHaveBeenCalledTimes(1);
  });

  test('offers that only when something is unread', async () => {
    getUnreadCount.mockResolvedValue({ data: { unread_count: 0 } });
    renderPage();
    await screen.findByRole('link', { name: /BK-7/ });
    expect(
      screen.queryByRole('button', { name: texts.actions.markAllAsRead }),
    ).not.toBeInTheDocument();
  });

  test('reads the filters from the address', async () => {
    renderPage('?status=archived&category=MESSAGE&search=BK-7');
    await screen.findByRole('link', { name: /BK-7/ });
    expect(lastAsked()).toMatchObject({
      status: 'archived',
      category: 'MESSAGE',
      search: 'BK-7',
    });
  });

  test('leads to the choice of what one is told', () => {
    renderPage();
    expect(
      screen.getByRole('link', { name: texts.center.settings }),
    ).toHaveAttribute('href', '/hy/account/settings');
  });
});
