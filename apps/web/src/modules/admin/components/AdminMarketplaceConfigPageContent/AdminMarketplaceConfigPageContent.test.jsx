import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import AdminMarketplaceConfigPageContent from './AdminMarketplaceConfigPageContent.jsx';
import * as adminApi from '../../../../api/admin.js';
import { useAuth } from '../../../../contexts/AuthContext.jsx';

vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));
vi.mock('../../../../api/admin.js', () => ({
  getCategories: vi.fn(),
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  deleteCategory: vi.fn(),
  getAmenityGroups: vi.fn(),
  getAmenities: vi.fn(),
  createAmenity: vi.fn(),
  updateAmenity: vi.fn(),
  deleteAmenity: vi.fn(),
  getPricingModels: vi.fn(),
  createPricingModel: vi.fn(),
  updatePricingModel: vi.fn(),
  deletePricingModel: vi.fn(),
  getCountries: vi.fn(),
  createCountry: vi.fn(),
  updateCountry: vi.fn(),
  deleteCountry: vi.fn(),
  getRegions: vi.fn(),
  createRegion: vi.fn(),
  updateRegion: vi.fn(),
  deleteRegion: vi.fn(),
  getCities: vi.fn(),
  createCity: vi.fn(),
  updateCity: vi.fn(),
  deleteCity: vi.fn(),
}));

const CATEGORY_ROWS = [
  { id: 1, name: 'Hotels', slug: 'hotels', parent_id: null },
  { id: 2, name: 'Tours', slug: 'tours', parent_id: null },
];
const AMENITY_ROWS = [
  {
    id: 5,
    name: 'Wi-Fi',
    amenity_group_id: 1,
    amenity_group_name: 'Connectivity',
  },
];

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/hy/admin/marketplace-config']}>
        <ToastProvider>
          <ConfirmProvider>
            <Routes>
              <Route
                path="/:locale/admin/marketplace-config"
                element={<AdminMarketplaceConfigPageContent />}
              />
            </Routes>
          </ConfirmProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AdminMarketplaceConfigPageContent (apps/web/src/modules/admin)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminApi.getCategories.mockResolvedValue({ data: CATEGORY_ROWS });
    adminApi.getAmenityGroups.mockResolvedValue({
      data: [{ id: 1, code: 'CONNECTIVITY', name: 'Connectivity' }],
    });
    adminApi.getAmenities.mockResolvedValue({ data: AMENITY_ROWS });
    adminApi.getPricingModels.mockResolvedValue({ data: [] });
    adminApi.getCountries.mockResolvedValue({ data: [] });
    adminApi.getRegions.mockResolvedValue({ data: [] });
    adminApi.getCities.mockResolvedValue({ data: [] });
    useAuth.mockReturnValue({ permissions: ['marketplace.configure'] });
  });

  test('renders the Categories tab by default with real seeded rows', async () => {
    renderPage();
    expect(await screen.findByText('Hotels')).toBeInTheDocument();
    expect(screen.getByText('Tours')).toBeInTheDocument();
  });

  test('switching to the Amenities tab shows amenity rows with their group name', async () => {
    renderPage();
    await screen.findByText('Hotels');

    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: 'Հարմարություններ' }));

    expect(await screen.findByText('Wi-Fi')).toBeInTheDocument();
    expect(screen.getByText('Connectivity')).toBeInTheDocument();
  });

  test('creating a category calls the API with the typed values and refetches the list', async () => {
    adminApi.createCategory.mockResolvedValue({
      data: {
        id: 3,
        name: 'Restaurants',
        slug: 'restaurants',
        parent_id: null,
      },
    });
    renderPage();
    await screen.findByText('Hotels');

    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: 'Ավելացնել կատեգորիա' }),
    );

    // Both fields are `required`, so their rendered `<label>` text is
    // "Անուն*"/"Slug*" (a visible required-marker appended) — matched
    // with a prefix regex rather than an exact string.
    await user.type(screen.getByLabelText(/^Անուն/), 'Restaurants');
    await user.type(screen.getByLabelText(/^Slug/), 'restaurants');
    await user.click(screen.getByRole('button', { name: 'Պահպանել' }));

    await waitFor(() =>
      expect(adminApi.createCategory).toHaveBeenCalledWith({
        name: 'Restaurants',
        slug: 'restaurants',
        parentId: null,
      }),
    );
    expect(
      await screen.findByText('Կատեգորիան ստեղծվել է։'),
    ).toBeInTheDocument();
  });

  test('deleting a category requires confirmation, then calls the API', async () => {
    adminApi.deleteCategory.mockResolvedValue({});
    renderPage();
    await screen.findByText('Hotels');

    const user = userEvent.setup();
    const deleteButtons = screen.getAllByRole('button', { name: 'Ջնջել' });
    await user.click(deleteButtons[0]);

    expect(adminApi.deleteCategory).not.toHaveBeenCalled();
    const confirmButtons = screen.getAllByRole('button', { name: 'Ջնջել' });
    await user.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() =>
      expect(adminApi.deleteCategory).toHaveBeenCalledWith(1),
    );
    expect(await screen.findByText('Կատեգորիան ջնջվել է։')).toBeInTheDocument();
  });

  async function openTab(user, name) {
    await screen.findByText('Hotels');
    await user.click(screen.getByRole('tab', { name }));
  }

  test('asks only for what the open tab shows', async () => {
    renderPage();
    await screen.findByText('Hotels');
    expect(adminApi.getCategories).toHaveBeenCalledTimes(1);
    expect(adminApi.getCities).not.toHaveBeenCalled();
    expect(adminApi.getAmenities).not.toHaveBeenCalled();
  });

  test('missing and malformed fields are explained and nothing is sent', async () => {
    renderPage();
    await screen.findByText('Hotels');
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: 'Ավելացնել կատեգորիա' }),
    );
    await user.type(screen.getByLabelText(/^Slug/), 'City Tours');
    await user.click(screen.getByRole('button', { name: 'Պահպանել' }));
    expect(screen.getByLabelText(/^Անուն/)).toBeInvalid();
    expect(screen.getByLabelText(/^Slug/)).toBeInvalid();
    expect(adminApi.createCategory).not.toHaveBeenCalled();
  });

  test('a taken slug keeps the dialog open and says so', async () => {
    adminApi.createCategory.mockRejectedValue({ status: 409 });
    renderPage();
    await screen.findByText('Hotels');
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: 'Ավելացնել կատեգորիա' }),
    );
    await user.type(screen.getByLabelText(/^Անուն/), 'Hotels');
    await user.type(screen.getByLabelText(/^Slug/), 'hotels');
    await user.click(screen.getByRole('button', { name: 'Պահպանել' }));
    expect(
      await screen.findByText('Նույն անունով կամ կոդով գրառում արդեն կա։'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Անուն/)).toHaveValue('Hotels');
  });

  test('a category cannot become its own parent', async () => {
    renderPage();
    await screen.findByText('Hotels');
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: 'Խմբագրել' })[0]);
    await user.click(screen.getByRole('combobox'));
    expect(screen.getByRole('option', { name: 'Tours' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Hotels' })).toBeNull();
  });

  test('deleting a record still in use explains why it stays', async () => {
    adminApi.deleteCategory.mockRejectedValue({ status: 422 });
    renderPage();
    await screen.findByText('Hotels');
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: 'Ջնջել' })[0]);
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Ջնջել',
      }),
    );
    expect(await screen.findByText(/դեռ օգտագործվում է/)).toBeInTheDocument();
  });

  test('a city names its region and sends coordinates as numbers', async () => {
    adminApi.getRegions.mockResolvedValue({
      data: [{ id: 4, name: 'Tavush', country_id: 1 }],
    });
    adminApi.getCities.mockResolvedValue({
      data: [
        {
          id: 9,
          name: 'Dilijan',
          slug: 'dilijan',
          region_id: 4,
          latitude: '40.74',
          longitude: null,
        },
      ],
    });
    adminApi.updateCity.mockResolvedValue({});
    renderPage();
    const user = userEvent.setup();
    await openTab(user, 'Քաղաքներ');
    expect(await screen.findByText('Tavush')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Խմբագրել' }));
    await user.click(screen.getByRole('button', { name: 'Պահպանել' }));
    await waitFor(() =>
      expect(adminApi.updateCity).toHaveBeenCalledWith(9, {
        name: 'Dilijan',
        slug: 'dilijan',
        regionId: 4,
        latitude: 40.74,
        longitude: null,
      }),
    );
  });

  test('without marketplace.configure everything is read-only', async () => {
    useAuth.mockReturnValue({ permissions: [] });
    renderPage();
    await screen.findByText('Hotels');
    expect(screen.queryByRole('button', { name: 'Խմբագրել' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ջնջել' })).toBeNull();
  });
});
