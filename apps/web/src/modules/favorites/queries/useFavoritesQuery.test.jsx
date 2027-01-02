import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { listFavorites } from '../../../api/favorites.js';
import { useFavoritesQuery } from './useFavoritesQuery.js';

vi.mock('../../../api/favorites.js', () => ({ listFavorites: vi.fn() }));

const TITLES = { en: 'Guest house', ru: 'Гостевой дом' };

function SavedTitles() {
  const { data } = useFavoritesQuery();
  return (
    <>
      <Link to="/ru">Русский</Link>
      <ul>
        {data?.pages
          .flatMap((page) => page.results)
          .map((item) => (
            <li key={item.favorite_id}>{item.title}</li>
          ))}
      </ul>
    </>
  );
}

function renderAt(path) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/:locale" element={<SavedTitles />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('useFavoritesQuery', () => {
  beforeEach(() => {
    listFavorites.mockReset();
    listFavorites.mockImplementation(({ locale }) =>
      Promise.resolve({
        data: [{ favorite_id: 1, title: TITLES[locale] }],
        meta: { has_more: false, next_cursor: null, total: 1 },
      }),
    );
  });

  // TD-152: the cached list used to be shared by all languages.
  test('asks in the language of the page and again when it changes', async () => {
    renderAt('/en');
    expect(await screen.findByText(TITLES.en)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'Русский' }));

    expect(await screen.findByText(TITLES.ru)).toBeInTheDocument();
    expect(screen.queryByText(TITLES.en)).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(listFavorites.mock.calls.map(([params]) => params.locale)).toEqual([
      'en',
      'ru',
    ]);
  });
});
