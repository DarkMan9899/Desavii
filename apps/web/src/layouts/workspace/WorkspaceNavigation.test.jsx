import { afterEach, describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Star } from 'lucide-react';
import WorkspaceNavigation from './WorkspaceNavigation.jsx';

const section = (id) => ({
  id,
  label: `${id} page`,
  href: `/hy/admin/${id}`,
  Icon: Star,
});
const GROUPS = [
  { id: 'dashboard', items: [section('dashboard')] },
  {
    id: 'people',
    label: 'People',
    items: [section('users'), section('staff')],
  },
  { id: 'system', label: 'System', items: [section('settings')] },
];

function renderMenu(props) {
  const onToggleGroup = vi.fn();
  /* eslint-disable react/jsx-props-no-spreading -- each test sets its own few */
  render(
    <MemoryRouter>
      <WorkspaceNavigation
        label="Admin"
        groups={GROUPS}
        currentId="users"
        closedGroups={[]}
        onToggleGroup={onToggleGroup}
        {...props}
      />
    </MemoryRouter>,
  );
  /* eslint-enable react/jsx-props-no-spreading */
  return onToggleGroup;
}

describe('WorkspaceNavigation', () => {
  test('marks the current page only', () => {
    renderMenu();
    const current = screen
      .getAllByRole('link')
      .filter((link) => link.hasAttribute('aria-current'));
    expect(current.map((link) => link.textContent)).toEqual(['users page']);
  });

  describe('an open section outside the column', () => {
    const box = (top, bottom) => ({ top, bottom, height: bottom - top });
    let scrollBy;

    /** The column shows 0 to 400; the open entry is where `entry` says. */
    function renderWith(entry) {
      scrollBy = vi.fn();
      Element.prototype.scrollBy = scrollBy;
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
        function measure() {
          return this.hasAttribute('aria-current') ? entry : box(0, 400);
        },
      );
      renderMenu();
    }

    afterEach(() => {
      vi.restoreAllMocks();
      delete Element.prototype.scrollBy;
    });

    test.each([
      ['below', box(500, 540), 180],
      ['above', box(-100, -60), -140],
    ])('is scrolled to when it is %s', (_, entry, top) => {
      renderWith(entry);
      expect(scrollBy.mock.calls).toEqual([[{ top }]]);
    });

    test('and one in view moves nothing', () => {
      renderWith(box(100, 140));
      expect(scrollBy).not.toHaveBeenCalled();
    });
  });

  test('a group with one entry is that entry, without a level of its own', () => {
    renderMenu();
    expect(
      screen.getAllByRole('button').map((button) => button.textContent),
    ).toEqual(['People']);
    expect(screen.getByRole('link', { name: 'settings page' })).toBeVisible();
  });

  test('a closed group hides its entries and says so', async () => {
    const onToggleGroup = renderMenu({ closedGroups: ['people'] });
    const toggle = screen.getByRole('button', { name: 'People' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('link', { name: 'users page' }),
    ).not.toBeInTheDocument();
    await userEvent.click(toggle);
    expect(onToggleGroup).toHaveBeenCalledWith('people');
  });

  test('icon-only: every entry stays reachable and named, closed groups included', async () => {
    renderMenu({ isRail: true, closedGroups: ['people'] });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(4);
    const link = screen.getByRole('link', { name: 'users page' });
    expect(screen.queryByText('users page')).not.toBeInTheDocument();
    await userEvent.hover(link);
    expect(screen.getByText('users page')).toBeInTheDocument();
    await userEvent.unhover(link);
    expect(screen.queryByText('users page')).not.toBeInTheDocument();
  });

  test.each([
    ['full', false],
    ['icon-only', true],
  ])('%s: how much waits in an entry is part of its name', (_, isRail) => {
    const counted = {
      ...section('users'),
      count: { text: '12', label: '12 waiting' },
    };
    renderMenu({ isRail, groups: [{ id: 'one', items: [counted] }] });
    const link = screen.getByRole('link', { name: 'users page, 12 waiting' });
    // An icon has room for a mark only; the number is in its name.
    expect(link.textContent).toBe(isRail ? '' : 'users page12');
  });
});
