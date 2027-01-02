import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import renderPartnerPage, {
  address,
} from '../../../../../tests/renderPartnerPage.jsx';
import {
  ARARAT,
  MANAGER_DASHBOARD,
  SOUTH,
} from '../../../../../tests/managerFixtures.js';
import hy from '../../../../../public/locales/hy/common.json';
import * as managersApi from '../../../../api/managers.js';
import * as messagingApi from '../../../../api/messaging.js';
import * as notificationsApi from '../../../../api/notifications.js';
import * as partnersApi from '../../../../api/partners.js';
import * as reviewsApi from '../../../../api/reviews.js';
import ManagerDashboardContent from './ManagerDashboardContent.jsx';

vi.mock('../../../../api/managers.js');
vi.mock('../../../../api/messaging.js');
vi.mock('../../../../api/notifications.js');
vi.mock('../../../../api/partners.js');
vi.mock('../../../../api/reviews.js');
vi.mock('../../../ai/index.js', () => ({ AskAiButton: () => null }));

const texts = hy.manager.dashboard;
const NOTHING = { total: 0, items: [] };
const NONE = { current: 0, previous: 0 };
const COMPANY_DASHBOARD = {
  today: '2026-08-10',
  range: {
    key: '30d',
    from: '2026-07-12',
    to: '2026-08-10',
    previous_from: '2026-06-12',
    previous_to: '2026-07-11',
  },
  bookings: {
    pending: NOTHING,
    today: NOTHING,
    upcoming: NOTHING,
    activity: {
      received: NONE,
      confirmed: NONE,
      cancelled: NONE,
      by_status: [],
      by_day: [],
    },
  },
  listings: { by_status: {}, attention: NOTHING },
  availability: { units: 12, unavailable_today: 6 },
};
const setActivePartnerId = vi.fn();

const open = (partnerships = [ARARAT, SOUTH]) =>
  renderPartnerPage(<ManagerDashboardContent />, {
    path: '',
    workspace: 'manager',
    partnerships,
    setActivePartnerId,
  });
const sectionOf = async (name) =>
  within(
    (await screen.findByRole('heading', { level: 2, name })).closest('section'),
  );

// The panel below has the same name as its figure.
const figureIn = (section, name) =>
  section.getByText(name, { selector: 'li span' }).closest('li');

describe('ManagerDashboardContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    managersApi.getMyManagerDashboard.mockResolvedValue({
      data: MANAGER_DASHBOARD,
    });
    partnersApi.getPartnerDashboard.mockResolvedValue({
      data: COMPANY_DASHBOARD,
    });
    messagingApi.getUnreadConversationCount.mockResolvedValue({
      data: { unread_count: 2 },
    });
    notificationsApi.listNotifications.mockResolvedValue({
      data: [],
      meta: {},
    });
    reviewsApi.listCompanyReviews.mockResolvedValue({
      data: [],
      meta: { review_count: 0, awaiting_reply: 0, rating_average: null },
    });
  });

  test('totals of all companies stand apart from the selected one', async () => {
    open();
    const all = await sectionOf(texts.portfolio.heading);
    expect(figureIn(all, texts.portfolio.figures.pending)).toHaveTextContent(
      '7',
    );
    const selected = await sectionOf(
      texts.selected.heading.replace('{{company}}', 'Ararat Travel'),
    );
    await waitFor(() =>
      expect(
        figureIn(selected, hy.partner.dashboard.figures.pending),
      ).toHaveTextContent('0'),
    );
    expect(partnersApi.getPartnerDashboard.mock.calls[0][0]).toBe(
      ARARAT.partner_id,
    );
  });

  test('a waiting request says which company it was made to', async () => {
    open();
    expect(
      await screen.findByText('Sevan Tour · South Tours'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ani Sargsyan/ })).toHaveAttribute(
      'href',
      '/hy/manager/bookings/41',
    );
  });

  test('opening the bookings of another company selects it', async () => {
    open();
    await userEvent.setup().click(
      await screen.findByRole('button', {
        name: texts.portfolio.table.openCompany.replace(
          '{{company}}',
          'South Tours',
        ),
      }),
    );
    expect(setActivePartnerId).toHaveBeenCalledWith(SOUTH.partner_id);
    await waitFor(() => expect(address()).toBe('/hy/manager/bookings'));
  });

  test('a manager of one company sees its day alone', async () => {
    open([ARARAT]);
    expect(
      await screen.findByText(hy.partner.dashboard.figures.pending, {
        selector: 'li span',
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: texts.portfolio.heading }),
    ).not.toBeInTheDocument();
    expect(managersApi.getMyManagerDashboard).not.toHaveBeenCalled();
  });

  test('failed totals can be asked for again and leave the company shown', async () => {
    managersApi.getMyManagerDashboard.mockRejectedValueOnce(new Error('down'));
    open();
    expect(
      await screen.findByText(hy.manager.companies.error),
    ).toBeInTheDocument();
    await sectionOf(
      texts.selected.heading.replace('{{company}}', 'Ararat Travel'),
    );
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: hy.workspace.common.retry }));
    await sectionOf(texts.portfolio.heading);
  });

  test("nothing a company's owner alone may see is asked for or offered", async () => {
    open();
    await sectionOf(texts.portfolio.heading);
    screen
      .getAllByRole('link')
      .forEach((link) =>
        expect(link.getAttribute('href')).toMatch(/^\/hy\/manager/),
      );
    expect(partnersApi.getMyCompanyProfile).not.toHaveBeenCalled();
  });
});
