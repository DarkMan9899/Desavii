import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import RecordTable from './RecordTable.jsx';

const COLUMNS = [
  { key: 'name', header: 'Name' },
  {
    key: 'actions',
    header: '',
    render: () => <button type="button">Edit</button>,
  },
];
const ROWS = [
  { id: 1, name: 'First' },
  { id: 2, name: 'Second' },
];

function renderTable({ query = {}, rows = ROWS, isFramed = undefined }) {
  render(
    <MemoryRouter initialEntries={['/hy/admin']}>
      <Routes>
        <Route
          path="/:locale/admin"
          element={
            <RecordTable
              caption="Things"
              columns={COLUMNS}
              rows={rows}
              query={query}
              emptyTitle="Nothing here"
              isFramed={isFramed}
            />
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RecordTable', () => {
  test('is a named table whose actions column has a name too', () => {
    renderTable({});
    expect(screen.getByRole('table', { name: 'Things' })).toBeInTheDocument();
    expect(
      screen.getByRole('columnheader', { name: 'Գործողություններ' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Ցուցադրված է՝ 2')).toBeInTheDocument();
  });

  test('loads the next page on request, only while there is one', async () => {
    const fetchNextPage = vi.fn();
    renderTable({ query: { hasNextPage: true, fetchNextPage } });
    await userEvent.click(
      screen.getByRole('button', { name: 'Բեռնել ավելին' }),
    );
    expect(fetchNextPage).toHaveBeenCalledOnce();
  });

  test('a failed first load offers another try instead of an empty list', async () => {
    const refetch = vi.fn();
    renderTable({ rows: [], query: { isError: true, refetch } });
    expect(screen.queryByText('Nothing here')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Կրկին փորձել' }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  test('a failed next page keeps the rows and says so', () => {
    renderTable({ query: { isError: true } });
    expect(screen.getByText('First')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Հաջորդ գրառումները չբեռնվեցին',
    );
  });

  test.each([
    [undefined, 2],
    [false, 3],
  ])(
    'the empty message is a heading under its page or panel (framed: %s)',
    (isFramed, level) => {
      renderTable({ rows: [], isFramed });
      expect(
        screen.getByRole('heading', { level, name: 'Nothing here' }),
      ).toBeInTheDocument();
    },
  );
});
