import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import hy from '../../public/locales/hy/common.json';
import { MODERATOR } from '../../tests/moderatorFixtures.jsx';
import * as adminApi from '../api/admin.js';
import * as notificationsApi from '../api/notifications.js';
import AuthContext from '../contexts/AuthContext.jsx';
import ModeratorLayout from './ModeratorLayout.jsx';

vi.mock('../api/admin.js');
vi.mock('../api/notifications.js');

const texts = hy.moderator.nav;

function open(path, auth) {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <AuthContext.Provider value={{ ...MODERATOR, logout: vi.fn(), ...auth }}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/:locale/moderator" element={<ModeratorLayout />}>
              <Route index element={<p data-testid="page" />} />
              <Route path="*" element={<p data-testid="page" />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}
const menu = () =>
  within(screen.getAllByRole('navigation', { name: hy.nav.moderator })[0]);
const waiting = (label, count) =>
  `${label}, ${texts.waiting.replace('{{value}}', count)}`;

describe('ModeratorLayout', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    adminApi.getModerationQueues.mockResolvedValue({
      data: { listings: 12, companies: 3, reviews: 0, reported_reviews: 1 },
    });
    notificationsApi.getUnreadCount.mockResolvedValue({ data: { count: 0 } });
    notificationsApi.listNotifications.mockResolvedValue({
      data: [],
      meta: {},
    });
  });

  test.each([
    ['/hy/moderator', 'dashboard'],
    ['/hy/moderator/listings/7', 'listings'],
    ['/hy/moderator/companies/3', 'companies'],
    ['/hy/moderator/reviews/9', 'reviews'],
    ['/hy/moderator/reports/9', 'reports'],
    ['/hy/moderator/history', 'history'],
    ['/hy/moderator/account', 'account'],
  ])('at %s the menu marks %s', (path, section) => {
    open(path);
    expect(
      menu()
        .getAllByRole('link', { current: 'page' })
        .map((link) => link.getAttribute('href')),
    ).toEqual([
      section === 'dashboard' ? '/hy/moderator' : `/hy/moderator/${section}`,
    ]);
  });

  test('every entry stays in the Moderator Workspace', () => {
    open('/hy/moderator');
    menu()
      .getAllByRole('link')
      .forEach((link) =>
        expect(link.getAttribute('href')).toMatch(/^\/hy\/moderator(\/|$)/),
      );
  });

  test('each queue says how much waits, in words too; an empty one says nothing', async () => {
    open('/hy/moderator');
    const listings = await screen.findByRole('link', {
      name: waiting(texts.listings, 12),
    });
    expect(within(listings).getByText('12')).toBeInTheDocument();
    expect(
      menu().getByRole('link', { name: waiting(texts.reports, 1) }),
    ).toBeInTheDocument();
    expect(
      menu().getByRole('link', { name: texts.reviews }),
    ).toBeInTheDocument();
  });

  test('numbers that could not be loaded are left out, not shown as none', async () => {
    adminApi.getModerationQueues.mockRejectedValue(new Error('down'));
    open('/hy/moderator');
    expect(
      await screen.findByRole('link', { name: texts.listings }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('page')).toBeInTheDocument();
  });

  test('a section without its permission is neither offered nor opened', () => {
    open('/hy/moderator/companies', { permissions: ['listing.moderate'] });
    expect(
      menu().queryByRole('link', { name: texts.companies }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('page')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: hy.errors.forbidden.title }),
    ).toBeInTheDocument();
  });

  test('has no messages button: conversations are no moderation task', () => {
    open('/hy/moderator');
    expect(
      screen
        .getAllByRole('link')
        .filter((link) => /messages/.test(link.getAttribute('href'))),
    ).toEqual([]);
  });

  test('a record is searched for in the whole list, not only in its queue', async () => {
    open('/hy/moderator');
    await userEvent.keyboard('{Control>}k{/Control}');
    await userEvent.type(screen.getByRole('combobox'), 'Sevan');
    const names = screen
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(names).toHaveLength(3);
    [texts.listings, texts.companies, texts.reviews].forEach(
      (section, position) => expect(names[position]).toContain(section),
    );
  });
});
