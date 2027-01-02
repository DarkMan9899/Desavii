import { useRef } from 'react';
import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AiAssistantTrigger from './AiAssistantTrigger.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import PartnerContext from '../../../../contexts/PartnerContext.jsx';

// Told which drawer is on the page: a remounted one is another.
const drawn = vi.hoisted(() => vi.fn());

vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));
vi.mock('../AiAssistantDrawer/AiAssistantDrawer.jsx', () => ({
  default: function Drawer({ isOpen }) {
    const conversation = useRef(Symbol('conversation'));
    drawn(conversation.current);
    return isOpen ? <div data-testid="assistant-drawer" /> : null;
  },
}));

describe('AiAssistantTrigger (apps/web/src/modules/ai)', () => {
  test('renders nothing for a logged-out visitor', () => {
    useAuth.mockReturnValue({ isAuthenticated: false, isBootstrapping: false });
    render(<AiAssistantTrigger />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('renders nothing while bootstrapping', () => {
    useAuth.mockReturnValue({ isAuthenticated: false, isBootstrapping: true });
    render(<AiAssistantTrigger />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('opens the drawer on click', async () => {
    useAuth.mockReturnValue({ isAuthenticated: true, isBootstrapping: false });
    const user = userEvent.setup();
    render(<AiAssistantTrigger />);

    expect(screen.queryByTestId('assistant-drawer')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button'));
    expect(screen.getByTestId('assistant-drawer')).toBeInTheDocument();
  });

  test('a conversation about one company does not go on in another', () => {
    useAuth.mockReturnValue({ isAuthenticated: true, isBootstrapping: false });
    const inCompany = (id) => (
      <PartnerContext.Provider value={{ activePartner: { partner_id: id } }}>
        <AiAssistantTrigger />
      </PartnerContext.Provider>
    );
    const { rerender } = render(inCompany(1));
    const first = drawn.mock.lastCall[0];
    rerender(inCompany(1));
    expect(drawn.mock.lastCall[0]).toBe(first);
    rerender(inCompany(2));
    expect(drawn.mock.lastCall[0]).not.toBe(first);
  });
});
