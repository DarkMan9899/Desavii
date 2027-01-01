import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import renderPartnerPage, {
  address,
  COMPANY_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import * as bookingsApi from '../../../../api/bookings.js';
import * as listingsApi from '../../../../api/listings.js';
import * as searchApi from '../../../../api/search.js';
import EmployeeListingContent from './EmployeeListingContent.jsx';

vi.mock('../../../../api/bookings.js');
vi.mock('../../../../api/listings.js');
vi.mock('../../../../api/search.js');
// What guests see of a listing has tests of its own.
vi.mock('../../../admin/index.js', () => ({
  ListingContentPanels: vi.fn(({ children }) => children),
}));
vi.mock('../../../moderator/index.js', () => ({
  CategoryPanels: () => null,
}));

const OTHER_COMPANY = 8;
const TITLE = 'Արարատ հյուրանոց';
const LISTING = {
  id: 12,
  slug: 'ararat-hotel',
  status: 'PUBLISHED',
  listing_type: 'HOTEL',
  category_ids: [1],
  published_at: '2026-07-01T10:00:00.000Z',
  translations: [{ language_code: 'hy', title: TITLE }],
  location: { city_name: 'Yerevan' },
};
const PARTNERSHIPS = [
  { partner_id: COMPANY_ID, role: 'BOOKING_MANAGER' },
  { partner_id: OTHER_COMPANY, role: 'EDITOR' },
];
const setActivePartnerId = vi.fn();

/** Each company's own list of listings. */
function companiesHave(listings) {
  searchApi.searchListings.mockImplementation(async ({ partnerId }) => ({
    data: (listings[partnerId] ?? []).map((id) => ({ id })),
    meta: {},
  }));
}
const open = () =>
  renderPartnerPage(<EmployeeListingContent />, {
    workspace: 'employee',
    path: '/listings/:id',
    url: '/listings/12',
    partnerships: PARTNERSHIPS,
    setActivePartnerId,
  });

describe('EmployeeListingContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listingsApi.getListing.mockResolvedValue({ data: LISTING });
    searchApi.getCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Հյուրանոցներ' }],
    });
    bookingsApi.listMyBookings.mockResolvedValue({ data: [], meta: {} });
  });

  test('shows a listing of the company, with nothing to change it', async () => {
    companiesHave({ [COMPANY_ID]: [12] });
    open();
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: TITLE,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(hy.employee.listing.readOnly)).toBeInTheDocument();
    expect(await screen.findByText('Հյուրանոցներ')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: hy.employee.listing.publicPage }),
    ).toHaveAttribute('href', '/hy/listings/ararat-hotel');
    expect(
      screen.getAllByRole('button').map((button) => button.textContent),
    ).toEqual([hy.employee.nav.calendar]);
    // The other company is asked only when this one does not have it.
    expect(
      searchApi.searchListings.mock.calls.every(
        ([{ partnerId }]) => partnerId === COMPANY_ID,
      ),
    ).toBe(true);
  });

  test('has its title and its calendar before the listing arrives', async () => {
    searchApi.searchListings.mockResolvedValue({
      data: [{ id: 12, title: TITLE }],
      meta: {},
    });
    listingsApi.getListing.mockReturnValue(new Promise(() => {}));
    open();
    expect(
      await screen.findByRole('heading', { level: 1, name: TITLE }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: hy.employee.nav.calendar }),
    ).toBeEnabled();
  });

  test('leads to the calendar of exactly this listing', async () => {
    companiesHave({ [COMPANY_ID]: [12] });
    const user = userEvent.setup();
    open();
    await user.click(
      await screen.findByRole('button', { name: hy.employee.nav.calendar }),
    );
    expect(address()).toBe('/hy/employee/calendar?listingId=12');
  });

  test('a listing that is not published has no public page', async () => {
    companiesHave({ [COMPANY_ID]: [12] });
    listingsApi.getListing.mockResolvedValue({
      data: { ...LISTING, status: 'DRAFT' },
    });
    open();
    expect(
      await screen.findByText(hy.employee.listing.readOnly),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: hy.employee.listing.publicPage }),
    ).not.toBeInTheDocument();
  });

  test("a listing of the person's other company opens in that company", async () => {
    companiesHave({ [COMPANY_ID]: [1], [OTHER_COMPANY]: [12] });
    open();
    await waitFor(() =>
      expect(setActivePartnerId).toHaveBeenCalledWith(OTHER_COMPANY),
    );
  });

  test('a listing of a foreign company is not found, and never asked for', async () => {
    companiesHave({ [COMPANY_ID]: [1], [OTHER_COMPANY]: [2] });
    open();
    expect(
      await screen.findByText(hy.workspace.common.notFound.title),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: hy.employee.nav.calendar }),
    ).not.toBeInTheDocument();
    expect(listingsApi.getListing).not.toHaveBeenCalled();
    expect(setActivePartnerId).not.toHaveBeenCalled();
  });

  test('a failure to tell whose it is can be tried again', async () => {
    searchApi.searchListings.mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    open();
    const retry = await screen.findByRole('button', {
      name: hy.workspace.common.retry,
    });
    companiesHave({ [COMPANY_ID]: [12] });
    await user.click(retry);
    expect(
      await screen.findByRole('heading', { level: 1, name: TITLE }),
    ).toBeInTheDocument();
  });
});
