import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import renderPartnerPage, {
  address,
} from '../../../../../tests/renderPartnerPage.jsx';
import {
  ARARAT,
  MANAGER_ANALYTICS,
  SOUTH,
} from '../../../../../tests/managerFixtures.js';
import hy from '../../../../../public/locales/hy/common.json';
import * as managersApi from '../../../../api/managers.js';
import BookingsByCompanyPageContent from './BookingsByCompanyPageContent.jsx';

vi.mock('../../../../api/managers.js');

const texts = hy.manager.bookingsByCompany;
const NOTHING = {
  total: 0,
  by_company: [],
  bookings_by_status: [],
  by_listing: [],
  booking_value_by_currency: [],
};

function open({
  data = MANAGER_ANALYTICS,
  search = '',
  partnerships = [ARARAT, SOUTH],
} = {}) {
  managersApi.getMyManagerAnalytics.mockResolvedValue({ data });
  return renderPartnerPage(<BookingsByCompanyPageContent />, {
    path: '/bookings-by-company',
    url: `/bookings-by-company${search}`,
    workspace: 'manager',
    partnerships,
  });
}
const rowsOf = async (name) =>
  within(await screen.findByRole('table', { name }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.textContent);

const openFilters = async (user) =>
  user.click(await screen.findByRole('button', { name: /^Զտիչներ/ }));

describe('BookingsByCompanyPageContent', () => {
  beforeEach(() => vi.resetAllMocks());

  test('a listing is shown with its company, and by number while it has no name', async () => {
    open();
    const rows = await rowsOf(texts.byListing.heading);
    expect(rows[0]).toContain('Sevan Tour');
    expect(rows[0]).toContain('South Tours');
    expect(rows[1]).toContain('13');
    expect(rows[1]).toContain('Ararat Travel');
    expect(screen.getByRole('link', { name: 'Sevan Tour' })).toHaveAttribute(
      'href',
      '/hy/manager/listings/12',
    );
  });

  test('money of different currencies is never added together', async () => {
    open();
    const rows = await rowsOf(texts.value.heading);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatch(/90\s?000/);
    expect(rows[1]).toContain('200');
  });

  test('the filters of the address are what is asked for', async () => {
    open({
      search: '?companyId=4&status=CONFIRMED&from=2026-08-01&to=2026-08-10',
    });
    await screen.findByRole('table', { name: texts.byListing.heading });
    expect(managersApi.getMyManagerAnalytics).toHaveBeenCalledWith({
      companyId: '4',
      statusCode: 'CONFIRMED',
      dateFrom: '2026-08-01',
      dateTo: '2026-08-10',
    });
  });

  test('choosing a company asks for it alone', async () => {
    open();
    const user = userEvent.setup();
    await openFilters(user);
    await user.click(
      screen.getByRole('combobox', { name: texts.filters.company }),
    );
    await user.click(screen.getByRole('option', { name: 'South Tours' }));
    await waitFor(() => expect(address()).toContain('companyId=4'));
    await waitFor(() =>
      expect(managersApi.getMyManagerAnalytics).toHaveBeenLastCalledWith(
        expect.objectContaining({ companyId: '4' }),
      ),
    );
  });

  test('with one company there is none to choose', async () => {
    open({ partnerships: [ARARAT] });
    await openFilters(userEvent.setup());
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    expect(
      screen.queryByRole('combobox', { name: texts.filters.company }),
    ).not.toBeInTheDocument();
  });

  test('no bookings are said to be none, without empty tables', async () => {
    open({ data: NOTHING });
    expect((await screen.findAllByText(texts.empty)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test('a failed request is explained', async () => {
    managersApi.getMyManagerAnalytics.mockRejectedValue(new Error('down'));
    renderPartnerPage(<BookingsByCompanyPageContent />, {
      path: '/bookings-by-company',
      workspace: 'manager',
    });
    expect(await screen.findByText(texts.error)).toBeInTheDocument();
  });
});
