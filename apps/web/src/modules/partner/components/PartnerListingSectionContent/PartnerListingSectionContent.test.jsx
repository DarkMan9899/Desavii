import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import renderPartnerPage, {
  COMPANY_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import * as availabilityApi from '../../../../api/availability.js';
import * as listingsApi from '../../../../api/listings.js';
import * as searchApi from '../../../../api/search.js';
import { LISTING_SECTIONS } from '../../../listings/index.js';
import PartnerListingSectionContent from './PartnerListingSectionContent.jsx';

vi.mock('../../../../api/availability.js');
vi.mock('../../../../api/listings.js');
vi.mock('../../../../api/search.js');

const LISTING = {
  id: 12,
  slug: 'dolmama',
  partner_id: COMPANY_ID,
  listing_type: 'RESTAURANT',
  status: 'PUBLISHED',
  category_ids: [1],
  translations: [{ language_code: 'hy', title: 'Դոլմամա' }],
  pricing: null,
};

const open = (section, path, workspace) =>
  renderPartnerPage(<PartnerListingSectionContent section={section} />, {
    workspace,
    path: `/listings/:id${path}`,
    url: `/listings/12${path}`,
  });

describe('PartnerListingSectionContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listingsApi.getListing.mockResolvedValue({ data: LISTING });
    listingsApi.getListingOpeningHours.mockResolvedValue({
      data: [
        {
          day_of_week: 1,
          opens_at: '11:00',
          closes_at: '23:00',
          is_closed: false,
        },
      ],
    });
    searchApi.getCategories.mockResolvedValue({
      data: [{ id: 1, slug: 'restaurants', name: 'Ռեստորաններ' }],
    });
    availabilityApi.listBookableUnits.mockResolvedValue({
      data: [
        {
          id: 5,
          unit_label: 'Սրահ',
          bookable_unit_type: 'RESTAURANT_TABLE',
          capacity: 12,
          base_price_amount: null,
        },
      ],
    });
  });

  test('opening hours show the listing they belong to and the whole week as one list', async () => {
    open(LISTING_SECTIONS.OPENING_HOURS, '/opening-hours');

    expect(await screen.findByDisplayValue('11:00')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Դոլմամա' }),
    ).toBeInTheDocument();
    const week = screen.getByDisplayValue('11:00').closest('ul');
    expect(within(week).getAllByRole('listitem')).toHaveLength(7);
  });

  test('units show the listing they belong to and its own place in the menu', async () => {
    open(LISTING_SECTIONS.UNITS, '/rooms');

    expect(await screen.findByText('Սրահ')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', {
      name: hy.partner.listingPages.nav.label,
    });
    expect(within(nav).getByRole('link', { current: 'page' })).toHaveAttribute(
      'href',
      '/hy/partner/listings/12/rooms',
    );
  });

  test('a listing that is not there says so and offers no editor', async () => {
    const missing = Object.assign(new Error('gone'), {
      status: 404,
      code: 'NOT_FOUND',
    });
    listingsApi.getListing.mockRejectedValue(missing);
    open(LISTING_SECTIONS.OPENING_HOURS, '/opening-hours');

    expect(
      await screen.findByText(hy.workspace.common.notFound.title),
    ).toBeInTheDocument();
    expect(listingsApi.getListingOpeningHours).not.toHaveBeenCalled();
  });

  // Phase 2.3 (TD-153): an assigned manager was led to the Partner Workspace.
  test.each([
    [LISTING_SECTIONS.UNITS, '/rooms'],
    [LISTING_SECTIONS.MENU, '/menu'],
    [LISTING_SECTIONS.CATALOG, '/catalog'],
    [LISTING_SECTIONS.OPENING_HOURS, '/opening-hours'],
  ])(
    'every way out of %s stays in the workspace it was opened in',
    async (section, path) => {
      open(section, path, 'manager');
      await screen.findByRole('heading', { level: 1, name: 'Դոլմամա' });
      const addresses = screen
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'));
      expect(addresses).toEqual(
        expect.arrayContaining(['/hy/manager', '/hy/manager/listings']),
      );
      addresses.forEach((href) => expect(href).toMatch(/^\/hy\/manager/));
    },
  );
});
