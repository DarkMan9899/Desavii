import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import AdminRecordFallback from './AdminRecordFallback.jsx';

function renderFallback(query) {
  render(
    <MemoryRouter initialEntries={['/hy/admin/users/999']}>
      <Routes>
        <Route
          path="/:locale/admin/users/:id"
          element={
            <AdminRecordFallback
              query={query}
              trail={[{ label: 'Users', path: 'users' }]}
              errorTitle="Could not load"
            />
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}
const pageTitle = () => screen.getByRole('heading', { level: 1 });

describe('AdminRecordFallback', () => {
  test('says that the record is loading', () => {
    renderFallback({ isError: false });
    expect(pageTitle()).toHaveTextContent('Բեռնվում է…');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('a record that does not exist is named and no longer "loading"', () => {
    renderFallback({ isError: true, error: { status: 404 } });
    expect(pageTitle()).toHaveTextContent('Գրառում #999');
    expect(
      screen.getByRole('heading', { level: 2, name: 'Այս գրառումը չի գտնվել' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Բեռնվում է…')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('a failed request can be tried again', async () => {
    const refetch = vi.fn();
    renderFallback({ isError: true, error: { status: 500 }, refetch });
    expect(pageTitle()).toHaveTextContent('Գրառում #999');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load');
    await userEvent.click(screen.getByRole('button'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
