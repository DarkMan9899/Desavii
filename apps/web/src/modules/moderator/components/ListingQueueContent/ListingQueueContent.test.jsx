import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import hy from '../../../../../public/locales/hy/common.json';
import renderModeratorPage, {
  COMPANY,
  LISTING,
  address,
  pageOf,
} from '../../../../../tests/moderatorFixtures.jsx';
import * as listingsApi from '../../../../api/listings.js';
import * as partnersApi from '../../../../api/partners.js';
import * as searchApi from '../../../../api/search.js';
import ListingQueueContent from './ListingQueueContent.jsx';

vi.mock('../../../../api/listings.js');
vi.mock('../../../../api/partners.js');
vi.mock('../../../../api/search.js');

const texts = hy.moderator.listings;
const open = (search = '') =>
  renderModeratorPage(<ListingQueueContent />, {
    path: '/listings',
    url: `/listings${search}`,
  });
const lastRequest = () => listingsApi.getAdminListings.mock.lastCall[0];

describe('ListingQueueContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listingsApi.getAdminListings.mockResolvedValue(pageOf(LISTING));
    partnersApi.getAdminPartners.mockResolvedValue(pageOf(COMPANY));
    partnersApi.getAdminPartnerDetail.mockResolvedValue({ data: COMPANY });
    searchApi.getCategories.mockResolvedValue({
      data: [{ id: 5, name: 'Restaurants', parent_id: null }],
    });
  });

  test('opens on what waits, the longest waiting first, and leads to the record', async () => {
    open();
    expect(
      await screen.findByRole('link', { name: 'Sevan Terrace' }),
    ).toHaveAttribute('href', '/hy/moderator/listings/7');
    expect(screen.getByRole('link', { name: 'Ararat Travel' })).toHaveAttribute(
      'href',
      '/hy/moderator/companies/3',
    );
    expect(lastRequest()).toMatchObject({
      status: 'PENDING_REVIEW',
      sort: 'oldest',
    });
  });

  test('narrows the list to one category', async () => {
    open();
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: hy.workspace.common.filters }),
    );
    await user.click(
      await screen.findByRole('combobox', { name: texts.category }),
    );
    await user.click(
      await screen.findByRole('option', { name: 'Restaurants' }),
    );
    await waitFor(() =>
      expect(lastRequest()).toMatchObject({ categoryId: '5' }),
    );
    expect(address()).toBe('/hy/moderator/listings?categoryId=5');
  });

  test('narrows the list to a company found by name, and widens it again', async () => {
    open();
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: hy.workspace.common.filters }),
    );
    await user.click(
      await screen.findByRole('button', { name: texts.company.all }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(await dialog.findByRole('radio', { name: /Ararat/ }));
    await user.click(dialog.getByRole('button', { name: texts.company.apply }));
    await waitFor(() =>
      expect(lastRequest()).toMatchObject({ partnerId: '3' }),
    );
    expect(
      await screen.findByRole('button', { name: /Ararat Travel/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: texts.company.clear }));
    expect(address()).toBe('/hy/moderator/listings');
  });

  test('an empty queue says that nothing waits', async () => {
    listingsApi.getAdminListings.mockResolvedValue(pageOf());
    open();
    expect(await screen.findByText(texts.empty)).toBeInTheDocument();
  });
});
