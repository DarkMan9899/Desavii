import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ListingMenuSection from './ListingMenuSection.jsx';
import CurrencyProvider from '../../../../../providers/CurrencyProvider.jsx';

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

function renderWithCurrency(ui) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CurrencyProvider locale="hy">{ui}</CurrencyProvider>
    </QueryClientProvider>,
  );
}

const MENU = {
  id: 1,
  name: 'Dinner Menu',
  description: 'Served 6pm-11pm',
  is_active: true,
  sections: [
    {
      id: 10,
      title: 'Appetizers',
      items: [
        {
          id: 100,
          title: 'Khinkali (5 pcs)',
          description: 'Hand-folded dumplings.',
          price_amount: 3500,
          price_currency_code: 'AMD',
          dietary_markers: ['spicy'],
          is_active: true,
        },
        {
          id: 101,
          title: 'Retired dish',
          price_amount: 1000,
          price_currency_code: 'AMD',
          dietary_markers: [],
          is_active: false,
        },
      ],
    },
  ],
};

describe('ListingMenuSection (Pass 3 remediation)', () => {
  test('renders nothing when there are no active menus', () => {
    const { container } = renderWithCurrency(<ListingMenuSection menus={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  test('renders nothing for a menu that itself is inactive', () => {
    const { container } = renderWithCurrency(
      <ListingMenuSection menus={[{ ...MENU, is_active: false }]} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  test('a menu published for browsing only stays fully visible and says dishes are ordered at the restaurant', () => {
    renderWithCurrency(
      <ListingMenuSection menus={[{ ...MENU, accepts_preorders: false }]} />,
    );
    expect(screen.getByText('Khinkali (5 pcs)')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Այս մենյուն դիտելու համար է։ Ուտեստները պատվիրվում են ռեստորանում։',
      ),
    ).toBeInTheDocument();
  });

  test('a pre-order-accepting menu carries no browsing-only note', () => {
    renderWithCurrency(
      <ListingMenuSection menus={[{ ...MENU, accepts_preorders: true }]} />,
    );
    expect(
      screen.queryByText(/Այս մենյուն դիտելու համար է/),
    ).not.toBeInTheDocument();
  });

  test('renders the menu name, section, and only the active item', () => {
    renderWithCurrency(<ListingMenuSection menus={[MENU]} sectionId="menu" />);
    expect(
      screen.getByRole('heading', { name: 'Մենյու', level: 2 }),
    ).toHaveAttribute('id', 'menu');
    expect(screen.getByText('Dinner Menu')).toBeInTheDocument();
    expect(screen.getByText('Appetizers')).toBeInTheDocument();
    expect(screen.getByText('Khinkali (5 pcs)')).toBeInTheDocument();
    expect(screen.getByText('Կծու')).toBeInTheDocument();
    expect(screen.queryByText('Retired dish')).not.toBeInTheDocument();
  });

  test('omits a section whose every item is inactive', () => {
    const menuWithOnlyInactiveItems = {
      ...MENU,
      sections: [{ ...MENU.sections[0], items: [MENU.sections[0].items[1]] }],
    };
    renderWithCurrency(
      <ListingMenuSection menus={[menuWithOnlyInactiveItems]} />,
    );
    expect(screen.queryByText('Appetizers')).not.toBeInTheDocument();
  });

  // Phase B5 (S1): a dish priced in USD is shown in USD — never treated as
  // AMD and converted (the audited bug); a dish photo is shown; dietary
  // markers are labelled as the venue's own declaration.
  test('B5: a USD dish keeps its own currency, its photo shows, markers are venue-declared', () => {
    const usdMenu = {
      ...MENU,
      sections: [
        {
          id: 11,
          title: 'Wine',
          items: [
            {
              id: 110,
              title: 'Areni Noir',
              price_amount: 25,
              price_currency_code: 'USD',
              media_url: '/uploads/areni.jpg',
              dietary_markers: ['vegan'],
              is_active: true,
            },
          ],
        },
      ],
    };
    const { container } = renderWithCurrency(
      <ListingMenuSection menus={[usdMenu]} locale="en" sectionId="menu" />,
    );
    const priceText = screen.getByText('Areni Noir').closest('li').textContent;
    expect(priceText).toMatch(/\$\s?25(\.00)?/);
    expect(priceText).not.toMatch(/֏/);
    expect(
      container.querySelector('img[src="/uploads/areni.jpg"]'),
    ).not.toBeNull();
    expect(
      screen.getByText(
        /declared by the venue|հաստատությունը|указывает заведение/,
      ),
    ).toBeInTheDocument();
  });
});
