import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import {
  scheduled,
  scheduleOf,
  TODAY,
} from '../../../../../tests/employeeFixtures.js';
import renderPartnerPage, {
  address,
  COMPANY_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import * as messagingApi from '../../../../api/messaging.js';
import * as notificationsApi from '../../../../api/notifications.js';
import * as partnersApi from '../../../../api/partners.js';
import { statusLabelKey } from '../../../../utils/recordStatus.js';
import EmployeeDashboardContent from './EmployeeDashboardContent.jsx';

vi.mock('../../../../api/messaging.js');
vi.mock('../../../../api/notifications.js');
vi.mock('../../../../api/partners.js');

const texts = hy.employee.dashboard;
const HOURS = 60 * 60 * 1000;
const ANSWER_BY = new Date(Date.now() + 3.5 * HOURS).toISOString();
// What the server returns to an Employee: no listings to attend to.
const DASHBOARD = {
  today: TODAY,
  bookings: {
    pending: { total: 7, items: [scheduled(1, { answer_by: ANSWER_BY })] },
    today: { total: 1, items: [scheduled(2)] },
    upcoming: { total: 2, items: [scheduled(3), scheduled(4)] },
  },
  listings: null,
  availability: { units: 20, unavailable_today: 6 },
};
const CHANGE = {
  id: 90,
  booking_id: 5,
  booking_reference: 'BK-5',
  listing_title: 'Lake House',
  customer_display_name: 'Guest 5',
  to_status: 'CANCELLED_BY_CUSTOMER',
  actor: 'GUEST',
  changed_at: '2026-08-10T07:00:00.000Z',
};

function open() {
  return renderPartnerPage(<EmployeeDashboardContent />, {
    workspace: 'employee',
    path: '',
  });
}
const section = async (title) =>
  within(
    (await screen.findByRole('heading', { name: title })).closest('section'),
  );

describe('EmployeeDashboardContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    partnersApi.getPartnerDashboard.mockResolvedValue({ data: DASHBOARD });
    partnersApi.getPartnerSchedule.mockResolvedValue({
      data: scheduleOf([scheduled(2, {}, { start_time: '14:00:00' })]),
    });
    partnersApi.getPartnerBookingChanges.mockResolvedValue({ data: [CHANGE] });
    messagingApi.getUnreadConversationCount.mockResolvedValue({
      data: { unread_count: 2 },
    });
    notificationsApi.listNotifications.mockResolvedValue({
      data: [],
      meta: {},
    });
  });

  test.each([
    ['pending', '7', '/hy/employee/bookings?status=PENDING_VENDOR'],
    ['today', '1', '/hy/employee/schedule'],
    ['messages', '2', '/hy/employee/messages'],
    ['unavailable', '6', '/hy/employee/calendar'],
  ])('the figure "%s" is %s and opens %s', async (id, value, href) => {
    open();
    const link = await screen.findByRole('link', {
      name: new RegExp(`^${texts.figures[id]}`),
    });
    expect(link).toHaveAttribute('href', href);
    expect(await within(link).findByText(value)).toBeInTheDocument();
  });

  test('the requests that wait for an answer come before the rest of the day', async () => {
    open();
    await section(texts.today.heading);
    const titles = screen
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent);
    expect(titles).toEqual([
      hy.partner.dashboard.requests.heading,
      texts.today.heading,
      hy.partner.dashboard.upcoming.heading,
      texts.changes.heading,
      hy.notifications.panel.heading,
    ]);
  });

  test("today's schedule says when, who, what and where the booking stands", async () => {
    open();
    const today = await section(texts.today.heading);
    const row = within(today.getByRole('link', { name: /Guest 2/ }));
    expect(row.getByText('14:00')).toBeInTheDocument();
    expect(row.getByText('Ararat Hotel · Double room')).toBeInTheDocument();
    expect(row.getByText(hy.bookings.status.CONFIRMED)).toBeInTheDocument();
    expect(partnersApi.getPartnerSchedule).toHaveBeenCalledWith(COMPANY_ID, {
      date: undefined,
    });
  });

  test('a change says what happened, to which booking and by whom', async () => {
    open();
    const changes = await section(texts.changes.heading);
    expect(
      await changes.findByRole('link', { name: 'Guest 5' }),
    ).toHaveAttribute('href', '/hy/employee/bookings/5');
    expect(
      changes.getByText(
        i18n.t(statusLabelKey('booking', 'CANCELLED_BY_CUSTOMER')),
      ),
    ).toBeInTheDocument();
    expect(
      changes.getByText(hy.partner.bookings.history.guest),
    ).toBeInTheDocument();
  });

  test('a quiet day says so in every panel', async () => {
    const nothing = { total: 0, items: [] };
    partnersApi.getPartnerDashboard.mockResolvedValue({
      data: {
        ...DASHBOARD,
        bookings: { pending: nothing, today: nothing, upcoming: nothing },
      },
    });
    partnersApi.getPartnerSchedule.mockResolvedValue({ data: scheduleOf([]) });
    partnersApi.getPartnerBookingChanges.mockResolvedValue({ data: [] });
    open();
    expect(await screen.findByText(texts.today.empty)).toBeInTheDocument();
    expect(await screen.findByText(texts.changes.empty)).toBeInTheDocument();
  });

  test('a schedule that failed to load is no empty day, and the rest stays', async () => {
    partnersApi.getPartnerSchedule.mockRejectedValue(new Error('offline'));
    open();
    const today = await section(texts.today.heading);
    expect(
      today.getByRole('button', { name: hy.workspace.common.retry }),
    ).toBeInTheDocument();
    expect(today.queryByText(texts.today.empty)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Guest 1/ })).toBeInTheDocument();
  });

  test('a dashboard that failed to load can be tried again', async () => {
    partnersApi.getPartnerDashboard.mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    open();
    await user.click(
      await screen.findByRole('button', { name: hy.workspace.common.retry }),
    );
    expect(
      await screen.findByRole('link', { name: /Guest 1/ }),
    ).toBeInTheDocument();
  });

  test.each([
    ['openSchedule', '/hy/employee/schedule'],
    ['openCalendar', '/hy/employee/calendar'],
  ])('the action "%s" opens %s', async (action, path) => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: texts[action] }));
    expect(address()).toBe(path);
  });
});
