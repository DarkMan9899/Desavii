import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import ManagerProvider from './ManagerProvider.jsx';
import { useManagerContext } from '../contexts/ManagerContext.jsx';
import { usePartnerContext } from '../contexts/PartnerContext.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useMyManagedCompaniesQuery } from '../modules/managers/index.js';
import { emitAccessRevalidated } from '../api/authEvents.js';

vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));
vi.mock('../modules/managers/index.js', () => ({
  useMyManagedCompaniesQuery: vi.fn(),
}));

const NORTH = { partner_id: 11, display_name: 'North Hotels' };
const SOUTH = { partner_id: 12, display_name: 'South Tours' };
const STORAGE_KEY = 'desavii:activeCompany:v1:manager:51';

function companiesQuery(data, isPending = false) {
  return { data, isPending, isError: false, refetch: vi.fn() };
}

function Consumer() {
  const { companies, activeCompanyId, activeCompany, setActiveCompanyId } =
    useManagerContext();
  return (
    <div>
      <p data-testid="active-id">{activeCompanyId}</p>
      <p data-testid="active-name">{activeCompany?.display_name}</p>
      {companies.map((company) => (
        <button
          key={company.partner_id}
          type="button"
          onClick={() => setActiveCompanyId(company.partner_id)}
        >
          {company.display_name}
        </button>
      ))}
    </div>
  );
}

function CompanyPage() {
  const { activePartner, activePartnerId, partnerships, setActivePartnerId } =
    usePartnerContext();
  return (
    <>
      <p data-testid="company">{`${activePartnerId}:${activePartner?.role}`}</p>
      <p data-testid="roles">{partnerships.map(({ role }) => role).join()}</p>
      <button
        type="button"
        onClick={() => setActivePartnerId(SOUTH.partner_id)}
      >
        {SOUTH.display_name}
      </button>
    </>
  );
}

// Same nesting as the app: ManagerProvider sits under QueryClientProvider
// (Phase 1.7 drops cached data when an assignment ends).
function renderProvider(
  queryClient = new QueryClient(),
  children = <Consumer />,
  address = '/en/manager',
) {
  return render(
    <QueryClientProvider client={queryClient}>
      <ManagerProvider>{children}</ManagerProvider>
    </QueryClientProvider>,
    {
      wrapper: ({ children: app }) => (
        <MemoryRouter initialEntries={[address]}>{app}</MemoryRouter>
      ),
    },
  );
}

describe('ManagerProvider (apps/web/src/providers)', () => {
  afterEach(() => window.localStorage.clear());

  test('defaults to the first assigned company', () => {
    useAuth.mockReturnValue({ user: { id: 51 } });
    useMyManagedCompaniesQuery.mockReturnValue(companiesQuery([NORTH, SOUTH]));
    renderProvider();
    expect(screen.getByTestId('active-id')).toHaveTextContent('11');
  });

  test('has no active company while the assignments are loading', () => {
    useAuth.mockReturnValue({ user: { id: 51 } });
    useMyManagedCompaniesQuery.mockReturnValue(companiesQuery(undefined, true));
    renderProvider();
    expect(screen.getByTestId('active-id')).toHaveTextContent('');
  });

  test('switching company is remembered across a refresh', async () => {
    useAuth.mockReturnValue({ user: { id: 51 } });
    useMyManagedCompaniesQuery.mockReturnValue(companiesQuery([NORTH, SOUTH]));
    const user = userEvent.setup();
    const first = renderProvider();
    await user.click(screen.getByRole('button', { name: 'South Tours' }));
    expect(screen.getByTestId('active-id')).toHaveTextContent('12');
    first.unmount();

    renderProvider();
    expect(screen.getByTestId('active-name')).toHaveTextContent('South Tours');
  });

  // Phase 03.4: the link of an assignment notice, opened before this list
  // has heard of the assignment.
  test('a company the address asks for is looked up once more, then selected', () => {
    useAuth.mockReturnValue({ user: { id: 51 } });
    const before = companiesQuery([NORTH]);
    useMyManagedCompaniesQuery.mockReturnValue(before);
    const queryClient = new QueryClient();
    const view = renderProvider(
      queryClient,
      <Consumer />,
      '/en/manager?company=12',
    );
    expect(screen.getByTestId('active-id')).toHaveTextContent('11');
    expect(before.refetch).toHaveBeenCalledTimes(1);

    const update = (query) => {
      useMyManagedCompaniesQuery.mockReturnValue(query);
      view.rerender(
        <QueryClientProvider client={queryClient}>
          <ManagerProvider>
            <Consumer />
          </ManagerProvider>
        </QueryClientProvider>,
      );
    };
    const stillWithout = companiesQuery([NORTH]);
    update(stillWithout);
    expect(stillWithout.refetch).not.toHaveBeenCalled();
    update(companiesQuery([NORTH, SOUTH]));
    expect(screen.getByTestId('active-name')).toHaveTextContent('South Tours');
  });

  // Phase 2.3: the company pages of both workspaces read one context.
  test('company pages act as the Manager of the selected assigned company, whatever the person is elsewhere', async () => {
    useAuth.mockReturnValue({
      user: { id: 51 },
      partnerships: [{ partner_id: 99, role: 'OWNER' }],
    });
    useMyManagedCompaniesQuery.mockReturnValue(companiesQuery([NORTH, SOUTH]));
    renderProvider(undefined, <CompanyPage />);
    expect(screen.getByTestId('company')).toHaveTextContent('11:MANAGER');
    expect(screen.getByTestId('roles')).toHaveTextContent('MANAGER,MANAGER');

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'South Tours' }));
    expect(screen.getByTestId('company')).toHaveTextContent('12:MANAGER');
  });

  test('an ended assignment is not restored', () => {
    window.localStorage.setItem(STORAGE_KEY, '12');
    useAuth.mockReturnValue({ user: { id: 51 } });
    useMyManagedCompaniesQuery.mockReturnValue(companiesQuery([NORTH]));
    renderProvider();
    expect(screen.getByTestId('active-id')).toHaveTextContent('11');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  test('re-fetches the assigned companies after every access re-check', () => {
    const query = companiesQuery([NORTH, SOUTH]);
    useAuth.mockReturnValue({ user: { id: 51 } });
    useMyManagedCompaniesQuery.mockReturnValue(query);
    renderProvider();
    act(() => emitAccessRevalidated());
    expect(query.refetch).toHaveBeenCalledTimes(1);
  });

  test('an assignment ended mid-session drops it and the data cached for it', async () => {
    const queryClient = new QueryClient();
    const cachedKey = ['managers', 'dashboard', SOUTH.partner_id];
    queryClient.setQueryData(cachedKey, { revenue: 'company data' });
    useAuth.mockReturnValue({ user: { id: 51 } });
    useMyManagedCompaniesQuery.mockReturnValue(companiesQuery([NORTH, SOUTH]));
    const view = renderProvider(queryClient);
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'South Tours' }));

    useMyManagedCompaniesQuery.mockReturnValue(companiesQuery([NORTH]));
    view.rerender(
      <QueryClientProvider client={queryClient}>
        <ManagerProvider>
          <Consumer />
        </ManagerProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('active-id')).toHaveTextContent('11');
    expect(
      screen.queryByRole('button', { name: 'South Tours' }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(queryClient.getQueryData(cachedKey)).toBeUndefined(),
    );
  });

  test('a refetch in progress is not mistaken for every assignment ending', async () => {
    const queryClient = new QueryClient();
    const cachedKey = ['managers', 'dashboard', NORTH.partner_id];
    queryClient.setQueryData(cachedKey, { revenue: 'company data' });
    useAuth.mockReturnValue({ user: { id: 51 } });
    useMyManagedCompaniesQuery.mockReturnValue(companiesQuery([NORTH]));
    const view = renderProvider(queryClient);

    useMyManagedCompaniesQuery.mockReturnValue(companiesQuery(undefined, true));
    view.rerender(
      <QueryClientProvider client={queryClient}>
        <ManagerProvider>
          <Consumer />
        </ManagerProvider>
      </QueryClientProvider>,
    );
    await act(async () => {});
    expect(queryClient.getQueryData(cachedKey)).toEqual({
      revenue: 'company data',
    });
  });
});
