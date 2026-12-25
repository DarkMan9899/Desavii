/**
 * TD-072 regression (Phase 1.6 remediation): a language change made while a
 * workspace navigation is still pending must apply to the page being opened,
 * not to the page still on screen.
 *
 * React Router runs navigations as React transitions, and every page is
 * lazy: until the next page's code has loaded, React keeps the previous
 * workspace on screen — with the previous location in context — while the
 * URL already names the new one.
 * Here the next page's module is a promise the test resolves itself, so the
 * pending window stays open for exactly as long as the test needs: no
 * timers, no timing assumptions.
 */

import { afterEach, describe, expect, test } from 'vitest';
import { lazy, Suspense } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useParams,
} from 'react-router-dom';
import i18n from '../../translations/i18n.js';
import LanguageSwitcher from './LanguageSwitcher.jsx';

const LOADING_TEXT = 'loading page';
const OPEN_MARKETING = 'open marketing';

function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function ManagerWorkspace() {
  const { locale } = useParams();
  const text = `manager workspace (${locale})`;
  return (
    <>
      <LanguageSwitcher />
      <Link to={`/${locale}/marketing`}>{OPEN_MARKETING}</Link>
      <p>{text}</p>
    </>
  );
}

function MarketingWorkspace() {
  const { locale } = useParams();
  const { pathname } = useLocation();
  const text = `marketing workspace ${pathname} (${locale})`;
  return <p>{text}</p>;
}

function renderWithPendingMarketing(startPath) {
  const marketingModule = deferred();
  const LazyMarketing = lazy(() => marketingModule.promise);
  render(
    <MemoryRouter initialEntries={[startPath]}>
      <Suspense fallback={<p>{LOADING_TEXT}</p>}>
        <Routes>
          <Route path="/:locale/manager" element={<ManagerWorkspace />} />
          <Route path="/:locale/marketing" element={<LazyMarketing />} />
        </Routes>
      </Suspense>
    </MemoryRouter>,
  );
  return {
    releaseMarketing: () =>
      act(async () => {
        marketingModule.resolve({ default: MarketingWorkspace });
        await marketingModule.promise;
      }),
  };
}

async function startWorkspaceSwitch(user) {
  await user.click(screen.getByRole('link', { name: OPEN_MARKETING }));
  // The switch is pending: the Manager workspace is still the page shown.
  expect(screen.getByText(/^manager workspace/)).toBeInTheDocument();
  expect(screen.queryByText(LOADING_TEXT)).not.toBeInTheDocument();
}

describe('LanguageSwitcher during a pending workspace switch (TD-072)', () => {
  afterEach(() => i18n.changeLanguage('hy'));

  test.each([
    ['en', 'РУ', 'ru'],
    ['ru', 'ՀՅ', 'hy'],
    ['hy', 'EN', 'en'],
  ])(
    'from %s, choosing %s opens the new workspace in that language, not the previous workspace',
    async (from, button, to) => {
      const user = userEvent.setup();
      const { releaseMarketing } = renderWithPendingMarketing(
        `/${from}/manager`,
      );

      await startWorkspaceSwitch(user);
      await user.click(screen.getByRole('button', { name: button }));
      await releaseMarketing();

      expect(
        await screen.findByText(`marketing workspace /${to}/marketing (${to})`),
      ).toBeInTheDocument();
      expect(screen.queryByText(/^manager workspace/)).not.toBeInTheDocument();
      expect(i18n.language).toBe(to);
    },
  );

  test('rapid language changes in the pending window: the last choice wins', async () => {
    const user = userEvent.setup();
    const { releaseMarketing } = renderWithPendingMarketing('/en/manager');

    await startWorkspaceSwitch(user);
    await user.click(screen.getByRole('button', { name: 'РУ' }));
    await user.click(screen.getByRole('button', { name: 'ՀՅ' }));
    await releaseMarketing();

    expect(
      await screen.findByText('marketing workspace /hy/marketing (hy)'),
    ).toBeInTheDocument();
  });

  test('switching back to the language still shown on screen is not ignored', async () => {
    const user = userEvent.setup();
    const { releaseMarketing } = renderWithPendingMarketing('/en/manager');

    await startWorkspaceSwitch(user);
    await user.click(screen.getByRole('button', { name: 'РУ' }));
    // The stale screen still says EN; the pending page is already RU.
    await user.click(screen.getByRole('button', { name: 'EN' }));
    await releaseMarketing();

    expect(
      await screen.findByText('marketing workspace /en/marketing (en)'),
    ).toBeInTheDocument();
    expect(i18n.language).toBe('en');
  });
});
