/**
 * TD-083 — when a guard replaces a whole workspace, the page it shows is a
 * complete one: skip link, main landmark, one level-1 heading, a way out.
 */
import { describe, test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import RequireManager from './RequireManager.jsx';
import RequirePartner from './RequirePartner.jsx';
import RequireRole from './RequireRole.jsx';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
vi.mock('../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({ roles: ['CUSTOMER'], partnerships: [] }),
}));

const WORKSPACE = 'workspace';

describe('the page shown instead of a workspace', () => {
  test.each([
    [
      'RequirePartner',
      <RequirePartner key="partner">{WORKSPACE}</RequirePartner>,
    ],
    [
      'RequireManager',
      <RequireManager key="manager">{WORKSPACE}</RequireManager>,
    ],
    [
      'RequireRole',
      <RequireRole key="role" roles={['ADMIN']}>
        {WORKSPACE}
      </RequireRole>,
    ],
  ])('%s', (_name, guarded) => {
    render(
      <MemoryRouter initialEntries={['/en/workspace']}>
        <Routes>
          <Route path="/:locale/workspace" element={guarded} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.queryByText(WORKSPACE)).not.toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(
      screen.getByRole('link', { name: 'a11y.skipToContent' }),
    ).toHaveAttribute('href', `#${main.id}`);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      within(main).getByRole('heading', {
        level: 1,
        name: 'errors.forbidden.title',
      }),
    ).toBeInTheDocument();
    expect(
      within(main).getByRole('button', { name: 'errors.forbidden.action' }),
    ).toBeInTheDocument();
  });
});
