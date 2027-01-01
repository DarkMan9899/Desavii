import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import hy from '../../../../../public/locales/hy/common.json';
import renderModeratorPage, {
  COMPANY,
  LISTING,
  LISTING_DETAIL,
  pageOf,
  recordChanged,
} from '../../../../../tests/moderatorFixtures.jsx';
import CurrencyContext from '../../../../contexts/CurrencyContext.jsx';
import * as availabilityApi from '../../../../api/availability.js';
import * as listingsApi from '../../../../api/listings.js';
import * as partnersApi from '../../../../api/partners.js';
import * as searchApi from '../../../../api/search.js';
import ListingReviewContent from './ListingReviewContent.jsx';

vi.mock('../../../../api/availability.js');
vi.mock('../../../../api/listings.js');
vi.mock('../../../../api/partners.js');
vi.mock('../../../../api/search.js');

const texts = hy.moderator;
const moderation = hy.admin.listingModeration;
const MENU = {
  id: 1,
  name: 'Fish Menu',
  description: null,
  is_active: true,
  sections: [
    {
      id: 2,
      title: 'Trout',
      items: [
        {
          id: 3,
          title: 'Whole ishkhan',
          price_amount: 9000,
          price_currency_code: 'AMD',
          is_active: true,
          dietary_markers: [],
        },
      ],
    },
  ],
};
const open = () =>
  renderModeratorPage(
    <CurrencyContext.Provider value={{ currency: 'AMD', rates: null }}>
      <ListingReviewContent />
    </CurrencyContext.Provider>,
    { path: '/listings/:id', url: '/listings/7' },
  );

describe('ListingReviewContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listingsApi.getAdminListingDetail.mockResolvedValue({
      data: LISTING_DETAIL,
    });
    listingsApi.getAdminListings.mockResolvedValue(
      pageOf(LISTING, { ...LISTING, id: 8, title: 'Goris Inn' }),
    );
    listingsApi.getListingModerationHistory.mockResolvedValue(pageOf());
    listingsApi.getListingMenu.mockImplementation((id, { locale }) =>
      Promise.resolve({ data: locale === 'en' ? [MENU] : [] }),
    );
    listingsApi.getListingOpeningHours.mockResolvedValue({ data: [] });
    listingsApi.getListingMetadata.mockResolvedValue({ data: [] });
    availabilityApi.listBookableUnits.mockResolvedValue({ data: [] });
    partnersApi.getAdminPartnerDetail.mockResolvedValue({ data: COMPANY });
    searchApi.getCategories.mockResolvedValue({
      data: [{ id: 5, name: 'Restaurants', parent_id: null }],
    });
  });

  test('a menu written in another language is shown, never passed over', async () => {
    open();
    expect(await screen.findByText('Whole ishkhan')).toBeInTheDocument();
    expect(listingsApi.getListingMenu).toHaveBeenCalledTimes(3);
  });

  test('says when a part of the listing could not be loaded', async () => {
    listingsApi.getListingOpeningHours.mockRejectedValue(new Error('down'));
    open();
    expect(
      await screen.findByText(texts.listing.partMissing),
    ).toBeInTheDocument();
  });

  test('leads to the next waiting listing, not to this one again', async () => {
    open();
    expect(
      await screen.findByRole('link', { name: 'Goris Inn' }),
    ).toHaveAttribute('href', '/hy/moderator/listings/8');
    expect(
      screen.queryByRole('link', { name: 'Sevan Terrace' }),
    ).not.toBeInTheDocument();
  });

  test('a decision names the version it was made on; a refused one shows the new state', async () => {
    listingsApi.updateListingModerationStatus.mockRejectedValue(
      recordChanged(),
    );
    open();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', {
        name: moderation.returnForChangesAction,
      }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'Add photos');
    listingsApi.getAdminListingDetail.mockResolvedValue({
      data: { ...LISTING_DETAIL, status: 'PUBLISHED' },
    });
    await user.click(
      dialog.getByRole('button', { name: moderation.returnForChangesAction }),
    );
    expect(listingsApi.updateListingModerationStatus).toHaveBeenCalledWith(
      7,
      'REJECTED',
      'Add photos',
      LISTING.updated_at,
    );
    expect(
      await dialog.findByText(hy.admin.listingModeration.error.conflict),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(listingsApi.getAdminListingDetail).toHaveBeenCalledTimes(2),
    );
  });
});
