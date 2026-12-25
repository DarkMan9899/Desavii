import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CompanySwitcher from './CompanySwitcher.jsx';

const COMPANIES = [
  { partner_id: 1, display_name: 'Alpha Hotels' },
  { partner_id: 2, display_name: 'Beta Tours' },
  { partner_id: 3, display_name: 'Gamma Cars' },
];

describe('CompanySwitcher (apps/web/src/components)', () => {
  test.each([
    ['no company', []],
    ['one company', [COMPANIES[0]]],
  ])('renders nothing for %s', (_label, companies) => {
    const { container } = render(
      <CompanySwitcher
        companies={companies}
        activeCompanyId={companies[0]?.partner_id ?? null}
        onSelect={vi.fn()}
        label="Active company"
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  test('lists every company and reports the chosen id as a number', async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(
      <CompanySwitcher
        companies={COMPANIES}
        activeCompanyId={1}
        onSelect={onSelect}
        label="Active company"
      />,
    );

    await user.click(screen.getByRole('combobox', { name: 'Active company' }));
    COMPANIES.forEach(({ display_name: name }) =>
      expect(screen.getByRole('option', { name })).toBeInTheDocument(),
    );
    await user.click(screen.getByRole('option', { name: 'Gamma Cars' }));

    expect(onSelect).toHaveBeenCalledWith(3);
  });

  test('is operable from the keyboard', async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(
      <CompanySwitcher
        companies={COMPANIES}
        activeCompanyId={1}
        onSelect={onSelect}
        label="Active company"
      />,
    );

    await user.tab();
    expect(
      screen.getByRole('combobox', { name: 'Active company' }),
    ).toHaveFocus();
  });
});
