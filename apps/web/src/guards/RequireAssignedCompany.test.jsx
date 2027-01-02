import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import hy from '../../public/locales/hy/common.json';
import ManagerContext from '../contexts/ManagerContext.jsx';
import RequireAssignedCompany from './RequireAssignedCompany.jsx';

const texts = hy.manager.companies;
const NO_COMPANY = {
  activeCompany: null,
  isPending: false,
  isError: false,
  refetch: vi.fn(),
};

const open = (context) =>
  render(
    <ManagerContext.Provider value={{ ...NO_COMPANY, ...context }}>
      <MemoryRouter>
        <Routes>
          <Route element={<RequireAssignedCompany />}>
            {/* eslint-disable-next-line react/jsx-no-literals -- test stub */}
            <Route path="/" element={<p>company page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ManagerContext.Provider>,
  );
const page = () => screen.queryByText('company page');

describe('RequireAssignedCompany', () => {
  test('opens the page for an assigned company', () => {
    open({ activeCompany: { partner_id: 3 } });
    expect(page()).toBeInTheDocument();
  });

  test('says nothing about assignments while they are asked for', () => {
    open({ isPending: true });
    expect(page()).not.toBeInTheDocument();
    expect(screen.queryByText(texts.none.title)).not.toBeInTheDocument();
  });

  test('explains that no company is assigned yet', () => {
    open();
    expect(page()).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: texts.none.title }),
    ).toBeInTheDocument();
  });

  test('a failed request can be repeated and is not called an empty list', async () => {
    const refetch = vi.fn();
    open({ isError: true, refetch });
    expect(screen.getByText(texts.error)).toBeInTheDocument();
    expect(screen.queryByText(texts.none.title)).not.toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: hy.workspace.common.retry }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
