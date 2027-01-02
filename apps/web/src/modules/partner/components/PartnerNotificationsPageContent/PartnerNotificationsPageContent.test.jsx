import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import * as api from '../../../../api/notifications.js';
import hy from '../../../../../public/locales/hy/common.json';
import PartnerNotificationsPageContent from './PartnerNotificationsPageContent.jsx';

vi.mock('../../../../api/notifications.js');

const texts = hy.notifications;
const REQUEST = {
  id: 1,
  event_type: 'booking.created',
  category: 'BOOKING',
  resource_type: 'booking',
  resource_id: 42,
  payload: { bookingReference: 'BK-42' },
  is_read: false,
  is_archived: false,
  created_at: '2026-12-20T10:00:00.000Z',
};

function Address() {
  return <output data-testid="address">{useLocation().search}</output>;
}

function renderPage(search = '') {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={[`/hy/partner/notifications${search}`]}>
        <ToastProvider>
          <ConfirmProvider>
            <Address />
            <Routes>
              <Route
                path="/:locale/partner/notifications"
                element={<PartnerNotificationsPageContent />}
              />
            </Routes>
          </ConfirmProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const lastFilters = () => api.listNotifications.mock.lastCall[0];

describe('PartnerNotificationsPageContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.listNotifications.mockResolvedValue({ data: [REQUEST], meta: {} });
    api.getUnreadCount.mockResolvedValue({ data: { unread_count: 1 } });
  });

  test('leads from a request to its booking in the company', async () => {
    renderPage();
    expect(await screen.findByRole('link', { name: /BK-42/ })).toHaveAttribute(
      'href',
      '/hy/partner/bookings/42',
    );
  });

  test('keeps what is shown in the address', async () => {
    const user = userEvent.setup();
    renderPage('?category=BOOKING');
    await screen.findByRole('link', { name: /BK-42/ });
    expect(lastFilters()).toMatchObject({
      status: 'all',
      category: 'BOOKING',
    });
    await user.click(screen.getByRole('tab', { name: texts.page.tabs.unread }));
    await waitFor(() =>
      expect(lastFilters()).toMatchObject({
        status: 'unread',
        category: 'BOOKING',
      }),
    );
    expect(screen.getByTestId('address')).toHaveTextContent(
      '?status=unread&category=BOOKING',
    );
  });

  test('offers to mark everything as read only while something is unread', async () => {
    api.markAllNotificationsRead.mockImplementation(async () => {
      api.getUnreadCount.mockResolvedValue({ data: { unread_count: 0 } });
    });
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: texts.actions.markAllAsRead }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: texts.actions.markAllAsRead }),
      ).not.toBeInTheDocument(),
    );
  });

  test('says so when a change did not work', async () => {
    api.archiveNotification.mockRejectedValue(new Error('refused'));
    const user = userEvent.setup();
    renderPage();
    const row = (await screen.findByRole('link', { name: /BK-42/ })).closest(
      'li',
    );
    await user.click(
      within(row).getByRole('button', { name: texts.actions.archive }),
    );
    expect(await screen.findByText(texts.actions.error)).toBeVisible();
  });

  test('tells an empty list from filters that match nothing', async () => {
    api.listNotifications.mockResolvedValue({ data: [], meta: {} });
    const { unmount } = renderPage();
    expect(
      await screen.findByText(texts.dropdown.emptyDescription),
    ).toBeVisible();
    unmount();
    renderPage('?search=BK');
    expect(await screen.findByText(texts.page.emptyDescription)).toBeVisible();
  });
});
