import { describe, test, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import renderAccountPage from '../../../../../tests/renderAccountPage.jsx';
import {
  listNotificationPreferences,
  updateNotificationPreference,
} from '../../../../api/notifications.js';
import SettingsPageContent from './SettingsPageContent.jsx';

vi.mock('../../../../api/notifications.js', () => ({
  listNotificationPreferences: vi.fn(),
  updateNotificationPreference: vi.fn(),
}));

const CATEGORIES = ['BOOKING', 'FAVORITE', 'LISTING', 'PROMOTION', 'MESSAGE'];

const renderPage = (auth) =>
  renderAccountPage(<SettingsPageContent />, { path: '/settings', auth });

describe('SettingsPageContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listNotificationPreferences.mockResolvedValue({
      data: CATEGORIES.map((category) => ({
        category,
        in_app_enabled: true,
        email_enabled: true,
      })),
    });
    updateNotificationPreference.mockResolvedValue({ data: {} });
  });

  test('a traveller chooses only news they can get', async () => {
    renderPage();
    expect(await screen.findByText('Ամրագրումներ')).toBeInTheDocument();
    expect(screen.getByText('Հաղորդագրություններ')).toBeInTheDocument();
    expect(screen.getAllByRole('switch')).toHaveLength(4);
  });

  test('someone with a company chooses its news as well', async () => {
    renderPage({ partnerships: [{ partner_id: 3 }] });
    await screen.findByText('Ամրագրումներ');
    expect(screen.getAllByRole('switch')).toHaveLength(2 * CATEGORIES.length);
  });

  test('says that a change was saved, and that it was not', async () => {
    const user = userEvent.setup();
    renderPage();
    const [first] = await screen.findAllByRole('switch');
    await user.click(first);
    expect(updateNotificationPreference).toHaveBeenCalledWith(
      'BOOKING',
      expect.objectContaining({ inAppEnabled: false, emailEnabled: true }),
    );
    expect(await screen.findByText('Պահպանված է։')).toBeInTheDocument();

    updateNotificationPreference.mockRejectedValue(new Error('down'));
    await user.click(screen.getAllByRole('switch')[1]);
    expect(
      await screen.findByText('Կարգավորումը չպահպանվեց։ Կրկին փորձեք։'),
    ).toBeInTheDocument();
  });

  test('leads to security, and to support about the account itself', () => {
    renderPage();
    expect(
      screen.getByRole('link', { name: 'Բացել անվտանգությունը' }),
    ).toHaveAttribute('href', '/hy/account/security');
    expect(
      screen.getByRole('link', { name: 'Գրել աջակցությանը' }),
    ).toHaveAttribute('href', '/hy/account/support');
  });
});
