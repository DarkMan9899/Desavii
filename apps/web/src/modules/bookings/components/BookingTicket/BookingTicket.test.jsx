import { describe, test, expect } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import hy from '../../../../../public/locales/hy/common.json';
import customerBookingRow from '../../../../../tests/customerFixtures.js';
import renderAccountPage from '../../../../../tests/renderAccountPage.jsx';
import BookingTicket from './BookingTicket.jsx';

const { ticket } = hy.bookings;

const renderTicket = (changes) =>
  renderAccountPage(<BookingTicket booking={customerBookingRow(changes)} />, {
    path: '/bookings',
  });

describe('BookingTicket', () => {
  test('tells the place, the company, the days, who comes and the price', () => {
    renderTicket();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Sunset Ridge Villa' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Ararat Travel')).toBeInTheDocument();
    expect(screen.getByText('Deluxe Suite')).toBeInTheDocument();
    expect(
      screen.getByText(`${hy.bookings.detail.guests}: 2`),
    ).toBeInTheDocument();
    expect(screen.getByText('3 գիշեր')).toBeInTheDocument();
    expect(screen.getByText(/85[\s,.\u00a0]?000/)).toBeInTheDocument();
    expect(screen.getByText('BK-1')).toBeInTheDocument();
  });

  test('the first day is large, its year only when it is not this one', () => {
    const { container } = renderTicket();
    const first = container.querySelector('time');
    expect(first).toHaveAttribute('datetime', '2099-08-01');
    expect(first).toHaveTextContent(/^1 .*2099$/);
  });

  test('only a request says that its days are asked for', () => {
    renderTicket({ status: 'PENDING_VENDOR' });
    expect(screen.getByText(ticket.requestedFor)).toBeInTheDocument();
    expect(
      screen.getByText(hy.bookings.status.PENDING_VENDOR),
    ).toBeInTheDocument();
  });

  test('a reservation does not', () => {
    renderTicket();
    expect(screen.queryByText(ticket.requestedFor)).not.toBeInTheDocument();
  });

  test('a request, a reservation, a past and a closed booking do not look alike', () => {
    const looks = ['PENDING_VENDOR', 'CONFIRMED', 'COMPLETED', 'EXPIRED'].map(
      (status) => {
        const { container, unmount } = renderTicket({ status });
        const { className } = container.querySelector('article');
        unmount();
        return className;
      },
    );
    expect(new Set(looks).size).toBe(looks.length);
  });

  test('a listing that is gone is named by the reference', () => {
    renderTicket({ listing_title: null });
    expect(
      screen.getByRole('link', {
        name: ticket.listingFallback.replace('{{reference}}', 'BK-1'),
      }),
    ).toBeInTheDocument();
  });

  test('a picture that does not load gives way to the drawing', () => {
    const { container } = renderTicket({ listing_cover_url: '/gone.webp' });
    const picture = container.querySelector('img');
    expect(picture).toHaveAttribute('src', '/gone.webp');
    fireEvent.error(picture);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});
