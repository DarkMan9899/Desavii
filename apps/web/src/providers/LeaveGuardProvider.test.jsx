import { useContext, useState } from 'react';
import { describe, test, expect, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom';
import hy from '../../public/locales/hy/common.json';
import LeaveGuardContext from '../contexts/LeaveGuardContext.jsx';
import useLeaveGuard from '../hooks/useLeaveGuard.js';
import ConfirmProvider from './ConfirmProvider.jsx';
import LeaveGuardProvider from './LeaveGuardProvider.jsx';

const texts = hy.common.leave;
const keepsOwn = ({ pathname }) => pathname === '/hy/form-tab';

function Form() {
  const [text, setText] = useState('');
  const [isEnded, setIsEnded] = useState(false);
  const navigate = useNavigate();
  const { askToLeave } = useContext(LeaveGuardContext);
  useLeaveGuard(text !== '', keepsOwn);

  async function leaveWithPermission() {
    if (await askToLeave()) navigate('/hy/other');
  }

  return (
    <>
      <input
        aria-label="text"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <Link to="/hy/other">link</Link>
      <Link to="/en/form">language</Link>
      <Link to="/hy/form#part">anchor</Link>
      <Link to="/hy/form-tab">own</Link>
      <Link to="/hy/form?company=2">company</Link>
      <button type="button" onClick={() => navigate('/hy/other')}>
        navigate
      </button>
      <button type="button" onClick={leaveWithPermission}>
        permission
      </button>
      <button type="button" onClick={() => setIsEnded(true)}>
        end session
      </button>
      {isEnded && <Navigate to="/hy/login" replace />}
    </>
  );
}

async function openForm({ text = 'typed' } = {}) {
  window.history.replaceState(null, '', '/hy/start');
  const user = userEvent.setup();
  render(
    <BrowserRouter>
      <ConfirmProvider>
        <LeaveGuardProvider>
          <Routes>
            <Route path="/hy/start" element={<Link to="/hy/form">open</Link>} />
            {['/hy/form', '/en/form', '/hy/form-tab'].map((path) => (
              <Route key={path} path={path} element={<Form />} />
            ))}
            <Route path="*" element={<p>elsewhere</p>} />
          </Routes>
        </LeaveGuardProvider>
      </ConfirmProvider>
    </BrowserRouter>,
  );
  await user.click(screen.getByRole('link', { name: 'open' }));
  if (text) await user.type(screen.getByLabelText('text'), text);
  return user;
}

const question = () => screen.queryByRole('dialog', { name: texts.title });
const answer = (user, name) =>
  user.click(screen.getByRole('button', { name, exact: true }));

describe('LeaveGuardProvider', () => {
  beforeEach(() => window.history.replaceState(null, '', '/'));

  test.each([
    ['link', 'link'],
    ['link', 'company'],
    ['button', 'navigate'],
    ['button', 'permission'],
  ])(
    'asks about what was typed before leaving by a %s (%s), once',
    async (role, name) => {
      const user = await openForm();
      await user.click(screen.getByRole(role, { name }));
      await waitFor(() => expect(question()).toBeVisible());
      await answer(user, texts.stay);
      expect(question()).toBeNull();
      expect(window.location.pathname).toBe('/hy/form');
      expect(screen.getByLabelText('text')).toHaveValue('typed');

      await user.click(screen.getByRole(role, { name }));
      await answer(user, texts.leave);
      await waitFor(() =>
        expect(window.location.href).not.toMatch(/\/hy\/form$/),
      );
      expect(question()).toBeNull();
    },
  );

  test('asks before the Back button, and stays at the same address', async () => {
    const user = await openForm();
    act(() => window.history.back());
    await waitFor(() => expect(question()).toBeVisible());
    await waitFor(() => expect(window.location.pathname).toBe('/hy/form'));
    await answer(user, texts.stay);
    expect(screen.getByLabelText('text')).toHaveValue('typed');

    act(() => window.history.back());
    await waitFor(() => expect(question()).toBeVisible());
    await waitFor(() => expect(window.location.pathname).toBe('/hy/form'));
    await answer(user, texts.leave);
    expect(await screen.findByRole('link', { name: 'open' })).toBeVisible();
    expect(window.location.pathname).toBe('/hy/start');
  });

  test.each(['anchor', 'own'])(
    'does not ask where the text stays (%s)',
    async (name) => {
      const user = await openForm();
      await user.click(screen.getByRole('link', { name }));
      expect(question()).toBeNull();
      expect(window.location.href).not.toMatch(/\/hy\/form$/);
    },
  );

  test('does not ask when only the language changes', async () => {
    const user = await openForm();
    await user.click(screen.getByRole('link', { name: 'language' }));
    expect(question()).toBeNull();
    expect(window.location.pathname).toBe('/en/form');
  });

  test('does not ask when nothing is typed, or it was taken back', async () => {
    const user = await openForm();
    await user.clear(screen.getByLabelText('text'));
    await user.click(screen.getByRole('link', { name: 'link' }));
    expect(question()).toBeNull();
    expect(screen.getByText('elsewhere')).toBeVisible();
  });

  test('does not hold a person whose session ended', async () => {
    const user = await openForm();
    await user.click(screen.getByRole('button', { name: 'end session' }));
    expect(question()).toBeNull();
    expect(window.location.pathname).toBe('/hy/login');
  });
});
