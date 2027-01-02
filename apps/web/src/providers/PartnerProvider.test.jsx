import { afterEach, describe, test, expect, vi } from 'vitest';
import { render as renderBare, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import PartnerProvider from './PartnerProvider.jsx';
import { usePartnerContext } from '../contexts/PartnerContext.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';

vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

const render = (ui) => renderBare(ui, { wrapper: MemoryRouter });

function Consumer() {
  const { activePartnerId, activePartner, partnerships, setActivePartnerId } =
    usePartnerContext();
  return (
    <div>
      <p data-testid="active-id">{activePartnerId}</p>
      <p data-testid="active-name">{activePartner?.display_name}</p>
      {partnerships.map((p) => (
        <button
          key={p.partner_id}
          type="button"
          onClick={() => setActivePartnerId(p.partner_id)}
        >
          {p.display_name}
        </button>
      ))}
    </div>
  );
}

describe('PartnerProvider (apps/web/src/providers)', () => {
  test('defaults activePartnerId to the first partnership', () => {
    useAuth.mockReturnValue({
      partnerships: [
        { partner_id: 1, slug: 'a', display_name: 'Alpha', role: 'OWNER' },
        { partner_id: 2, slug: 'b', display_name: 'Beta', role: 'MANAGER' },
      ],
    });
    render(
      <PartnerProvider>
        <Consumer />
      </PartnerProvider>,
    );
    expect(screen.getByTestId('active-id')).toHaveTextContent('1');
    expect(screen.getByTestId('active-name')).toHaveTextContent('Alpha');
  });

  test('setActivePartnerId switches the active partnership', async () => {
    useAuth.mockReturnValue({
      partnerships: [
        { partner_id: 1, slug: 'a', display_name: 'Alpha', role: 'OWNER' },
        { partner_id: 2, slug: 'b', display_name: 'Beta', role: 'MANAGER' },
      ],
    });
    const user = userEvent.setup();
    render(
      <PartnerProvider>
        <Consumer />
      </PartnerProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Beta' }));

    expect(screen.getByTestId('active-id')).toHaveTextContent('2');
    expect(screen.getByTestId('active-name')).toHaveTextContent('Beta');
  });

  test('activePartnerId is null when the user has no partnerships', () => {
    useAuth.mockReturnValue({ partnerships: [] });
    render(
      <PartnerProvider>
        <Consumer />
      </PartnerProvider>,
    );
    expect(screen.getByTestId('active-id')).toHaveTextContent('');
    expect(screen.getByTestId('active-name')).toHaveTextContent('');
  });

  test('each workspace holds only the companies of its own roles', async () => {
    useAuth.mockReturnValue({
      user: { id: 41 },
      partnerships: [
        { partner_id: 1, display_name: 'Alpha', role: 'OWNER' },
        { partner_id: 2, display_name: 'Beta', role: 'BOOKING_MANAGER' },
        { partner_id: 3, display_name: 'Gamma', role: 'EDITOR' },
      ],
    });
    const names = () =>
      screen.getAllByRole('button').map((button) => button.textContent);
    const partner = render(
      <PartnerProvider>
        <Consumer />
      </PartnerProvider>,
    );
    expect(names()).toEqual(['Alpha']);
    partner.unmount();

    render(
      <PartnerProvider workspace="employee">
        <Consumer />
      </PartnerProvider>,
    );
    expect(names()).toEqual(['Beta', 'Gamma']);
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Gamma' }));
    // Remembered apart from the choice in the Partner Workspace.
    expect(
      window.localStorage.getItem('desavii:activeCompany:v1:employee:41'),
    ).toBe('3');
    expect(
      window.localStorage.getItem('desavii:activeCompany:v1:partner:41'),
    ).toBeNull();
    window.localStorage.clear();
  });

  describe('multi-company context (Phase 1.5)', () => {
    const ALPHA = {
      partner_id: 1,
      slug: 'a',
      display_name: 'Alpha',
      role: 'OWNER',
    };
    const BETA = {
      partner_id: 2,
      slug: 'b',
      display_name: 'Beta',
      role: 'MANAGER',
    };

    afterEach(() => window.localStorage.clear());

    test('a refresh keeps the company the user chose', async () => {
      useAuth.mockReturnValue({
        user: { id: 41 },
        partnerships: [ALPHA, BETA],
      });
      const user = userEvent.setup();
      const first = render(
        <PartnerProvider>
          <Consumer />
        </PartnerProvider>,
      );
      await user.click(screen.getByRole('button', { name: 'Beta' }));
      first.unmount();

      render(
        <PartnerProvider>
          <Consumer />
        </PartnerProvider>,
      );
      expect(screen.getByTestId('active-name')).toHaveTextContent('Beta');
    });

    test('a company removed since the last visit is not restored', () => {
      window.localStorage.setItem('desavii:activeCompany:v1:partner:41', '2');
      useAuth.mockReturnValue({ user: { id: 41 }, partnerships: [ALPHA] });
      render(
        <PartnerProvider>
          <Consumer />
        </PartnerProvider>,
      );
      expect(screen.getByTestId('active-id')).toHaveTextContent('1');
    });

    test('a stored id for a company the user never belonged to is ignored', () => {
      window.localStorage.setItem('desavii:activeCompany:v1:partner:41', '777');
      useAuth.mockReturnValue({
        user: { id: 41 },
        partnerships: [ALPHA, BETA],
      });
      render(
        <PartnerProvider>
          <Consumer />
        </PartnerProvider>,
      );
      expect(screen.getByTestId('active-id')).toHaveTextContent('1');
      expect(
        window.localStorage.getItem('desavii:activeCompany:v1:partner:41'),
      ).toBeNull();
    });
  });
});
