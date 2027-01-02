import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import BookingItemExtras from './BookingItemExtras.jsx';

const ITEM = {
  extras: {
    lines: [
      {
        catalog_item_id: 7,
        title: 'Breakfast',
        pricing_basis: 'PER_PERSON_PER_NIGHT',
        quantity: 1,
        multiplier: 6,
        line_total_amount: '24000.00',
      },
      {
        // A deleted catalog item keeps its snapshot.
        catalog_item_id: null,
        title: 'Airport transfer',
        pricing_basis: 'PER_ITEM',
        quantity: 2,
        multiplier: 1,
        line_total_amount: '10000.00',
      },
    ],
    subtotal_amount: '34000.00',
    currency: 'AMD',
    payment: 'PAY_AT_VENUE',
  },
};

describe('BookingItemExtras (Phase B5)', () => {
  test('renders nothing for an item without extras', () => {
    const { container } = render(
      <BookingItemExtras item={{ extras: null }} locale="hy" />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  test('shows the stored snapshot lines, including a deleted item, and how each was counted', () => {
    render(
      <BookingItemExtras
        item={ITEM}
        bookingStatus="PENDING_VENDOR"
        locale="hy"
      />,
    );
    expect(screen.getByText(/Breakfast/)).toBeInTheDocument();
    expect(screen.getByText(/Airport transfer/)).toBeInTheDocument();
    expect(screen.getByText(/× 6/)).toBeInTheDocument();
    // Extras have their own subtotal label, never the dish pre-order's.
    expect(
      screen.getByText('Հավելումների ընդհանուր գումար'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Նախապատվերի գումար')).not.toBeInTheDocument();
  });

  test.each([
    ['PENDING_VENDOR', /սպասում է գործընկերոջ հաստատմանը/],
    ['CONFIRMED', /Գործընկերը հաստատել է ամրագրումը/],
    ['COMPLETED', /Գործընկերը հաստատել է ամրագրումը/],
    ['REJECTED', /Չի տրամադրվում/],
    ['CANCELLED_BY_CUSTOMER', /Չի տրամադրվում/],
    ['CANCELLED_BY_VENDOR', /Չի տրամադրվում/],
    ['EXPIRED', /Չի տրամադրվում/],
  ])(
    '%s: the extras follow the booking status, never shown as paid',
    (status, note) => {
      render(
        <BookingItemExtras item={ITEM} bookingStatus={status} locale="hy" />,
      );
      expect(screen.getByText(note)).toBeInTheDocument();
    },
  );
});
