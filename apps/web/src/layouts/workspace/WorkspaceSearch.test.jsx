import { describe, test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { Star } from 'lucide-react';
import WorkspaceSearch from './WorkspaceSearch.jsx';

const LABEL = 'Անցնել էջ կամ գրառում';
const SECTIONS = [
  { id: 'dashboard', label: 'Overview', href: '/hy/admin', Icon: Star },
  {
    id: 'users',
    label: 'People',
    href: '/hy/admin/users',
    Icon: Star,
    groupId: 'people',
    groupLabel: 'Community',
    hasRecordSearch: true,
  },
  {
    id: 'reviews',
    label: 'Opinions',
    href: '/hy/admin/reviews',
    Icon: Star,
    groupId: 'moderation',
  },
];

function Address() {
  const { pathname, search } = useLocation();
  return <output data-testid="address">{pathname + search}</output>;
}

const renderSearch = (sections = SECTIONS) =>
  render(
    <MemoryRouter initialEntries={['/hy/admin']}>
      <WorkspaceSearch sections={sections} placeholder="Page, person…" />
      <Address />
    </MemoryRouter>,
  );

const names = () =>
  screen.queryAllByRole('option').map((option) => option.textContent);
const address = () => screen.getByTestId('address').textContent;

describe('WorkspaceSearch', () => {
  test('opens with Ctrl+K on its field and lists only the given pages', async () => {
    renderSearch();
    await userEvent.keyboard('{Control>}k{/Control}');
    expect(screen.getByRole('combobox', { name: LABEL })).toHaveFocus();
    expect(names()).toEqual(['Overview', 'People', 'Opinions']);
  });

  test('the arrow keys move the choice around the ends, and Enter opens it', async () => {
    renderSearch();
    await userEvent.click(screen.getByRole('button', { name: LABEL }));
    const field = screen.getByRole('combobox');
    await userEvent.keyboard('{ArrowUp}');
    const chosen = screen.getByRole('option', { selected: true });
    expect(chosen).toHaveTextContent('Opinions');
    expect(field).toHaveAttribute('aria-activedescendant', chosen.id);
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(address()).toBe('/hy/admin/users');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('what was typed can be handed to a list that searches its records', async () => {
    renderSearch();
    await userEvent.click(screen.getByRole('button', { name: LABEL }));
    await userEvent.type(screen.getByRole('combobox'), 'a&b');
    const [records, ...others] = screen.getAllByRole('option');
    expect(others).toEqual([]);
    expect(records).toHaveTextContent('People');
    await userEvent.click(records);
    expect(address()).toBe('/hy/admin/users?keyword=a%26b');
  });

  test('a list that shows a part of its records is opened on all of them', async () => {
    renderSearch([
      { ...SECTIONS[1], recordFilters: { status: '' } },
      SECTIONS[2],
    ]);
    await userEvent.click(screen.getByRole('button', { name: LABEL }));
    await userEvent.type(screen.getByRole('combobox'), 'ana & co{Enter}');
    expect(address()).toBe('/hy/admin/users?status=&keyword=ana+%26+co');
  });

  test('a page is found by the name of its group as well', async () => {
    renderSearch();
    await userEvent.click(screen.getByRole('button', { name: LABEL }));
    await userEvent.type(screen.getByRole('combobox'), 'c');
    expect(names()).toEqual(['People']);
  });

  test('says when nothing matches', async () => {
    renderSearch();
    await userEvent.click(screen.getByRole('button', { name: LABEL }));
    await userEvent.type(screen.getByRole('combobox'), 'z');
    expect(names()).toEqual([]);
    expect(
      within(screen.getByRole('dialog')).getByRole('status'),
    ).not.toBeEmptyDOMElement();
    await userEvent.keyboard('{Enter}');
    expect(address()).toBe('/hy/admin');
  });

  test('does not open over another dialog', async () => {
    renderSearch();
    const other = document.createElement('div');
    other.setAttribute('role', 'dialog');
    document.body.append(other);
    await userEvent.keyboard('{Control>}k{/Control}');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    other.remove();
  });
});
