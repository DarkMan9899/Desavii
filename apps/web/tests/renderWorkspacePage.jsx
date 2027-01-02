/**
 * Renders one page of a workspace over a faked network: the real queries
 * and mutations, the signed-in person, toasts and confirmations. `address()`
 * is where the page took the person; an address without its own route shows
 * nothing.
 */

import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createPath,
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import AuthContext from '../src/contexts/AuthContext.jsx';
import ConfirmProvider from '../src/providers/ConfirmProvider.jsx';
import ToastProvider from '../src/providers/ToastProvider.jsx';

function Address() {
  return <output data-testid="address">{createPath(useLocation())}</output>;
}

export const address = () => screen.getByTestId('address').textContent;

/**
 * @param {JSX.Element} page
 * @param {object} options
 * @param {string} options.workspace its first path segment
 * @param {string} options.path the page's route below the workspace's start
 * @param {string} [options.url] the address opened, by default the route's
 * @param {object} options.auth what `useAuth` answers
 */
export default function renderWorkspacePage(
  page,
  { workspace, path, url = path, auth },
) {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[`/hy/${workspace}${url}`]}>
          <ToastProvider>
            <ConfirmProvider>
              <Address />
              <Routes>
                <Route path={`/:locale/${workspace}${path}`} element={page} />
                <Route path="*" element={null} />
              </Routes>
            </ConfirmProvider>
          </ToastProvider>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}
