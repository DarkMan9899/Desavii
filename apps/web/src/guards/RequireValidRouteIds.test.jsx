/**
 * Phase 1.7 — a malformed record id in a workspace URL is a page that does
 * not exist, not an endless loading state.
 */
import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import RequireValidRouteIds from './RequireValidRouteIds.jsx';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/:locale">
          <Route
            element={
              <RequireValidRouteIds>
                <Outlet />
              </RequireValidRouteIds>
            }
          >
            <Route path="partner/bookings/:id" element={<p>record</p>} />
            <Route
              path="partner/messages/:conversationId"
              element={<p>record</p>}
            />
            <Route path="partner/bookings" element={<p>record</p>} />
            <Route path="partner/links/:token" element={<p>record</p>} />
          </Route>
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('RequireValidRouteIds (apps/web/src/guards)', () => {
  test.each([
    '/en/partner/bookings/not-a-number',
    '/en/partner/bookings/0',
    '/en/partner/bookings/-5',
    '/en/partner/bookings/12abc',
    '/en/partner/bookings/1.5',
    '/en/partner/bookings/99999999999999999999',
    '/en/partner/messages/undefined',
  ])('%s shows the not-found page', (path) => {
    renderAt(path);
    expect(screen.getByText('errors.notFound.title')).toBeInTheDocument();
    expect(screen.queryByText('record')).not.toBeInTheDocument();
  });

  test.each([
    '/en/partner/bookings/154',
    '/en/partner/messages/9',
    '/en/partner/bookings',
    '/en/partner/links/not-a-number',
  ])('%s renders its page', (path) => {
    renderAt(path);
    expect(screen.getByText('record')).toBeInTheDocument();
  });
});
