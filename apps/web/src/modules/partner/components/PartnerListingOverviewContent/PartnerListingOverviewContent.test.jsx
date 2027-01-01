import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import renderPartnerPage, {
  address,
  COMPANY_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import * as bookingsApi from '../../../../api/bookings.js';
import * as listingsApi from '../../../../api/listings.js';
import * as searchApi from '../../../../api/search.js';
import PartnerListingOverviewContent from './PartnerListingOverviewContent.jsx';

vi.mock('../../../../api/bookings.js');
vi.mock('../../../../api/listings.js');
vi.mock('../../../../api/search.js');

const texts = hy.partner.listings;
const pageTexts = hy.partner.listingPages;
const LISTING = {
  id: 12,
  slug: 'ararat-hotel',
  partner_id: COMPANY_ID,
  listing_type: 'HOTEL',
  status: 'PUBLISHED',
  category_ids: [1],
  translations: [{ language_code: 'hy', title: 'Արարատ հյուրանոց' }],
  media: [],
  location: null,
  pricing: { amount: 40000, currency: 'AMD', pricing_model: 'PER_NIGHT' },
  rating_average: 4.5,
  review_count: 10,
  published_at: '2026-07-01T10:00:00.000Z',
  updated_at: '2026-07-02T10:00:00.000Z',
  expires_at: null,
};
const WITHDRAWALS = ['unpublish', 'archive', 'delete'];

function open(listing = {}, role = 'OWNER') {
  listingsApi.getListing.mockResolvedValue({
    data: { ...LISTING, ...listing },
  });
  renderPartnerPage(<PartnerListingOverviewContent />, {
    path: '/listings/:id',
    url: '/listings/12',
    role,
  });
  return screen.findByRole('heading', { name: 'Արարատ հյուրանոց' });
}
const button = (name) =>
  screen.queryByRole('button', { name: texts.actions[name] });

describe('PartnerListingOverviewContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listingsApi.getListingCompleteness.mockResolvedValue({
      data: { ready: false, items: [] },
    });
    searchApi.getCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Հյուրանոցներ' }],
    });
    bookingsApi.listMyBookings.mockResolvedValue({ data: [], meta: {} });
  });

  // Phase 1.4 (D24): only the owner takes a listing off the site.
  test.each([
    ['OWNER', 'PUBLISHED', ['unpublish', 'archive', 'delete']],
    ['OWNER', 'UNPUBLISHED', ['archive', 'delete']],
    ['OWNER', 'DRAFT', ['delete']],
    ['OWNER', 'ARCHIVED', ['delete']],
    ['MANAGER', 'PUBLISHED', []],
    ['MANAGER', 'DRAFT', []],
  ])('a %s may withdraw a %s listing by %j', async (role, status, offered) => {
    await open({ status }, role);
    WITHDRAWALS.forEach((name) =>
      expect(Boolean(button(name))).toBe(offered.includes(name)),
    );
  });

  test.each([
    ['OWNER', 'description'],
    ['MANAGER', 'askOwner'],
  ])('tells a %s how a published listing can be changed', async (role, key) => {
    await open({}, role);
    expect(
      screen.getByText(
        hy.partner.listingWizard.submissionStatus.published[key],
      ),
    ).toBeInTheDocument();
  });

  test.each([
    ['DRAFT', true],
    ['UNPUBLISHED', true],
    ['PENDING_REVIEW', false],
    ['PUBLISHED', false],
    ['ARCHIVED', false],
  ])('a %s listing can be sent for review: %s', async (status, canBeSent) => {
    await open({ status });
    expect(Boolean(button('submitForReview'))).toBe(canBeSent);
  });

  test('a deleted listing is asked about first and gives way to the list', async () => {
    listingsApi.deleteListing.mockResolvedValue({});
    const user = userEvent.setup();
    await open();
    await user.click(button('delete'));
    const dialog = within(await screen.findByRole('dialog'));
    expect(listingsApi.deleteListing).not.toHaveBeenCalled();
    await user.click(
      dialog.getByRole('button', { name: texts.deleteConfirmAction }),
    );
    await waitFor(() => expect(address()).toBe('/hy/partner/listings'));
    expect(listingsApi.deleteListing.mock.lastCall[0]).toBe(12);
  });

  test('a listing that could not be deleted stays on screen', async () => {
    listingsApi.deleteListing.mockRejectedValue(new Error('refused'));
    const user = userEvent.setup();
    await open();
    await user.click(button('delete'));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(
      dialog.getByRole('button', { name: texts.deleteConfirmAction }),
    );
    expect(await screen.findByText(texts.deleteError)).toBeInTheDocument();
    expect(address()).toBe('/hy/partner/listings/12');
  });

  test('leads to every page the listing has', async () => {
    await open();
    const nav = within(
      screen.getByRole('navigation', { name: pageTexts.nav.label }),
    );
    expect(
      nav.getAllByRole('link').map((link) => link.getAttribute('href')),
    ).toEqual([
      '/hy/partner/listings/12',
      '/hy/partner/listings/12/edit',
      '/hy/partner/listings/12/rooms',
      '/hy/partner/listings/12/catalog',
      '/hy/partner/calendar?listingId=12',
      '/hy/partner/analytics/listings/12',
    ]);
    expect(
      nav.getByRole('link', { name: pageTexts.nav.overview }),
    ).toHaveAttribute('aria-current', 'page');
    // Rooms are called what the category calls them.
    expect(
      nav.getByRole('link', {
        name: hy.partner.listingWizard.unitTerms.hotel.heading,
      }),
    ).toBeInTheDocument();
  });

  test('shows the newest bookings of this listing only', async () => {
    bookingsApi.listMyBookings.mockResolvedValue({
      data: [
        {
          id: 7,
          booking_reference: 'BK-7',
          customer_display_name: 'Ana Smith',
          status: 'CONFIRMED',
          date_from: '2026-08-01',
          date_to: '2026-08-03',
          start_time: null,
        },
      ],
      meta: {},
    });
    await open();
    expect(
      await screen.findByRole('link', { name: /Ana Smith/ }),
    ).toHaveAttribute('href', '/hy/partner/bookings/7');
    expect(bookingsApi.listMyBookings.mock.lastCall[0]).toMatchObject({
      partnerId: COMPANY_ID,
      listingId: '12',
    });
  });

  test.each([
    [404, hy.workspace.common.notFound.title],
    [500, pageTexts.loadError],
  ])('a %i answer is told apart', async (status, title) => {
    listingsApi.getListing.mockRejectedValue({ status });
    renderPartnerPage(<PartnerListingOverviewContent />, {
      path: '/listings/:id',
      url: '/listings/12',
    });
    expect(
      await screen.findByRole('heading', { name: title }),
    ).toBeInTheDocument();
  });
});
