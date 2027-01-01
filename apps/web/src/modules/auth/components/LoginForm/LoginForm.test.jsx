import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import PropTypes from 'prop-types';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import LoginForm from './LoginForm.jsx';
import { useLoginMutation } from '../../mutations/useLoginMutation.js';
import { setLastWorkspace } from '../../../../utils/workspacePreference.js';
import AuthContext from '../../../../contexts/AuthContext.jsx';
import RedirectIfAuthenticated from '../../../../guards/RedirectIfAuthenticated.jsx';

vi.mock('../../mutations/useLoginMutation.js', () => ({
  useLoginMutation: vi.fn(),
  default: vi.fn(),
}));

function renderForm(initialEntry = '/hy/auth/login') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/:locale/auth/login" element={<LoginForm />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function submit(user) {
  await user.type(screen.getByLabelText(/Էլ\. փոստ/), 'vendor@travelhub.dev');
  await user.type(screen.getByLabelText(/Գաղտնաբառ/), 'DevVendor!2024');
  await user.click(screen.getByRole('button', { name: 'Մուտք' }));
}

// The login route as `routes/index.jsx` composes it — the real
// `RedirectIfAuthenticated destination="login"` guard around the real form
// — over a session that signs in the way `AuthProvider.login` does: the
// mutation resolves once the session is hydrated, and the next render sees
// it. `account: null` makes the sign-in fail.
const SignInContext = createContext(null);
const SIGNED_IN = 'signed in';

function TestSession({ account = null, children }) {
  const [session, setSession] = useState(null);
  const signIn = useCallback(async () => {
    if (!account) throw new Error('Invalid email or password.');
    setSession({ user: { id: 1 }, ...account });
  }, [account]);
  const auth = useMemo(
    () => ({
      user: session?.user ?? null,
      roles: session?.roles ?? [],
      partnerships: session?.partnerships ?? [],
      isAuthenticated: Boolean(session),
      isBootstrapping: false,
    }),
    [session],
  );
  return (
    <AuthContext.Provider value={auth}>
      <SignInContext.Provider value={signIn}>{children}</SignInContext.Provider>
    </AuthContext.Provider>
  );
}

/* eslint-disable react/require-default-props -- inline ES6 default above */
TestSession.propTypes = {
  account: PropTypes.shape({
    roles: PropTypes.arrayOf(PropTypes.string),
    partnerships: PropTypes.arrayOf(
      PropTypes.shape({ partner_id: PropTypes.number }),
    ),
  }),
  children: PropTypes.node.isRequired,
};
/* eslint-enable react/require-default-props */

function LocationSpy({ onChange }) {
  const location = useLocation();
  useEffect(() => {
    onChange(location);
  }, [location, onChange]);
  return null;
}

LocationSpy.propTypes = { onChange: PropTypes.func.isRequired };

function renderLoginRoute(initialEntry, account) {
  const seen = [];
  const record = (location) => seen.push(location);
  useLoginMutation.mockImplementation(() => ({
    mutateAsync: useContext(SignInContext),
    isPending: false,
    error: null,
  }));
  render(
    <TestSession account={account}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <LocationSpy onChange={record} />
        <Routes>
          <Route
            path="/:locale/auth/login"
            element={
              <RedirectIfAuthenticated destination="login">
                <LoginForm />
              </RedirectIfAuthenticated>
            }
          />
          <Route path="*" element={<p>{SIGNED_IN}</p>} />
        </Routes>
      </MemoryRouter>
    </TestSession>,
  );
  const url = () => {
    const { pathname, search, hash } = seen.at(-1);
    return `${pathname}${search}${hash}`;
  };
  return { url, navigations: () => new Set(seen.map((l) => l.key)).size - 1 };
}

const CUSTOMER = { roles: ['CUSTOMER'], partnerships: [] };
const memberAs = (role) => ({
  roles: ['CUSTOMER'],
  partnerships: [{ partner_id: 1, role }],
});
const PARTNER = memberAs('OWNER');

describe('LoginForm post-login destination, D07 (apps/web/src/modules/auth)', () => {
  beforeEach(() => window.localStorage.clear());

  test.each([
    ['a user with no partnerships', CUSTOMER],
    ['a user with partnerships and no stored preference', PARTNER],
    [
      'an admin-area role, ahead of any partnership',
      {
        roles: ['SUPER_ADMIN'],
        partnerships: [{ partner_id: 1, role: 'OWNER' }],
      },
    ],
    ['an employee of a company', memberAs('EMPLOYEE')],
    ['a MANAGER', { roles: ['MANAGER'], partnerships: [] }],
    ['a MARKETING user', { roles: ['MARKETING'], partnerships: [] }],
  ])(
    'a direct login sends %s to the public homepage, once',
    async (_who, account) => {
      const user = userEvent.setup();
      const route = renderLoginRoute('/hy/auth/login', account);

      await submit(user);

      await screen.findByText(SIGNED_IN);
      expect(route.url()).toBe('/hy');
      expect(route.navigations()).toBe(1);
    },
  );

  test('a partner who last used the partner workspace still lands on the homepage', async () => {
    setLastWorkspace('partner');
    const user = userEvent.setup();
    const route = renderLoginRoute('/hy/auth/login', PARTNER);

    await submit(user);

    await screen.findByText(SIGNED_IN);
    expect(route.url()).toBe('/hy');
  });

  test('an explicit ?redirect= the partner may open always wins', async () => {
    const user = userEvent.setup();
    const route = renderLoginRoute(
      '/hy/auth/login?redirect=%2Fhy%2Fpartner%2Flistings',
      PARTNER,
    );

    await submit(user);

    await screen.findByText(SIGNED_IN);
    expect(route.url()).toBe('/hy/partner/listings');
    expect(route.navigations()).toBe(1);
  });

  test('an employee sent to an address below /partner arrives at the same page of their own workspace', async () => {
    const user = userEvent.setup();
    const route = renderLoginRoute(
      '/hy/auth/login?redirect=%2Fhy%2Fpartner%2Flistings',
      memberAs('EMPLOYEE'),
    );

    await submit(user);

    await screen.findByText(SIGNED_IN);
    expect(route.url()).toBe('/hy/employee/listings');
    expect(route.navigations()).toBe(1);
  });

  test('an explicit ?redirect= wins for an admin-area role too, query and fragment intact', async () => {
    const user = userEvent.setup();
    const route = renderLoginRoute(
      `/hy/auth/login?redirect=${encodeURIComponent('/hy/account/bookings?status=CONFIRMED#upcoming')}`,
      { roles: ['MODERATOR'], partnerships: [] },
    );

    await submit(user);

    await screen.findByText(SIGNED_IN);
    expect(route.url()).toBe('/hy/account/bookings?status=CONFIRMED#upcoming');
  });

  test('a ?redirect= the user may not open falls back to the homepage', async () => {
    const user = userEvent.setup();
    const route = renderLoginRoute(
      '/hy/auth/login?redirect=%2Fhy%2Fadmin%2Fusers',
      CUSTOMER,
    );

    await submit(user);

    await screen.findByText(SIGNED_IN);
    expect(route.url()).toBe('/hy');
  });

  test('an off-site ?redirect= is ignored in favour of the homepage', async () => {
    const user = userEvent.setup();
    const route = renderLoginRoute(
      `/hy/auth/login?redirect=${encodeURIComponent('//evil.example')}`,
      CUSTOMER,
    );

    await submit(user);

    await screen.findByText(SIGNED_IN);
    expect(route.url()).toBe('/hy');
  });

  test('a failed login stays on the login page with the intended destination kept', async () => {
    const user = userEvent.setup();
    const route = renderLoginRoute(
      '/hy/auth/login?redirect=%2Fhy%2Faccount%2Fprofile',
      null,
    );

    await submit(user);

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Մուտք' })).toBeEnabled(),
    );
    expect(screen.queryByText(SIGNED_IN)).not.toBeInTheDocument();
    expect(route.url()).toBe(
      '/hy/auth/login?redirect=%2Fhy%2Faccount%2Fprofile',
    );
    expect(route.navigations()).toBe(0);
    expect(screen.getByLabelText(/Գաղտնաբառ/)).toHaveFocus();
  });
});

describe('LoginForm fields and links (apps/web/src/modules/auth)', () => {
  beforeEach(() => {
    useLoginMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
      error: null,
    });
  });

  test('the password can be shown and hidden, and both fields keep their password-manager hints', async () => {
    const user = userEvent.setup();
    renderForm();
    const password = screen.getByLabelText(/Գաղտնաբառ/);

    expect(screen.getByLabelText(/Էլ\. փոստ/)).toHaveAttribute(
      'autocomplete',
      'email',
    );
    expect(password).toHaveAttribute('autocomplete', 'current-password');
    await user.type(password, 'DevVendor!2024');
    await user.click(
      screen.getByRole('button', { name: 'Ցույց տալ գաղտնաբառը' }),
    );
    expect(password).toHaveAttribute('type', 'text');
    expect(password).toHaveValue('DevVendor!2024');
    // The toggle is not a submit: the login request was never sent.
    expect(
      useLoginMutation.mock.results.at(-1).value.mutateAsync,
    ).not.toHaveBeenCalled();
  });

  test('"Sign up" is customer registration by default', () => {
    renderForm();
    expect(screen.getByRole('link', { name: 'Գրանցվել' })).toHaveAttribute(
      'href',
      '/hy/auth/register',
    );
  });

  test('"Sign up" keeps the partner intent of someone sent here on the way to the partner application', () => {
    renderForm(
      `/ru/auth/login?redirect=${encodeURIComponent('/ru/partner/apply')}`,
    );
    expect(screen.getByRole('link', { name: 'Գրանցվել' })).toHaveAttribute(
      'href',
      '/ru/partner/register',
    );
  });

  test('"Sign up" carries any other in-app return target to customer registration', () => {
    renderForm(
      `/hy/auth/login?redirect=${encodeURIComponent('/hy/listings/5')}`,
    );
    expect(screen.getByRole('link', { name: 'Գրանցվել' })).toHaveAttribute(
      'href',
      `/hy/auth/register?redirect=${encodeURIComponent('/hy/listings/5')}`,
    );
  });
});
