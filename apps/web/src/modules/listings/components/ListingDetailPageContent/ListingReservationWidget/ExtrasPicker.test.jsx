import { describe, test, expect, vi } from 'vitest';
import { useMemo } from 'react';
import PropTypes from 'prop-types';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CurrencyProvider from '../../../../../providers/CurrencyProvider.jsx';
import ExtrasPicker from './ExtrasPicker.jsx';
import OptionalExtrasField from './OptionalExtrasField.jsx';
import useBookingExtras from '../../../hooks/useBookingExtras.js';

vi.mock('../../../../../api/fx.js', () => ({
  getRates: vi.fn().mockResolvedValue({
    success: true,
    data: {
      baseCurrency: 'AMD',
      rates: { AMD: '1.00000000', USD: '400.00000000', RUB: '4.50000000' },
      effectiveAt: '2026-01-01',
      source: 'fixture',
    },
    meta: null,
    error: null,
  }),
}));

const SECTIONS = [
  {
    id: 1,
    title: 'Services',
    offering_type: 'SERVICE',
    items: [
      {
        id: 10,
        title: 'Breakfast',
        description: null,
        price_amount: '4000.00',
        price_currency_code: 'AMD',
        pricing_basis: 'PER_PERSON_PER_NIGHT',
        is_preorderable: true,
        is_available: true,
        max_quantity_per_booking: 1,
        dietary_markers: [],
      },
      {
        id: 11,
        title: 'Parking',
        description: null,
        price_amount: '2000.00',
        price_currency_code: 'AMD',
        pricing_basis: 'PER_NIGHT',
        is_preorderable: true,
        is_available: true,
        max_quantity_per_booking: 3,
        dietary_markers: [],
      },
      {
        id: 12,
        title: 'Spa visit',
        description: null,
        price_amount: '9000.00',
        price_currency_code: 'AMD',
        pricing_basis: 'PER_ITEM',
        is_preorderable: false,
        is_available: true,
        max_quantity_per_booking: null,
        dietary_markers: [],
      },
    ],
  },
];

function Harness({ people, nights = null }) {
  const context = useMemo(
    () => ({ people, nights, days: null }),
    [people, nights],
  );
  const extras = useBookingExtras(SECTIONS, context);
  return (
    <>
      <OptionalExtrasField
        extras={extras}
        needsBookingDetails={false}
        onOpen={() => {}}
        priceLocale="hy"
      />
      <ExtrasPicker
        sections={extras.sections}
        quantities={extras.quantities}
        selection={extras.selection}
        locale="hy"
        onChangeQuantity={extras.setQuantity}
        onDone={() => {}}
        onClear={extras.clear}
        // Like the widget: no dates yet means some extras are still pending.
        needsBookingDetails={nights === null}
      />
    </>
  );
}

Harness.propTypes = {
  people: PropTypes.number.isRequired,
  nights: PropTypes.number,
};

function renderHarness({ people, nights }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CurrencyProvider locale="hy">
        <Harness people={people} nights={nights} />
      </CurrencyProvider>
    </QueryClientProvider>,
  );
}

describe('Optional extras in the booking panel (Phase B5)', () => {
  test('display-only items are never offered; per-person items are add/remove; countable ones use a stepper', () => {
    renderHarness({ people: 2, nights: 3 });
    expect(screen.queryByText('Spa visit')).not.toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: /Breakfast/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('spinbutton', { name: 'Parking' }),
    ).toBeInTheDocument();
  });

  test('the estimate multiplies by people × nights and is announced politely', async () => {
    const user = userEvent.setup();
    renderHarness({ people: 2, nights: 3 });
    await user.click(screen.getByRole('checkbox', { name: /Breakfast/ }));
    const live = document.querySelector('[aria-live="polite"]');
    // 4 000 × 2 people × 3 nights = 24 000.
    expect(live.textContent).toMatch(/24[\s,.  ]?000/);
    expect(screen.getAllByText(/ոչինչ չի գանձվում/).length).toBeGreaterThan(0);
  });

  test('per-night items wait for the stay’s nights instead of guessing', () => {
    renderHarness({ people: 2, nights: null });
    expect(screen.queryByText('Parking')).not.toBeInTheDocument();
    expect(screen.queryByText('Breakfast')).not.toBeInTheDocument();
    // The dialog says why, instead of silently showing a shorter list.
    expect(
      screen.getByText(
        'Ընտրեք ամսաթվերը և մարդկանց քանակը՝ բոլոր հավելումները տեսնելու համար։',
      ),
    ).toBeInTheDocument();
  });

  test('a countable item stops at the partner limit', async () => {
    const user = userEvent.setup();
    renderHarness({ people: 1, nights: 2 });
    const parking = within(
      screen.getByRole('spinbutton', { name: 'Parking' }).closest('li'),
    );
    const increase = parking.getAllByRole('button').at(-1);
    await user.click(increase);
    await user.click(increase);
    await user.click(increase);
    expect(increase).toBeDisabled();
    expect(parking.getByRole('spinbutton')).toHaveValue(3);
  });
});
