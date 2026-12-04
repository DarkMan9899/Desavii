import { describe, test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ListingCatalogSection from './ListingCatalogSection.jsx';
import CurrencyProvider from '../../../../../providers/CurrencyProvider.jsx';
import { COLLAPSED_ITEM_COUNT } from '../OfferingCatalog/OfferingSections.jsx';

vi.mock('../../../../../api/fx.js', () => ({
  getRates: vi.fn().mockResolvedValue({
    success: true,
    data: {
      baseCurrency: 'AMD',
      rates: { AMD: '1.00000000', USD: '400.00000000', RUB: '4.50000000' },
      effectiveAt: '2026-01-01',
      source: 'fixture',
    },
    meta: null,
    error: null,
  }),
}));

function renderSection(sections) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CurrencyProvider locale="hy">
        <ListingCatalogSection
          sections={sections}
          heading="Food & drinks"
          locale="hy"
          sectionId="dining"
        />
      </CurrencyProvider>
    </QueryClientProvider>,
  );
}

const item = (overrides) => ({
  id: 1,
  title: 'Breakfast',
  description: null,
  content_language_code: 'hy',
  price_amount: '4000.00',
  price_currency_code: 'AMD',
  pricing_basis: 'PER_PERSON',
  is_preorderable: false,
  is_available: true,
  max_quantity_per_booking: null,
  media_url: null,
  media_thumbnail_url: null,
  dietary_markers: [],
  ...overrides,
});

const section = (id, title, items) => ({
  id,
  title,
  title_language_code: 'hy',
  offering_type: 'FOOD_BEVERAGE',
  items,
});

describe('ListingCatalogSection (Phase B5)', () => {
  test('renders nothing without sections — no empty shell', () => {
    const { container } = renderSection([]);
    expect(container).toBeEmptyDOMElement();
  });

  test('a free item says free; an item without a price shows no price (never "free")', () => {
    renderSection([
      section(1, 'Breakfast', [
        item({ id: 1, title: 'Tea', price_amount: '0.00' }),
        item({
          id: 2,
          title: 'Chef dinner',
          price_amount: null,
          price_currency_code: null,
        }),
      ]),
    ]);
    const tea = screen.getByText('Tea').closest('li');
    expect(within(tea).getByText('Անվճար')).toBeInTheDocument();
    const dinner = screen.getByText('Chef dinner').closest('li');
    expect(within(dinner).queryByText('Անվճար')).not.toBeInTheDocument();
    expect(dinner.textContent).not.toMatch(/\d/);
  });

  test('section links appear for a multi-section catalog and point at each section', () => {
    renderSection([
      section(1, 'Breakfast', [item({ id: 1 })]),
      section(2, 'Bar', [item({ id: 2, title: 'Wine' })]),
    ]);
    const nav = screen.getByRole('navigation');
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '#dining-1',
      '#dining-2',
    ]);
    // Like every Listing Detail section link, the target is the heading,
    // and the heading names its section.
    const target = document.getElementById('dining-2');
    expect(target).toBe(screen.getByRole('heading', { name: 'Bar' }));
    expect(screen.getByRole('region', { name: 'Bar' })).toContainElement(
      screen.getByText('Wine'),
    );
  });

  test('a long section shows its first items and an explicit "show all" control', async () => {
    const many = Array.from({ length: COLLAPSED_ITEM_COUNT + 4 }, (_, i) =>
      item({ id: i + 1, title: `Drink ${i + 1}` }),
    );
    renderSection([section(1, 'Bar', many)]);
    expect(screen.getAllByRole('listitem', { name: undefined })).toBeTruthy();
    expect(screen.queryByText(`Drink ${COLLAPSED_ITEM_COUNT + 1}`)).toBeNull();
    const toggle = screen.getByRole('button', { expanded: false });
    await userEvent.setup().click(toggle);
    expect(
      screen.getByText(`Drink ${COLLAPSED_ITEM_COUNT + 4}`),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { expanded: true })).toBeInTheDocument();
  });

  test('text served in another language carries its lang; dietary markers are venue-declared', () => {
    renderSection([
      section(1, 'Breakfast', [
        item({
          content_language_code: 'en',
          title: 'Porridge',
          dietary_markers: ['vegan'],
        }),
      ]),
    ]);
    expect(screen.getByText('Porridge')).toHaveAttribute('lang', 'en');
    expect(screen.getByText(/հաստատությունը/)).toBeInTheDocument();
  });

  test('requestable items explain the request rule; unavailable items say so', () => {
    renderSection([
      section(1, 'Breakfast', [
        item({ id: 1, title: 'Breakfast', is_preorderable: true }),
        item({ id: 2, title: 'Picnic', is_available: false }),
      ]),
    ]);
    expect(
      screen.getAllByText(/Կարելի է հայցել ամրագրելիս/).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/առցանց ոչինչ չի գանձվում/)).toBeInTheDocument();
    expect(
      within(screen.getByText('Picnic').closest('li')).getByText(
        'Այժմ հասանելի չէ',
      ),
    ).toBeInTheDocument();
  });
});
