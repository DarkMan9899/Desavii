import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import PartnerCatalogManager from './PartnerCatalogManager.jsx';
import { useListingCatalogManagementQuery } from '../../queries/useListingCatalogManagementQuery.js';
import { useListingCatalogMutations } from '../../mutations/useListingCatalogMutations.js';

vi.mock('../../queries/useListingCatalogManagementQuery.js', () => ({
  useListingCatalogManagementQuery: vi.fn(),
}));
vi.mock('../../mutations/useListingCatalogMutations.js', () => ({
  useListingCatalogMutations: vi.fn(),
}));
vi.mock('../../queries/useListingQuery.js', () => ({
  useListingQuery: () => ({ data: { media: [] }, isPending: false }),
}));

const mutation = () => ({
  mutate: vi.fn(),
  mutateAsync: vi.fn().mockResolvedValue({}),
  reset: vi.fn(),
  isPending: false,
  isError: false,
  error: null,
  variables: undefined,
});

let mutations;

const HOTEL_CATALOG = {
  listing_type: 'HOTEL',
  offering_types: ['FOOD_BEVERAGE', 'SERVICE', 'PACKAGE'],
  pricing_bases: [
    'PER_ITEM',
    'PER_BOOKING',
    'PER_PERSON',
    'PER_NIGHT',
    'PER_PERSON_PER_NIGHT',
  ],
  sections: [
    {
      id: 1,
      offering_type: 'FOOD_BEVERAGE',
      is_active: true,
      sort_order: 0,
      translations: { en: { title: 'Breakfast' } },
      items: [
        {
          id: 11,
          section_id: 1,
          price_amount: '4000.00',
          price_currency_code: 'AMD',
          pricing_basis: 'PER_PERSON_PER_NIGHT',
          is_preorderable: true,
          max_quantity_per_booking: null,
          media_id: null,
          media_url: null,
          media_thumbnail_url: null,
          dietary_markers: [],
          is_active: true,
          is_available: true,
          sort_order: 0,
          translations: { en: { title: 'Buffet', description: null } },
        },
        {
          id: 12,
          section_id: 1,
          price_amount: null,
          price_currency_code: null,
          pricing_basis: 'PER_ITEM',
          is_preorderable: false,
          max_quantity_per_booking: null,
          media_id: null,
          media_url: null,
          media_thumbnail_url: null,
          dietary_markers: [],
          is_active: false,
          is_available: true,
          sort_order: 1,
          translations: {
            en: { title: 'Room service', description: null },
            hy: { title: 'Սենյակի սպասարկում', description: null },
          },
        },
      ],
    },
  ],
};

function renderManager() {
  return render(
    <ConfirmProvider>
      <PartnerCatalogManager listingId={5} />
    </ConfirmProvider>,
  );
}

describe('PartnerCatalogManager (Phase B5)', () => {
  beforeEach(() => {
    mutations = {
      createSection: mutation(),
      updateSection: mutation(),
      deleteSection: mutation(),
      reorderSections: mutation(),
      createItem: mutation(),
      updateItem: mutation(),
      deleteItem: mutation(),
      reorderItems: mutation(),
    };
    useListingCatalogMutations.mockReturnValue(mutations);
  });

  test('groups the editor by every kind of offering the category allows', () => {
    useListingCatalogManagementQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: HOTEL_CATALOG,
    });
    renderManager();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(3);
  });

  test('a restaurant is told its offerings live in its menu', () => {
    useListingCatalogManagementQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        listing_type: 'RESTAURANT',
        offering_types: [],
        pricing_bases: [],
        sections: [],
      },
    });
    renderManager();
    expect(screen.getByText(/ռեստորանն օգտագործում է/)).toBeInTheDocument();
  });

  test('each item states plainly whether it is requestable or display only, hidden, and its missing languages', () => {
    useListingCatalogManagementQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: HOTEL_CATALOG,
    });
    renderManager();
    const buffet = screen.getByText('Buffet').closest('li');
    // Per person per night: requested once, scaled by guests and nights —
    // never "up to 1".
    expect(within(buffet).getByText('Հայցելի')).toBeInTheDocument();
    expect(within(buffet).queryByText(/մինչև/)).not.toBeInTheDocument();
    expect(within(buffet).getByText('Չկա HY')).toBeInTheDocument();
    // Shown in the partner's UI language (Armenian here) when written in it.
    const roomService = screen.getByText('Սենյակի սպասարկում').closest('li');
    expect(
      within(roomService).getByText('Միայն ցուցադրում'),
    ).toBeInTheDocument();
    expect(within(roomService).getByText('Թաքցված')).toBeInTheDocument();
  });

  test('a countable requestable item states the partner’s own limit', () => {
    const catalog = structuredClone(HOTEL_CATALOG);
    Object.assign(catalog.sections[0].items[1], {
      price_amount: '5000.00',
      price_currency_code: 'AMD',
      is_preorderable: true,
      max_quantity_per_booking: 4,
      is_active: true,
    });
    useListingCatalogManagementQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: catalog,
    });
    renderManager();
    const roomService = screen.getByText('Սենյակի սպասարկում').closest('li');
    expect(
      within(roomService).getByText('Հայցելի · մինչև 4'),
    ).toBeInTheDocument();
  });

  test('reorder controls are disabled at the ends of the list', () => {
    useListingCatalogManagementQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: HOTEL_CATALOG,
    });
    renderManager();
    const buffetGroup = within(
      screen.getByText('Buffet').closest('li'),
    ).getByRole('group');
    const [up, down] = within(buffetGroup).getAllByRole('button');
    expect(up).toBeDisabled();
    expect(down).toBeEnabled();
  });

  test('adding a section sends only the written languages', async () => {
    useListingCatalogManagementQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: { ...HOTEL_CATALOG, sections: [] },
    });
    const user = userEvent.setup();
    renderManager();
    await user.click(
      screen.getAllByRole('button', { name: 'Ավելացնել բաժին' })[0],
    );
    const englishTitle = screen.getByLabelText(/English/);
    await user.type(englishTitle, 'Breakfast');
    await user.click(
      screen.getAllByRole('button', { name: 'Ավելացնել բաժին' })[0],
    );
    expect(mutations.createSection.mutate).toHaveBeenCalledWith(
      {
        offeringType: 'FOOD_BEVERAGE',
        translations: { en: { title: 'Breakfast' } },
        isActive: true,
      },
      expect.any(Object),
    );
  });
});
