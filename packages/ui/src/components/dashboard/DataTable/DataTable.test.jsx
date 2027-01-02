import { describe, test, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DataTable from './DataTable.jsx';

const COLUMNS = [
  { key: 'name', header: 'Name' },
  { key: 'count', header: 'Count' },
];

describe('DataTable rowKey (Sprint L — key-derivation fix)', () => {
  test('defaults to keying rows by `id` and renders every row without a console warning', () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const rows = [
      { id: 'a', name: 'Alpha', count: 1 },
      { id: 'b', name: 'Beta', count: 2 },
    ];
    render(<DataTable columns={COLUMNS} rows={rows} emptyTitle="No rows" />);

    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();
    const keyWarning = consoleError.mock.calls.some((args) =>
      String(args[0]).includes('unique "key" prop'),
    );
    expect(keyWarning).toBe(false);
    consoleError.mockRestore();
  });

  // Reproduces the real bug: rows with no `id` field (e.g. GROUP BY
  // aggregate stats, queue objects keyed by `name`) all keyed to the same
  // `undefined` before this fix, since `rowKey` was accepted by several
  // call sites but silently dropped — DataTable never implemented it.
  test('a string rowKey lets rows lacking an `id` field key by another field, with no warning', () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const rows = [
      { name: 'ingest-queue', count: 3 },
      { name: 'export-queue', count: 5 },
    ];
    render(
      <DataTable
        columns={COLUMNS}
        rows={rows}
        rowKey="name"
        emptyTitle="No rows"
      />,
    );

    expect(screen.getByText('ingest-queue')).toBeInTheDocument();
    expect(screen.getByText('export-queue')).toBeInTheDocument();
    const keyWarning = consoleError.mock.calls.some((args) =>
      String(args[0]).includes('unique "key" prop'),
    );
    expect(keyWarning).toBe(false);
    consoleError.mockRestore();
  });

  test('a function rowKey derives a composite key from the row and its index', () => {
    const rowKey = vi.fn((row) => `${row.feature}:${row.provider}`);
    const rows = [
      { feature: 'search', provider: 'openai', name: 'Row 1', count: 1 },
      { feature: 'search', provider: 'anthropic', name: 'Row 2', count: 2 },
    ];
    render(
      <DataTable
        columns={COLUMNS}
        rows={rows}
        rowKey={rowKey}
        emptyTitle="No rows"
      />,
    );

    expect(rowKey).toHaveBeenCalledWith(rows[0], 0);
    expect(rowKey).toHaveBeenCalledWith(rows[1], 1);
    expect(screen.getByText('Row 1')).toBeInTheDocument();
    expect(screen.getByText('Row 2')).toBeInTheDocument();
  });
});

describe('DataTable that scrolls sideways (TD-205)', () => {
  const sizeOf = (scrollWidth, clientWidth) => {
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(
      scrollWidth,
    );
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(
      clientWidth,
    );
  };
  const show = (props) =>
    render(
      <DataTable
        columns={COLUMNS}
        rows={[]}
        emptyTitle="No rows"
        caption="Promotions"
        // eslint-disable-next-line react/jsx-props-no-spreading -- test table
        {...props}
      />,
    );
  const region = () => screen.queryByRole('region', { name: 'Promotions' });

  afterEach(() => vi.restoreAllMocks());

  test('is a named tab stop while nothing in it takes the focus', async () => {
    sizeOf(900, 600);
    show();
    await userEvent.tab();
    expect(region()).toHaveFocus();
  });

  test('is none while it fits', () => {
    sizeOf(600, 600);
    show();
    expect(region()).toBeNull();
  });

  test('is none once a row can be focused', () => {
    sizeOf(900, 600);
    const { rerender } = show();
    expect(region()).toBeVisible();
    rerender(
      <DataTable
        columns={[{ ...COLUMNS[0], render: () => <a href="/a">Alpha</a> }]}
        rows={[{ id: 'a' }]}
        emptyTitle="No rows"
        caption="Promotions"
      />,
    );
    expect(region()).toBeNull();
    expect(screen.getByRole('link')).toBeVisible();
  });

  test('can be reached without a caption, as no region', async () => {
    sizeOf(900, 600);
    const { container } = show({ caption: undefined });
    await userEvent.tab();
    expect(container.firstChild).toHaveFocus();
    expect(screen.queryByRole('region')).toBeNull();
  });
});

describe('DataTable clickable rows — keyboard operability (Step A6.2)', () => {
  const rows = [
    { id: 'a', name: 'Alpha', count: 1 },
    { id: 'b', name: 'Beta', count: 2 },
  ];

  test('a clickable row is a real tab stop exposed as a button', () => {
    render(
      <DataTable
        columns={COLUMNS}
        rows={rows}
        emptyTitle="No rows"
        onRowClick={vi.fn()}
      />,
    );
    const row = screen.getByRole('button', { name: /Alpha/ });
    expect(row).toHaveAttribute('tabindex', '0');
  });

  test('Enter activates a focused row, calling onRowClick with that row', async () => {
    const onRowClick = vi.fn();
    const user = userEvent.setup();
    render(
      <DataTable
        columns={COLUMNS}
        rows={rows}
        emptyTitle="No rows"
        onRowClick={onRowClick}
      />,
    );
    screen.getByRole('button', { name: /Alpha/ }).focus();
    await user.keyboard('{Enter}');
    expect(onRowClick).toHaveBeenCalledWith(rows[0]);
  });

  test('Space activates a focused row, calling onRowClick with that row', async () => {
    const onRowClick = vi.fn();
    const user = userEvent.setup();
    render(
      <DataTable
        columns={COLUMNS}
        rows={rows}
        emptyTitle="No rows"
        onRowClick={onRowClick}
      />,
    );
    screen.getByRole('button', { name: /Beta/ }).focus();
    await user.keyboard(' ');
    expect(onRowClick).toHaveBeenCalledWith(rows[1]);
  });

  test('a non-clickable row (no onRowClick) is not a tab stop and has no button role', () => {
    render(<DataTable columns={COLUMNS} rows={rows} emptyTitle="No rows" />);
    expect(
      screen.queryByRole('button', { name: /Alpha/ }),
    ).not.toBeInTheDocument();
  });
});

describe('DataTable — options for operational lists', () => {
  const ROWS = [{ id: 'a', name: 'Alpha', count: 1 }];

  /* eslint-disable react/jsx-props-no-spreading -- each test sets its own few */
  const renderTable = (props) =>
    render(
      <DataTable
        columns={COLUMNS}
        rows={ROWS}
        emptyTitle="No rows"
        {...props}
      />,
    );
  /* eslint-enable react/jsx-props-no-spreading */

  test('without them a table keeps its plain markup', () => {
    renderTable();
    const cell = screen.getByRole('cell', { name: 'Alpha' });
    expect(cell).not.toHaveAttribute('role');
    expect(cell).not.toHaveAttribute('data-label');
    expect(cell).not.toHaveAttribute('class');
  });

  test('a caption names it', () => {
    renderTable({ caption: 'Letters' });
    expect(screen.getByRole('table', { name: 'Letters' })).toBeInTheDocument();
  });

  test('stacked: every cell carries its label, and the roles CSS would drop are explicit', () => {
    renderTable({
      isStacked: true,
      columns: [...COLUMNS, { key: 'actions', header: <i>Actions</i> }],
    });
    const [name, count, actions] = screen.getAllByRole('cell');
    expect(name).toHaveAttribute('data-label', 'Name');
    expect(count).toHaveAttribute('data-label', 'Count');
    expect(actions).not.toHaveAttribute('data-label');
    ['table', 'row', 'columnheader', 'cell'].forEach((role) =>
      expect(screen.getAllByRole(role)[0]).toHaveAttribute('role', role),
    );
  });

  test('a pinned column is pinned in its head and in every row', () => {
    renderTable({
      columns: [COLUMNS[0], { ...COLUMNS[1], isPinned: true, isNoWrap: true }],
    });
    expect(
      screen.getByRole('columnheader', { name: 'Count' }).className,
    ).toMatch(/pinned/);
    const { className } = screen.getByRole('cell', { name: '1' });
    expect(className).toMatch(/pinned/);
    expect(className).toMatch(/noWrap/);
  });

  test('the empty message takes the heading level of its place', () => {
    renderTable({ rows: [], emptyHeadingLevel: 2 });
    expect(
      screen.getByRole('heading', { level: 2, name: 'No rows' }),
    ).toBeInTheDocument();
  });
});
