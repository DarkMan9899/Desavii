import { describe, test, expect, vi, beforeAll, afterAll } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import ReorderControls from './ReorderControls.jsx';

describe('ReorderControls', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('en');
  });

  afterAll(async () => {
    await i18n.changeLanguage('hy');
  });

  test('renders nothing for a single row', () => {
    const { container } = render(
      <ReorderControls label="Drinks" index={0} count={1} onMove={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  test('names the row in the group and in each button', () => {
    render(
      <ReorderControls label="Drinks" index={1} count={3} onMove={vi.fn()} />,
    );
    expect(
      screen.getByRole('group', { name: 'Order of Drinks' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Move Drinks up' }),
    ).toBeEnabled();
    expect(
      screen.getByRole('button', { name: 'Move Drinks down' }),
    ).toBeEnabled();
  });

  test('disables the move that would leave the list', () => {
    render(
      <ReorderControls label="Drinks" index={0} count={3} onMove={vi.fn()} />,
    );
    expect(
      screen.getByRole('button', { name: 'Move Drinks up' }),
    ).toBeDisabled();
  });

  test('disables both while a move is saving', () => {
    render(
      <ReorderControls
        label="Drinks"
        index={1}
        count={3}
        onMove={vi.fn()}
        disabled
      />,
    );
    expect(
      screen.getByRole('button', { name: 'Move Drinks up' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Move Drinks down' }),
    ).toBeDisabled();
  });

  test('reports the direction and keeps focus when the row reaches the top', async () => {
    const user = userEvent.setup();
    const onMove = vi.fn().mockResolvedValue(undefined);
    const { rerender } = render(
      <ReorderControls label="Drinks" index={1} count={3} onMove={onMove} />,
    );
    await user.click(screen.getByRole('button', { name: 'Move Drinks up' }));
    expect(onMove).toHaveBeenCalledWith(-1);
    rerender(
      <ReorderControls label="Drinks" index={0} count={3} onMove={onMove} />,
    );
    expect(
      screen.getByRole('button', { name: 'Move Drinks down' }),
    ).toHaveFocus();
  });

  test('keeps focus on the up button when the row reaches the bottom', async () => {
    const user = userEvent.setup();
    const onMove = vi.fn().mockResolvedValue(undefined);
    render(
      <ReorderControls label="Drinks" index={1} count={3} onMove={onMove} />,
    );
    await user.click(screen.getByRole('button', { name: 'Move Drinks down' }));
    expect(onMove).toHaveBeenCalledWith(1);
    expect(
      screen.getByRole('button', { name: 'Move Drinks up' }),
    ).toHaveFocus();
  });
});
