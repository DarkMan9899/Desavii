// The price and outside-reservation dialogs when the server says no: they
// stay open with what was typed, and the reason is where it can be acted on.
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ExternalReservationDialog from './ExternalReservationDialog.jsx';
import PriceDialog from './PriceDialog.jsx';
import { useCreateExternalReservationMutation } from '../../../../availability/index.js';
import { useSetAvailabilityMutation } from '../../../../listings/index.js';

vi.mock('../../../../availability/index.js', async () => ({
  ...(await vi.importActual('../../../../availability/index.js')),
  useCreateExternalReservationMutation: vi.fn(),
}));
vi.mock('../../../../listings/index.js', async () => ({
  ...(await vi.importActual('../../../../listings/index.js')),
  useSetAvailabilityMutation: vi.fn(),
}));

const LISTING_ID = 4;
const UNIT = { id: 9, bookable_unit_type: 'HOTEL_ROOM' };
const DATES = { from: '2026-11-02', to: '2026-11-05' };
const invalidField = (field) => ({
  status: 422,
  code: 'VALIDATION_FAILED',
  details: [{ field, issue: 'invalid_type' }],
});

const renderInWorkspace = (dialog) =>
  render(
    <MemoryRouter initialEntries={['/en/partner/calendar']}>
      <Routes>
        <Route path="/:locale/partner/calendar" element={dialog} />
      </Routes>
    </MemoryRouter>,
  );

describe('calendar dialogs refused by the server', () => {
  let mutateAsync;
  let onSaved;

  beforeAll(() => i18n.changeLanguage('en'));
  afterAll(() => i18n.changeLanguage('hy'));

  beforeEach(() => {
    mutateAsync = vi.fn();
    onSaved = vi.fn();
    const mutation = { mutateAsync, isPending: false };
    useCreateExternalReservationMutation.mockReturnValue(mutation);
    useSetAvailabilityMutation.mockReturnValue(mutation);
  });

  async function savePrice(refusal, usualPrice = { currency: 'AMD' }) {
    mutateAsync.mockRejectedValue(refusal);
    const user = userEvent.setup();
    renderInWorkspace(
      <PriceDialog
        listingId={LISTING_ID}
        unit={UNIT}
        dates={DATES}
        usualPrice={usualPrice}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );
    const amount = screen.getByLabelText(/Price for a day/);
    await user.type(amount, '31500');
    await user.click(screen.getByRole('button', { name: 'Save the price' }));
    return amount;
  }

  test('a refused price is marked on the amount, which keeps its value', async () => {
    const amount = await savePrice(invalidField('body.priceOverrideAmount'));

    expect(amount).toBeInvalid();
    expect(amount).toHaveValue('31500');
    expect(onSaved).not.toHaveBeenCalled();
  });

  test('losing the right to set prices is said in the dialog', async () => {
    const amount = await savePrice({ status: 403, code: 'FORBIDDEN' });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      i18n.t('apiErrors.summary.forbidden'),
    );
    expect(amount).toBeValid();
    expect(onSaved).not.toHaveBeenCalled();
  });

  test('a unit without a usual price lets the currency be chosen', async () => {
    mutateAsync.mockResolvedValue({});
    const user = userEvent.setup();
    renderInWorkspace(
      <PriceDialog
        listingId={LISTING_ID}
        unit={UNIT}
        dates={DATES}
        usualPrice={{}}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );
    await user.click(screen.getByRole('combobox'));
    await user.click(screen.getByRole('option', { name: 'USD' }));
    await user.type(screen.getByLabelText(/Price for a day, USD/), '80');
    await user.click(screen.getByRole('button', { name: 'Save the price' }));

    expect(mutateAsync).toHaveBeenCalledWith({
      unitId: 9,
      dateFrom: '2026-11-02',
      dateTo: '2026-11-05',
      priceOverrideAmount: 80,
      priceOverrideCurrency: 'USD',
    });
    expect(onSaved).toHaveBeenCalledOnce();
  });

  test('a reservation on dates sold meanwhile is refused and keeps what was typed', async () => {
    mutateAsync.mockRejectedValue({
      status: 409,
      code: 'AVAILABILITY_CONFLICT',
    });
    const user = userEvent.setup();
    renderInWorkspace(
      <ExternalReservationDialog
        listingId={LISTING_ID}
        unit={UNIT}
        dates={DATES}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );
    const guest = screen.getByLabelText(/Guest name/);
    await user.type(guest, 'Anna');
    await user.click(
      screen.getByRole('button', { name: 'Record reservation' }),
    );

    expect(
      await screen.findByText(
        "The requested quantity isn't available for one or more of these dates.",
      ),
    ).toBeInTheDocument();
    expect(guest).toHaveValue('Anna');
    expect(onSaved).not.toHaveBeenCalled();
  });
});
