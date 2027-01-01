import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createDateFormatter } from '@desavii/ui/utils/dateFormat';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import AdminPromotionsPageContent from './AdminPromotionsPageContent.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import ru from '../../../../../public/locales/ru/common.json';
import { useCategoriesQuery } from '../../../search/index.js';
import { useAdminListingDetailQuery } from '../../queries/useAdminListingDetailQuery.js';
import { useAdminListingsQuery } from '../../queries/useAdminListingsQuery.js';
import {
  usePlacementCatalogQuery,
  useAdvertisementsQuery,
  useCreateAdvertisementMutation,
  useMarkAdvertisementPaidMutation,
  useApproveAdvertisementMutation,
  useRejectAdvertisementMutation,
  useCancelAdvertisementMutation,
  usePauseAdvertisementMutation,
  useResumeAdvertisementMutation,
  useExtendAdvertisementMutation,
} from '../../../advertising/index.js';

vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));
vi.mock('../../queries/useAdminListingDetailQuery.js', () => ({
  useAdminListingDetailQuery: vi.fn(),
}));
vi.mock('../../queries/useAdminListingsQuery.js', () => ({
  useAdminListingsQuery: vi.fn(),
}));

vi.mock('../../../search/index.js', async () => {
  const actual = await vi.importActual('../../../search/index.js');
  return { ...actual, useCategoriesQuery: vi.fn() };
});

vi.mock('../../../advertising/index.js', async () => {
  const actual = await vi.importActual('../../../advertising/index.js');
  return {
    ...actual,
    usePlacementCatalogQuery: vi.fn(),
    useAdvertisementsQuery: vi.fn(),
    useCreateAdvertisementMutation: vi.fn(),
    useMarkAdvertisementPaidMutation: vi.fn(),
    useApproveAdvertisementMutation: vi.fn(),
    useRejectAdvertisementMutation: vi.fn(),
    useCancelAdvertisementMutation: vi.fn(),
    usePauseAdvertisementMutation: vi.fn(),
    useResumeAdvertisementMutation: vi.fn(),
    useExtendAdvertisementMutation: vi.fn(),
  };
});

const NOOP_MUTATION = {
  mutateAsync: vi.fn().mockResolvedValue({}),
  isPending: false,
};
const EMPTY_LIST_QUERY = {
  data: { pages: [{ results: [], meta: {} }] },
  isPending: false,
  isError: false,
  hasNextPage: false,
  isFetchingNextPage: false,
  fetchNextPage: vi.fn(),
  refetch: vi.fn(),
};

const CATALOG = [
  {
    code: 'HOMEPAGE_SECTION',
    maxConcurrentSlots: 6,
    products: [
      {
        id: 5,
        name: 'HOMEPAGE_SECTION - 7 days',
        duration_days: 7,
        price_amount: '30000.00',
        currency_code: 'AMD',
      },
      {
        id: 8,
        name: 'HOMEPAGE_SECTION - Custom Period',
        duration_days: null,
        price_amount: '30000.00',
        currency_code: 'AMD',
      },
    ],
  },
  {
    code: 'CATEGORY_TOP',
    maxConcurrentSlots: 3,
    products: [
      {
        id: 9,
        name: 'CATEGORY_TOP - 7 days',
        duration_days: 7,
        price_amount: '20000.00',
        currency_code: 'AMD',
      },
    ],
  },
];

const HOME_AD = {
  id: 1,
  listing_id: 86,
  listing_title: 'Republic Square Hotel',
  partner_id: 4,
  partner_display_name: 'Ararat Hotels',
  display_priority: 0,
  placement_code: 'HOMEPAGE_SECTION',
  status_code: 'ACTIVE',
  start_date: '2027-07-01',
  end_date: '2027-07-08',
  payment_marked_paid_at: '2027-07-01T00:00:00Z',
};

const AWAITING_PAYMENT_AD = {
  id: 2,
  listing_id: 90,
  listing_title: 'Sevan Boat Tour',
  partner_id: 5,
  partner_display_name: 'Sevan Tours',
  display_priority: 0,
  placement_code: 'CATEGORY_TOP',
  status_code: 'AWAITING_OFFLINE_PAYMENT',
  start_date: '2027-08-01',
  end_date: '2027-08-08',
  payment_marked_paid_at: null,
};

function renderPage(initialEntries = ['/hy/admin/promotions']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route
              path="/:locale/admin/promotions"
              element={<AdminPromotionsPageContent />}
            />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

const promotions = (...results) => ({
  ...EMPTY_LIST_QUERY,
  data: { pages: [{ results, meta: {} }] },
});
const HOTEL = {
  id: 86,
  category_ids: [7],
  translations: [{ language_code: 'hy', title: 'Republic Square Hotel' }],
};
const LISTING_ROW = {
  id: 86,
  title: 'Republic Square Hotel',
  partner_display_name: 'Ararat Hotels',
  status: 'PUBLISHED',
};
const SUBMIT = 'Ստեղծել առաջխաղացում';

/** Opens the dialog and finds the listing by name. */
async function openCreateDialog(user) {
  await user.click(
    screen.getByRole('button', { name: 'Առաջխաղացնել հայտարարություն' }),
  );
  const dialog = screen.getByRole('dialog');
  const listing = within(dialog).queryByRole('radio', { name: /Republic/ });
  if (listing) await user.click(listing);
  return dialog;
}

async function choose(user, dialog, field, option) {
  await user.click(within(dialog).getByRole('combobox', { name: field }));
  await user.click(within(dialog).getByRole('option', { name: option }));
}

const submit = (user, dialog) =>
  user.click(within(dialog).getByRole('button', { name: SUBMIT }));

describe('AdminPromotionsPageContent (Sprint E — Promotion Engine)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({
      permissions: ['listing.moderate', 'partner.verify'],
    });
    useAdminListingDetailQuery.mockImplementation((id) => ({
      data: id === HOTEL.id ? HOTEL : undefined,
    }));
    useAdminListingsQuery.mockReturnValue(promotions(LISTING_ROW));
    useCategoriesQuery.mockReturnValue({
      data: [
        { id: 7, name: 'Hotels' },
        { id: 8, name: 'Car Rentals' },
      ],
      isPending: false,
    });
    usePlacementCatalogQuery.mockReturnValue({
      data: CATALOG,
      isPending: false,
    });
    useAdvertisementsQuery.mockReturnValue(EMPTY_LIST_QUERY);
    useCreateAdvertisementMutation.mockReturnValue(NOOP_MUTATION);
    useMarkAdvertisementPaidMutation.mockReturnValue(NOOP_MUTATION);
    useApproveAdvertisementMutation.mockReturnValue(NOOP_MUTATION);
    useRejectAdvertisementMutation.mockReturnValue(NOOP_MUTATION);
    useCancelAdvertisementMutation.mockReturnValue(NOOP_MUTATION);
    usePauseAdvertisementMutation.mockReturnValue(NOOP_MUTATION);
    useResumeAdvertisementMutation.mockReturnValue(NOOP_MUTATION);
    useExtendAdvertisementMutation.mockReturnValue(NOOP_MUTATION);
  });

  describe('the list', () => {
    test('shows the empty state when there are no promotions', () => {
      renderPage();
      expect(screen.getByText('Առաջխաղացումներ դեռ չկան')).toBeInTheDocument();
    });

    test('names the listing and the company, each linked to its page', () => {
      useAdvertisementsQuery.mockReturnValue(promotions(HOME_AD));
      renderPage();
      expect(
        screen.getByRole('link', { name: 'Republic Square Hotel' }),
      ).toHaveAttribute('href', '/hy/admin/listings/86');
      expect(
        screen.getByRole('link', { name: 'Ararat Hotels' }),
      ).toHaveAttribute('href', '/hy/admin/partners/4');
    });

    test('takes every filter from the address', () => {
      renderPage([
        '/hy/admin/promotions?listingId=86&placement=CATEGORY_TOP&status=PAUSED&keyword=hotel&sort=oldest',
      ]);
      expect(useAdvertisementsQuery).toHaveBeenLastCalledWith({
        listingId: 86,
        placementCode: 'CATEGORY_TOP',
        statusCode: 'PAUSED',
        keyword: 'hotel',
        sort: 'oldest',
      });
      expect(
        screen.getByText(
          'Մեկ հայտարարության առաջխաղացումները՝ Republic Square Hotel',
        ),
      ).toBeInTheDocument();
    });
  });

  describe('actions follow the status', () => {
    const names = () =>
      within(screen.getByRole('table'))
        .getAllByRole('button')
        .map((button) => button.textContent);

    test.each([
      ['REQUEST_SUBMITTED', ['Մերժել', 'Երկարացնել']],
      [
        'AWAITING_OFFLINE_PAYMENT',
        ['Նշել որպես վճարված', 'Երկարացնել', 'Ավարտել'],
      ],
      ['PAID_MANUAL', ['Հաստատել', 'Երկարացնել', 'Ավարտել']],
      ['ACTIVE', ['Կասեցնել', 'Երկարացնել', 'Ավարտել']],
      ['PAUSED', ['Վերսկսել', 'Երկարացնել', 'Ավարտել']],
    ])('%s', (status, expected) => {
      useAdvertisementsQuery.mockReturnValue(
        promotions({ ...HOME_AD, status_code: status }),
      );
      renderPage();
      expect(names()).toEqual(expected);
    });

    test.each(['EXPIRED', 'REJECTED', 'CANCELLED'])(
      '%s offers nothing',
      (status) => {
        useAdvertisementsQuery.mockReturnValue(
          promotions({ ...HOME_AD, status_code: status }),
        );
        renderPage();
        expect(
          within(screen.getByRole('table')).queryByRole('button'),
        ).toBeNull();
      },
    );

    test('marking as paid asks first', async () => {
      const mutateAsync = vi.fn().mockResolvedValue({});
      useMarkAdvertisementPaidMutation.mockReturnValue({ mutateAsync });
      useAdvertisementsQuery.mockReturnValue(promotions(AWAITING_PAYMENT_AD));
      const user = userEvent.setup();
      renderPage();

      await user.click(
        screen.getByRole('button', { name: 'Նշել որպես վճարված' }),
      );
      expect(mutateAsync).not.toHaveBeenCalled();
      await user.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Նշել որպես վճարված',
        }),
      );
      await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ id: 2 }));
    });

    test('pausing is reversible and runs at once', async () => {
      const mutateAsync = vi.fn().mockResolvedValue({});
      usePauseAdvertisementMutation.mockReturnValue({ mutateAsync });
      useAdvertisementsQuery.mockReturnValue(promotions(HOME_AD));
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByRole('button', { name: 'Կասեցնել' }));
      expect(mutateAsync).toHaveBeenCalledWith({ id: HOME_AD.id });
    });

    // A Russian date ends with a full stop of its own: "20 нояб. 2026 г."
    test('the last day is told in Russian without a doubled full stop', () => {
      const date = createDateFormatter('ru', {
        dateStyle: 'medium',
        timeZone: 'UTC',
      }).format(new Date('2026-11-20'));
      const sentence = ru.admin.promotions.actions.extendCurrentEnd.replace(
        '{{date}}',
        date,
      );

      expect(sentence).toMatch(/2026 г\.$/);
    });

    test('extending asks for a later last day and explains a clash', async () => {
      useExtendAdvertisementMutation.mockReturnValue({
        mutateAsync: vi
          .fn()
          .mockRejectedValue({ status: 409, code: 'PROMOTION_PERIOD_OVERLAP' }),
      });
      useAdvertisementsQuery.mockReturnValue(promotions(HOME_AD));
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByRole('button', { name: 'Երկարացնել' }));
      const dialog = screen.getByRole('dialog');
      const confirm = within(dialog).getByRole('button', {
        name: 'Երկարացնել',
      });
      expect(confirm).toBeDisabled();

      await user.click(within(dialog).getByLabelText('Նոր ավարտի ամսաթիվ'));
      const [firstFreeDay] = within(dialog)
        .getAllByRole('gridcell')
        .filter((cell) => !cell.disabled && cell.textContent !== '');
      await user.click(firstFreeDay);
      await user.click(confirm);
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        /արդեն առաջխաղացում ունի/,
      );
    });
  });

  describe('a new promotion', () => {
    let mutateAsync;
    beforeEach(() => {
      mutateAsync = vi.fn().mockResolvedValue({});
      useCreateAdvertisementMutation.mockReturnValue({ mutateAsync });
    });

    test('needs a listing and a price; in a category, also one of its own categories', async () => {
      const user = userEvent.setup();
      renderPage();
      const dialog = await openCreateDialog(user);
      const button = within(dialog).getByRole('button', { name: SUBMIT });
      expect(button).toBeDisabled();

      await choose(user, dialog, 'Տեղաբաշխում', 'Կատեգորիա');
      await choose(user, dialog, 'Տևողություն / գին', /^7 օր/);
      expect(button).toBeDisabled();

      await user.click(
        within(dialog).getByRole('combobox', { name: 'Կատեգորիա' }),
      );
      expect(
        within(dialog).queryByRole('option', { name: 'Car Rentals' }),
      ).toBeNull();
      await user.click(within(dialog).getByRole('option', { name: 'Hotels' }));
      expect(button).toBeEnabled();
    });

    test('sends the entered fields', async () => {
      const user = userEvent.setup();
      renderPage();
      const dialog = await openCreateDialog(user);
      await choose(user, dialog, 'Տևողություն / գին', /^7 օր/);
      await user.type(within(dialog).getByLabelText(/^Առաջնահերթություն/), '5');
      await submit(user, dialog);

      await waitFor(() =>
        expect(mutateAsync).toHaveBeenCalledWith(
          expect.objectContaining({
            listingId: 86,
            placementCode: 'HOMEPAGE_SECTION',
            productId: 5,
            displayPriority: 5,
            markPaidNow: true,
          }),
        ),
      );
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('a custom period needs its last day', async () => {
      const user = userEvent.setup();
      renderPage();
      const dialog = await openCreateDialog(user);
      await choose(user, dialog, 'Տևողություն / գին', /^Հատուկ ժամկետ/);
      expect(
        within(dialog).getByRole('button', { name: SUBMIT }),
      ).toBeDisabled();
      expect(
        within(dialog).getByLabelText('Ավարտի ամսաթիվ'),
      ).toBeInTheDocument();
    });

    test('on a page about one listing it starts with that listing', async () => {
      const user = userEvent.setup();
      renderPage(['/hy/admin/promotions?listingId=86']);
      const dialog = await openCreateDialog(user);
      expect(within(dialog).queryByRole('radio')).toBeNull();
      expect(
        within(dialog).getByText('Republic Square Hotel'),
      ).toBeInTheDocument();
    });

    async function fillBoth(user) {
      const dialog = await openCreateDialog(user);
      await choose(user, dialog, 'Տեղաբաշխում', /^Երկուսն էլ/);
      await choose(user, dialog, 'Կատեգորիա', 'Hotels');
      await choose(user, dialog, 'Գլխավոր էջի տևողություն / գին', /^7 օր/);
      await choose(user, dialog, 'Կատեգորիայի տևողություն / գին', /^7 օր/);
      await submit(user, dialog);
      return dialog;
    }
    const HOME_REQUEST = expect.objectContaining({
      listingId: 86,
      placementCode: 'HOMEPAGE_SECTION',
      productId: 5,
    });
    const CATEGORY_REQUEST = expect.objectContaining({
      listingId: 86,
      placementCode: 'CATEGORY_TOP',
      categoryId: 7,
      productId: 9,
    });

    test('"Both" makes one promotion on Home and one in the category', async () => {
      const user = userEvent.setup();
      renderPage();
      await fillBoth(user);
      await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(2));
      expect(mutateAsync).toHaveBeenNthCalledWith(1, HOME_REQUEST);
      expect(mutateAsync).toHaveBeenNthCalledWith(2, CATEGORY_REQUEST);
    });

    test('when only the second of the two fails, another try makes only that one', async () => {
      mutateAsync.mockResolvedValueOnce({}).mockRejectedValueOnce({
        status: 409,
        code: 'PROMOTION_PERIOD_OVERLAP',
      });
      const user = userEvent.setup();
      renderPage();
      const dialog = await fillBoth(user);
      expect(
        await within(dialog).findByText(/Գլխավոր էջի առաջխաղացումը ստեղծվեց/),
      ).toBeInTheDocument();

      await submit(user, dialog);
      await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(3));
      expect(mutateAsync).toHaveBeenNthCalledWith(3, CATEGORY_REQUEST);
    });
  });
});
