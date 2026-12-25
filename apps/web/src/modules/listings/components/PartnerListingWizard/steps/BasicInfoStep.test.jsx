import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import PropTypes from 'prop-types';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ToastProvider from '../../../../../providers/ToastProvider.jsx';
import ApiError from '../../../../../api/ApiError.js';
import BasicInfoStep from './BasicInfoStep.jsx';
import { useCreateListingMutation } from '../../../mutations/useCreateListingMutation.js';
import { useUpdateListingMutation } from '../../../mutations/useUpdateListingMutation.js';

vi.mock('../../../mutations/useCreateListingMutation.js', () => ({
  useCreateListingMutation: vi.fn(),
}));
vi.mock('../../../mutations/useUpdateListingMutation.js', () => ({
  useUpdateListingMutation: vi.fn(),
}));

const PARTNERSHIPS = [
  {
    partner_id: 1,
    slug: 'yerevan-boutique-hospitality',
    display_name: 'Yerevan Boutique Hospitality',
  },
];

// A real Wizard lifts `authoringLocale` (see `useListingWizardState.js`)
// — this harness mirrors that instead of hardcoding a fixed prop, so
// these tests exercise the actual controlled-locale contract, not a
// stand-in that could drift from it.
function Harness({
  startLocale = 'en',
  partnerships = PARTNERSHIPS,
  defaultPartnerId = null,
  listingId = null,
  categoryId = null,
  initialTranslations = [],
  onCreated = vi.fn(),
  onNext = vi.fn(),
}) {
  const [authoringLocale, setAuthoringLocale] = useState(startLocale);
  return (
    <BasicInfoStep
      partnerships={partnerships}
      defaultPartnerId={defaultPartnerId}
      listingId={listingId}
      categoryId={categoryId}
      initialTranslations={initialTranslations}
      onCreated={onCreated}
      onNext={onNext}
      authoringLocale={authoringLocale}
      onAuthoringLocaleChange={setAuthoringLocale}
    />
  );
}

Harness.propTypes = {
  startLocale: PropTypes.string,
  // eslint-disable-next-line react/forbid-prop-types -- test harness passthrough
  partnerships: PropTypes.array,
  defaultPartnerId: PropTypes.number,
  listingId: PropTypes.number,
  categoryId: PropTypes.number,
  // eslint-disable-next-line react/forbid-prop-types -- test harness passthrough
  initialTranslations: PropTypes.array,
  onCreated: PropTypes.func,
  onNext: PropTypes.func,
};

function renderStep({
  startLocale = 'en',
  partnerships = PARTNERSHIPS,
  defaultPartnerId = null,
  listingId = null,
  categoryId = null,
  initialTranslations = [],
  onCreated = vi.fn(),
  onNext = vi.fn(),
} = {}) {
  return render(
    <MemoryRouter initialEntries={['/en/partner/listings/new']}>
      <ToastProvider>
        <Routes>
          <Route
            path="/:locale/partner/listings/new"
            element={
              <Harness
                startLocale={startLocale}
                partnerships={partnerships}
                defaultPartnerId={defaultPartnerId}
                listingId={listingId}
                categoryId={categoryId}
                initialTranslations={initialTranslations}
                onCreated={onCreated}
                onNext={onNext}
              />
            }
          />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('BasicInfoStep (PartnerListingWizard)', () => {
  let createMutateAsync;
  let updateMutateAsync;

  beforeEach(() => {
    createMutateAsync = vi.fn().mockResolvedValue({ data: { id: 42 } });
    updateMutateAsync = vi.fn().mockResolvedValue({ data: { id: 7 } });
    useCreateListingMutation.mockReturnValue({
      mutateAsync: createMutateAsync,
      isPending: false,
      error: null,
    });
    useUpdateListingMutation.mockReturnValue({
      mutateAsync: updateMutateAsync,
      isPending: false,
      error: null,
    });
  });

  // Step L1: the "Listing type" Select is gone entirely — the category
  // picked on the previous wizard step already determines it
  // server-side, so this step never renders it regardless of partner
  // count.
  test('shows the partner select only when the partner has more than one partnership', () => {
    renderStep({
      partnerships: [
        ...PARTNERSHIPS,
        {
          partner_id: 2,
          slug: 'second-partner',
          display_name: 'Second Partner',
        },
      ],
    });
    expect(screen.getByText('Գործընկեր կազմակերպություն')).toBeInTheDocument();
    expect(screen.queryByText('Հայտարարության տեսակ')).not.toBeInTheDocument();
  });

  test('hides the partner select when the partner has exactly one partnership', () => {
    renderStep({});
    expect(
      screen.queryByText('Գործընկեր կազմակերպություն'),
    ).not.toBeInTheDocument();
  });

  // Step L2.
  describe('field guidance', () => {
    test('title has a visible example placeholder, helper text, and a live character count', async () => {
      const user = userEvent.setup();
      renderStep({});

      const title = screen.getByLabelText(/^Վերնագիր/);
      expect(title).toHaveAttribute(
        'placeholder',
        'Հարմարավետ ստուդիո Հանրապետության հրապարակի մոտ',
      );
      expect(
        screen.getByText(
          'Սա առաջինն է, ինչ տեսնում են հյուրերը․ եղեք հակիրճ և կոնկրետ։',
        ),
      ).toBeInTheDocument();
      expect(screen.getByText('0/255')).toBeInTheDocument();

      await user.type(title, 'A');
      expect(screen.getByText('1/255')).toBeInTheDocument();
    });

    test('summary has an example placeholder and helper text', () => {
      renderStep({});
      const summary = screen.getByLabelText('Կարճ նկարագրություն');
      expect(summary).toHaveAttribute(
        'placeholder',
        'Հանգիստ մեկ ննջասենյականոց բնակարան քաղաքի կենտրոնում',
      );
      expect(
        screen.getByText(
          'Մեկ նախադասությամբ ակնարկ, որը ցուցադրվում է որոնման արդյունքներում։',
        ),
      ).toBeInTheDocument();
      expect(screen.getByText('0/500')).toBeInTheDocument();
    });

    test('description has helper text explaining what to write', () => {
      renderStep({});
      expect(screen.getByLabelText('Նկարագրություն')).toBeInTheDocument();
      expect(
        screen.getByText(
          'Նկարագրեք, թե ինչն է առանձնացնում այս հայտարարությունը՝ տարածքը, հարմարությունները և մոտակայքը։',
        ),
      ).toBeInTheDocument();
      expect(screen.getByText('0/20000')).toBeInTheDocument();
    });
  });

  test('submitting with no listing yet calls createListing with translations + categoryIds for the active locale, then onCreated', async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    const onNext = vi.fn();
    renderStep({ categoryId: 3, onCreated, onNext });

    await user.type(
      screen.getByLabelText(/Վերնագիր/),
      'Boutique Yerevan Hotel',
    );
    await user.click(screen.getByRole('button', { name: 'Շարունակել' }));

    await waitFor(() => expect(createMutateAsync).toHaveBeenCalled());
    expect(createMutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        partnerId: 1,
        categoryIds: [3],
        translations: [
          // authoringLocale defaults to 'en' (the platform content
          // default), languageId 1 per LANGUAGE_ID_BY_LOCALE — not the
          // route's ':locale' (this harness renders at /en, so it isn't
          // distinguishing evidence on its own; the dedicated
          // "authoringLocale, not UI locale" test below is).
          expect.objectContaining({
            languageId: 1,
            title: 'Boutique Yerevan Hotel',
          }),
        ],
      }),
    );
    expect(onCreated).toHaveBeenCalledWith(42);
    expect(onNext).not.toHaveBeenCalled();
    // Step L1: never sends a `listingType` — the backend derives it from
    // `categoryIds` alone.
    expect(createMutateAsync.mock.calls[0][0]).not.toHaveProperty(
      'listingType',
    );
  });

  describe('target company (Phase 1.5, multi-company)', () => {
    const TWO_COMPANIES = [
      ...PARTNERSHIPS,
      { partner_id: 2, slug: 'second-partner', display_name: 'Second Partner' },
    ];

    test('a new listing is created for the workspace active company, not the first one', async () => {
      const user = userEvent.setup();
      renderStep({
        categoryId: 3,
        partnerships: TWO_COMPANIES,
        defaultPartnerId: 2,
      });

      await user.type(screen.getByLabelText(/Վերնագիր/), 'Second company stay');
      await user.click(screen.getByRole('button', { name: 'Շարունակել' }));

      await waitFor(() => expect(createMutateAsync).toHaveBeenCalled());
      expect(createMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ partnerId: 2 }),
      );
    });

    test('an active company the user cannot create listings for is never used as the target', async () => {
      const user = userEvent.setup();
      renderStep({
        categoryId: 3,
        partnerships: TWO_COMPANIES,
        defaultPartnerId: 9,
      });

      await user.type(screen.getByLabelText(/Վերնագիր/), 'Fallback stay');
      await user.click(screen.getByRole('button', { name: 'Շարունակել' }));

      await waitFor(() => expect(createMutateAsync).toHaveBeenCalled());
      expect(createMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ partnerId: 1 }),
      );
    });
  });

  test('once a listing exists, only translations are editable; Continue saves the active locale and advances', async () => {
    const user = userEvent.setup();
    const onNext = vi.fn();
    renderStep({
      listingId: 7,
      initialTranslations: [{ language_code: 'en', title: 'Existing title' }],
      onNext,
    });

    expect(screen.getByLabelText(/Վերնագիր/)).toHaveValue('Existing title');

    await user.click(screen.getByRole('button', { name: 'Շարունակել' }));

    await waitFor(() => expect(updateMutateAsync).toHaveBeenCalled());
    expect(updateMutateAsync).toHaveBeenCalledWith({
      id: 7,
      payload: {
        translations: [
          expect.objectContaining({ languageId: 1, title: 'Existing title' }),
        ],
      },
    });
    expect(onNext).toHaveBeenCalled();
  });

  test('a missing title in the active locale blocks submission with a validation error', async () => {
    const user = userEvent.setup();
    renderStep({});
    await user.click(screen.getByRole('button', { name: 'Շարունակել' }));
    const errors = await screen.findAllByText('Այս դաշտը պարտադիր է։');
    expect(errors.length).toBeGreaterThan(0);
    expect(createMutateAsync).not.toHaveBeenCalled();
  });

  // Step L6: the required-title error used to stay until the next submit.
  test('the required-title error clears as soon as the title has content', async () => {
    const user = userEvent.setup();
    renderStep({});
    await user.click(screen.getByRole('button', { name: 'Շարունակել' }));
    const title = screen.getByLabelText(/^Վերնագիր/);
    expect(title).toHaveAttribute('aria-invalid', 'true');

    await user.type(title, '   ');
    expect(title).toHaveAttribute('aria-invalid', 'true');

    await user.type(title, 'Արարատ');
    expect(title).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText('Այս դաշտը պարտադիր է։')).not.toBeInTheDocument();
  });

  // 2026 Partner Workspace redesign (Sprint 3) — the core new guarantee.
  describe('multilingual authoring', () => {
    test('each locale loads only its own persisted translation, never another locale as a fallback', () => {
      renderStep({
        listingId: 7,
        startLocale: 'hy',
        initialTranslations: [{ language_code: 'en', title: 'English title' }],
      });
      // hy has no persisted row — the editor must show genuinely empty,
      // not the English title standing in for it.
      expect(screen.getByLabelText(/Վերնագիր/)).toHaveValue('');
    });

    test('switching authoring locale preserves an unsaved edit — typing in en, switching to hy and back does not lose it', async () => {
      const user = userEvent.setup();
      renderStep({ listingId: 7, initialTranslations: [] });

      await user.type(screen.getByLabelText(/Վերնագիր/), 'Draft in English');
      await user.click(screen.getByRole('tab', { name: /Հայերեն/ }));
      expect(screen.getByLabelText(/Վերնագիր/)).toHaveValue('');

      await user.click(screen.getByRole('tab', { name: /English/ }));
      expect(screen.getByLabelText(/Վերնագիր/)).toHaveValue('Draft in English');
    });

    // Sprint L — reproduces and closes a real data-loss bug: `POST
    // /listings` only ever persists ONE translation (the locale active
    // at the moment Continue is clicked), so a partner who typed into
    // more than one locale before the listing existed used to have
    // every OTHER locale's draft silently discarded the instant the
    // wizard advanced past this step and it unmounted.
    test('creating the listing while multiple locale drafts are unsaved persists every one of them, not just the active locale', async () => {
      const user = userEvent.setup();
      const onCreated = vi.fn();
      renderStep({ onCreated, categoryId: 3 });

      // startLocale defaults to 'en' — type the English draft first.
      await user.type(
        screen.getByLabelText(/Վերնագիր/),
        'Boutique Yerevan Hotel',
      );
      // Switch to Armenian and type a second draft before ever submitting.
      await user.click(screen.getByRole('tab', { name: /Հայերեն/ }));
      await user.type(
        screen.getByLabelText(/Վերնագիր/),
        'Բուտիկ հյուրանոց Երևանում',
      );
      // Switch back to English, the locale active at submit time.
      await user.click(screen.getByRole('tab', { name: /English/ }));

      await user.click(screen.getByRole('button', { name: 'Շարունակել' }));

      await waitFor(() => expect(createMutateAsync).toHaveBeenCalled());
      expect(createMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          translations: [
            expect.objectContaining({
              languageId: 1,
              title: 'Boutique Yerevan Hotel',
            }),
          ],
        }),
      );

      // The Armenian draft — never sent by createListing — must be
      // saved separately against the newly created listing's real id.
      await waitFor(() => expect(updateMutateAsync).toHaveBeenCalled());
      expect(updateMutateAsync).toHaveBeenCalledWith({
        id: 42,
        payload: {
          translations: [
            expect.objectContaining({
              languageId: 2,
              title: 'Բուտիկ հյուրանոց Երևանում',
            }),
          ],
        },
      });
      expect(onCreated).toHaveBeenCalledWith(42);
    });

    test('creating the listing with only one locale filled in never calls the extra-locale save', async () => {
      const user = userEvent.setup();
      renderStep({ categoryId: 3 });

      await user.type(
        screen.getByLabelText(/Վերնագիր/),
        'Boutique Yerevan Hotel',
      );
      await user.click(screen.getByRole('button', { name: 'Շարունակել' }));

      await waitFor(() => expect(createMutateAsync).toHaveBeenCalled());
      expect(updateMutateAsync).not.toHaveBeenCalled();
    });

    test('the standalone "Save translation" button saves only the active locale, without advancing the step', async () => {
      const user = userEvent.setup();
      const onNext = vi.fn();
      renderStep({
        listingId: 7,
        startLocale: 'hy',
        initialTranslations: [],
        onNext,
      });

      await user.type(screen.getByLabelText(/Վերնագիր/), 'Հայկական վերնագիր');
      await user.click(
        screen.getByRole('button', {
          name: /Պահպանել Հայերեն թարգմանությունը/,
        }),
      );

      await waitFor(() => expect(updateMutateAsync).toHaveBeenCalled());
      expect(updateMutateAsync).toHaveBeenCalledWith({
        id: 7,
        payload: {
          translations: [
            expect.objectContaining({
              languageId: 2,
              title: 'Հայկական վերնագիր',
            }),
          ],
        },
      });
      expect(onNext).not.toHaveBeenCalled();
    });

    test('the standalone save button is hidden before a listing exists', () => {
      renderStep({});
      expect(
        screen.queryByRole('button', { name: /թարգմանությունը$/ }),
      ).not.toBeInTheDocument();
    });

    test('the locale tabs show a completion mark only for locales with a real title', () => {
      renderStep({
        listingId: 7,
        initialTranslations: [{ language_code: 'en', title: 'English title' }],
      });
      expect(
        screen.getByRole('tab', { name: /English ✓/ }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('tab', { name: /Հայերեն ·/ }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('tab', { name: /Русский ·/ }),
      ).toBeInTheDocument();
    });
  });
  // Step L5 (brief §8, §26): a server rejection of the saved translation
  // lands on the exact field it names, for the locale that was saved.
  describe('server field errors (Step L5)', () => {
    const TITLE_TOO_LONG = new ApiError({
      code: 'VALIDATION_FAILED',
      status: 422,
      message: 'One or more fields are invalid.',
      details: [
        {
          field: 'body.translations.0.title',
          issue: 'too_big',
          maximum: 255,
          type: 'string',
        },
      ],
    });

    beforeEach(() => {
      updateMutateAsync.mockRejectedValue(TITLE_TOO_LONG);
      useUpdateListingMutation.mockReturnValue({
        mutateAsync: updateMutateAsync,
        isPending: false,
        error: TITLE_TOO_LONG,
      });
    });

    test('the title input mirrors the 255-character backend cap', () => {
      renderStep({ listingId: 7 });
      expect(screen.getByLabelText(/^Վերնագիր/)).toHaveAttribute(
        'maxLength',
        '255',
      );
    });

    test('after saving, the error is on the title field (aria-invalid) and clears once edited — no English, no console rejection', async () => {
      const user = userEvent.setup();
      const onNext = vi.fn();
      renderStep({
        listingId: 7,
        onNext,
        initialTranslations: [{ language_code: 'en', title: 'Hotel' }],
      });

      await user.click(screen.getByRole('button', { name: 'Շարունակել' }));

      const title = screen.getByLabelText(/^Վերնագիր/);
      expect(title).toHaveAttribute('aria-invalid', 'true');
      expect(
        screen.getByText('Օգտագործեք առավելագույնը 255 նիշ։'),
      ).toBeInTheDocument();
      // The summary and the field's own message are both alerts.
      screen.getAllByRole('alert').forEach((alert) => {
        expect(alert).not.toHaveTextContent('One or more fields are invalid.');
      });
      expect(onNext).not.toHaveBeenCalled();

      await user.type(title, 'x');
      expect(
        screen.queryByText('Օգտագործեք առավելագույնը 255 նիշ։'),
      ).not.toBeInTheDocument();
    });

    test('after switching to another locale tab, the error moves to the labelled summary instead of the other language field', async () => {
      const user = userEvent.setup();
      renderStep({
        listingId: 7,
        initialTranslations: [{ language_code: 'en', title: 'Hotel' }],
      });
      await user.click(screen.getByRole('button', { name: 'Շարունակել' }));
      await user.click(screen.getByRole('tab', { name: /Հայերեն/ }));

      expect(screen.getByLabelText(/^Վերնագիր/)).not.toHaveAttribute(
        'aria-invalid',
        'true',
      );
      expect(
        within(screen.getByRole('alert')).getByRole('listitem'),
      ).toHaveTextContent('Վերնագիր: Օգտագործեք առավելագույնը 255 նիշ։');
    });
  });
});
