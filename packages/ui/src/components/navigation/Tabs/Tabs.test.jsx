import { useState } from 'react';
import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Tabs from './Tabs.jsx';

const TABS = [
  { id: 'hy', label: 'Armenian', panel: 'hy text' },
  { id: 'en', label: 'English', panel: 'en text', disabled: true },
  { id: 'ru', label: 'Russian', panel: 'ru text' },
];

function Harness() {
  const [active, setActive] = useState('hy');
  return (
    <Tabs
      ariaLabel="Languages"
      tabs={TABS}
      activeTabId={active}
      onChange={setActive}
    />
  );
}

const tab = (name) => screen.getByRole('tab', { name });

describe('Tabs', () => {
  test('shows the panel of the chosen tab only, named by it', async () => {
    render(<Harness />);
    expect(screen.getByRole('tabpanel')).toHaveTextContent('hy text');
    await userEvent.click(tab('Russian'));
    expect(screen.getByRole('tabpanel', { name: 'Russian' })).toHaveTextContent(
      'ru text',
    );
  });

  test('the arrow keys move the focus with the choice, past a disabled tab and around the ends', async () => {
    render(<Harness />);
    await userEvent.tab();
    expect(tab('Armenian')).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(tab('Russian')).toHaveFocus();
    expect(tab('Russian')).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{ArrowRight}');
    expect(tab('Armenian')).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(tab('Russian')).toHaveFocus();
  });

  test('the tab list is one Tab stop', () => {
    render(<Harness />);
    expect(
      screen
        .getAllByRole('tab')
        .filter((element) => element.tabIndex === 0)
        .map((element) => element.textContent),
    ).toEqual(['Armenian']);
  });
});
