import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import renderPartnerPage, {
  address,
  COMPANY_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import * as listingsApi from '../../../../api/listings.js';
import * as searchApi from '../../../../api/search.js';
import PartnerListingsPageContent from './PartnerListingsPageContent.jsx';

vi.mock('../../../../api/listings.js');
vi.mock('../../../../api/search.js');

const texts = hy.partner.listings;
const DAY = 24 * 60 * 60 * 1000;
const LISTING = {
  id: 12,
  title: 'Ararat Hotel',
  slug: 'ararat-hotel',
  listing_type: 'HOTEL',
  city_name: 'Yerevan',
  status: 'DRAFT',
  cover_image_url: null,
  price_amount: 40000,
  price_currency_code: 'AMD',
  created_at: '2026-07-01T10:00:00.000Z',
  expires_at: null,
};

const open = (search = '', role = 'OWNER', workspace = undefined) =>
  renderPartnerPage(<PartnerListingsPageContent />, {
    path: '/listings',
    url: `/listings${search}`,
    role,
    workspace,
  });
const rowOf = async (title) =>
  within((await screen.findByText(title)).closest('tr'));
const lastQuery = () => searchApi.searchListings.mock.lastCall[0];

describe('PartnerListingsPageContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    searchApi.searchListings.mockResolvedValue({ data: [LISTING], meta: {} });
  });

  test('lists the listings of the active company, each opening its own page', async () => {
    open();
    const row = await rowOf('Ararat Hotel');
    expect(row.getByRole('link', { name: 'Ararat Hotel' })).toHaveAttribute(
      'href',
      '/hy/partner/listings/12',
    );
    expect(lastQuery()).toMatchObject({ partnerId: COMPANY_ID });
    expect(lastQuery().status).toBeUndefined();
    expect(lastQuery().keyword).toBeUndefined();
  });

  test('an employee reads the list and changes nothing', async () => {
    open('', 'BOOKING_MANAGER', 'employee');
    const row = await rowOf('Ararat Hotel');
    expect(row.getByRole('link', { name: 'Ararat Hotel' })).toHaveAttribute(
      'href',
      '/hy/employee/listings/12',
    );
    expect(row.queryByRole('button')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: texts.create }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: hy.employee.listings.heading }),
    ).toBeInTheDocument();
  });

  test('an employee without listings is not told to create one', async () => {
    searchApi.searchListings.mockResolvedValue({ data: [], meta: {} });
    open('', 'BOOKING_MANAGER', 'employee');
    expect(await screen.findByText(texts.none.title)).toBeInTheDocument();
    expect(screen.queryByText(texts.none.description)).not.toBeInTheDocument();
  });

  test('opens with the status its address names', async () => {
    open('?status=DRAFT');
    await rowOf('Ararat Hotel');
    expect(lastQuery()).toMatchObject({ status: 'DRAFT' });
  });

  test('finds a listing by its name', async () => {
    const user = userEvent.setup();
    open();
    await rowOf('Ararat Hotel');
    await user.type(
      screen.getByRole('textbox', { name: texts.filters.keywordLabel }),
      'villa{Enter}',
    );
    await waitFor(() => expect(lastQuery().keyword).toBe('villa'));
    expect(address()).toBe('/hy/partner/listings?keyword=villa');
  });

  test('a draft is sent for review from its row', async () => {
    listingsApi.submitListingForReview.mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    open();
    const row = await rowOf('Ararat Hotel');
    await user.click(
      row.getByRole('button', { name: texts.actions.submitForReview }),
    );
    expect(await screen.findByText(texts.submitSuccess)).toBeInTheDocument();
    expect(listingsApi.submitListingForReview.mock.lastCall[0]).toBe(12);
  });

  test('a draft that lacks something is told apart from a failure', async () => {
    listingsApi.submitListingForReview.mockRejectedValue({ status: 422 });
    const user = userEvent.setup();
    open();
    const row = await rowOf('Ararat Hotel');
    await user.click(
      row.getByRole('button', { name: texts.actions.submitForReview }),
    );
    expect(await screen.findByText(texts.submitError)).toBeInTheDocument();
  });

  test('a published listing is renewed, never sent for review again', async () => {
    searchApi.searchListings.mockResolvedValue({
      data: [
        {
          ...LISTING,
          status: 'PUBLISHED',
          publication_period_days: 30,
          expires_at: new Date(Date.now() + 5 * DAY).toISOString(),
        },
      ],
      meta: {},
    });
    const user = userEvent.setup();
    open();
    const row = await rowOf('Ararat Hotel');
    expect(
      row.queryByRole('button', { name: texts.actions.submitForReview }),
    ).not.toBeInTheDocument();
    await user.click(row.getByRole('button', { name: texts.renew.action }));
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      texts.renew.modalTitle,
    );
  });

  test('nothing is taken off the site from the list', async () => {
    open();
    const row = await rowOf('Ararat Hotel');
    ['unpublish', 'archive', 'delete'].forEach((name) =>
      expect(
        row.queryByRole('button', { name: texts.actions[name] }),
      ).not.toBeInTheDocument(),
    );
  });

  test('editing and creating open their own pages', async () => {
    const user = userEvent.setup();
    open();
    const row = await rowOf('Ararat Hotel');
    await user.click(row.getByRole('button', { name: texts.actions.edit }));
    expect(address()).toBe('/hy/partner/listings/12/edit');
  });

  test('a listing is created from the header', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: texts.create }));
    expect(address()).toBe('/hy/partner/listings/new');
  });

  test.each([
    ['', texts.none.title],
    ['?status=ARCHIVED', texts.empty.title],
  ])(
    'with "%s" nothing found is explained as "%s"',
    async (search, explanation) => {
      searchApi.searchListings.mockResolvedValue({ data: [], meta: {} });
      open(search);
      expect(await screen.findByText(explanation)).toBeInTheDocument();
    },
  );
});
