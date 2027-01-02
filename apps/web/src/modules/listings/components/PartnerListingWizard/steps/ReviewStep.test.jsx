import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from 'i18next';
import ApiError from '../../../../../api/ApiError.js';
import ReviewStep from './ReviewStep.jsx';
import { useListingSubmission } from '../../../hooks/useListingSubmission.js';
import { useDestinationsQuery } from '../../../../search/index.js';
import { PUBLICATION_PERIOD_DAYS_OPTIONS } from '../../../constants/publicationPeriod.js';
import { WIZARD_STEPS } from '../wizardSteps.js';

vi.mock('../../../hooks/useListingSubmission.js', async (importOriginal) => ({
  ...(await importOriginal()),
  useListingSubmission: vi.fn(),
}));
vi.mock('../../../../search/index.js', () => ({
  useDestinationsQuery: vi.fn(),
}));

vi.mock('../../../../ai/index.js', () => ({
  PartnerAiToolsPanel: () => null,
  AskAiButton: () => null,
}));

vi.mock('../ListingCompletenessWidget.jsx', () => ({
  default: () => null,
}));

const t = (key, options) => i18n.t(key, options);
const SUBMIT_LABEL = () => t('partner.listingWizard.submitForReview');
const PUBLISH_LABEL = () => t('partner.listingWizard.publish');

const LISTING = {
  id: 7,
  slug: 'boutique-yerevan-hotel',
  status: 'DRAFT',
  moderation_status: 'PENDING',
  translations: [{ language_code: 'en', title: 'Boutique Yerevan Hotel' }],
  highlights: [],
  included_items: [],
  faqs: [],
  itinerary_steps: [],
  location: { latitude: 40.18, longitude: 44.5 },
  media: [{ id: 1 }, { id: 2 }],
  amenity_ids: [1, 2, 3],
  pricing: { amount: 150, currency: 'AMD', pricing_model: 'PER_NIGHT' },
};

const READINESS = {
  isLoaded: true,
  isReady: true,
  requiresPublicationPeriod: true,
  issues: [],
  issuesByStepId: {},
  recommendations: [],
  sections: [],
  percentComplete: 100,
  requiredTotal: 9,
  requiredPassed: 9,
};

function readinessRefusal(details) {
  return new ApiError({
    code: 'VALIDATION_FAILED',
    status: 422,
    message: 'Listing is not ready to publish.',
    details,
  });
}

// `publicationPeriodDays`/`onPublicationPeriodDaysChange` are lifted
// state owned by `useListingWizardState` (Step B3); `readiness` is the
// wizard's one `usePublishReadiness` read (Phase A1).
function renderReviewStep(overrides = {}) {
  const props = {
    listing: LISTING,
    readiness: READINESS,
    publicationPeriodDays: 90,
    onPublicationPeriodDaysChange: vi.fn(),
    onSubmitted: vi.fn(),
    onFixIssue: vi.fn(),
    onOpenStep: vi.fn(),
    ...overrides,
  };
  const utils = render(
    <MemoryRouter initialEntries={['/hy/partner/listings/new?step=review']}>
      <Routes>
        <Route
          path="/:locale/partner/listings/new"
          element={
            <ReviewStep
              listing={props.listing}
              readiness={props.readiness}
              steps={WIZARD_STEPS}
              publicationPeriodDays={props.publicationPeriodDays}
              onPublicationPeriodDaysChange={
                props.onPublicationPeriodDaysChange
              }
              onFixIssue={props.onFixIssue}
              onOpenStep={props.onOpenStep}
              onSubmitted={props.onSubmitted}
            />
          }
        />
      </Routes>
    </MemoryRouter>,
  );
  return { ...utils, props };
}

describe('ReviewStep (PartnerListingWizard)', () => {
  let mutateAsync;

  function mockSubmission({
    mode = 'submit',
    error = null,
    isPending = false,
    isSaving = false,
  } = {}) {
    useListingSubmission.mockReturnValue({
      mode,
      isSaving,
      mutation: { mutateAsync, isPending, error },
    });
  }

  beforeEach(() => {
    mutateAsync = vi.fn().mockResolvedValue({ data: { id: 7 } });
    mockSubmission();
    useDestinationsQuery.mockReturnValue({
      data: [{ id: 9, name: 'Գառնի' }],
    });
  });

  test('renders a read-only summary of the listing', () => {
    renderReviewStep();
    expect(screen.getByText('Boutique Yerevan Hotel')).toBeInTheDocument();
    // No city chosen yet: the pin's coordinates stand in.
    expect(screen.getByText('40.18, 44.5')).toBeInTheDocument();
  });

  test('summarises the location as its street address and city, in the page language', () => {
    renderReviewStep({
      listing: {
        ...LISTING,
        location: {
          city_id: 9,
          city_name: 'Garni',
          address_line: '12 Charents St',
          latitude: 40.1124,
          longitude: 44.7302,
        },
      },
    });
    expect(screen.getByText('12 Charents St, Գառնի')).toBeInTheDocument();
    expect(screen.queryByText('40.1124, 44.7302')).not.toBeInTheDocument();
  });

  test('renders the pricing model as its translated label, not the raw code', () => {
    renderReviewStep();
    expect(screen.getByText('150 AMD (Գիշերվա համար)')).toBeInTheDocument();
    expect(screen.queryByText(/PER_NIGHT/)).not.toBeInTheDocument();
  });

  test('renders "not set" placeholders when location/pricing are absent', () => {
    renderReviewStep({
      listing: { ...LISTING, location: null, pricing: null },
    });
    expect(screen.getAllByText('Նշված չէ')).toHaveLength(2);
  });

  describe('action semantics (Phase A1)', () => {
    test('a partner submits for review — the button never says Publish', async () => {
      const user = userEvent.setup();
      const { props } = renderReviewStep();

      expect(
        screen.queryByRole('button', { name: PUBLISH_LABEL() }),
      ).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: SUBMIT_LABEL() }));

      await waitFor(() =>
        expect(mutateAsync).toHaveBeenCalledWith({
          id: 7,
          publicationPeriodDays: 90,
        }),
      );
      expect(props.onSubmitted).toHaveBeenCalledWith('submit');
    });

    test('an admin holding listing.publish publishes', async () => {
      const user = userEvent.setup();
      mockSubmission({ mode: 'publish' });
      const { props } = renderReviewStep();

      await user.click(screen.getByRole('button', { name: PUBLISH_LABEL() }));
      await waitFor(() =>
        expect(props.onSubmitted).toHaveBeenCalledWith('publish'),
      );
    });

    test('success is only ever reported after the server confirms', async () => {
      const user = userEvent.setup();
      let resolve;
      mutateAsync = vi.fn(
        () =>
          new Promise((done) => {
            resolve = done;
          }),
      );
      mockSubmission();
      const { props } = renderReviewStep();

      await user.click(screen.getByRole('button', { name: SUBMIT_LABEL() }));
      expect(props.onSubmitted).not.toHaveBeenCalled();
      resolve({ data: { id: 7 } });
      await waitFor(() => expect(props.onSubmitted).toHaveBeenCalled());
    });

    test('a submission in flight cannot be sent again', async () => {
      const user = userEvent.setup();
      mockSubmission({ isPending: true });
      renderReviewStep();

      await user.click(screen.getByRole('button', { name: SUBMIT_LABEL() }));
      expect(mutateAsync).not.toHaveBeenCalled();
    });

    test('waits while another save is still running, and says so', () => {
      mockSubmission({ isSaving: true });
      renderReviewStep();
      expect(
        screen.getByRole('button', { name: SUBMIT_LABEL() }),
      ).toBeDisabled();
      expect(
        screen.getByText(t('partner.listingWizard.savingBeforeSubmit')),
      ).toBeInTheDocument();
    });

    test('a listing already under review cannot be resubmitted, and needs no period', () => {
      renderReviewStep({
        listing: { ...LISTING, status: 'PENDING_REVIEW' },
      });
      expect(
        screen.getByRole('button', { name: SUBMIT_LABEL() }),
      ).toBeDisabled();
      expect(
        screen.queryByRole('group', { name: 'Հրապարակման ժամկետ' }),
      ).not.toBeInTheDocument();
    });

    test('offers a private preview of the listing in a new tab', () => {
      renderReviewStep();
      const link = screen.getByRole('link', {
        name: new RegExp(t('partner.listingWizard.preview.link')),
      });
      expect(link).toHaveAttribute(
        'href',
        '/hy/listings/boutique-yerevan-hotel',
      );
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    });
  });

  describe('refused submission (error summary)', () => {
    test('lists what the server refused, translated — never its English message or raw paths', () => {
      mockSubmission({
        error: readinessRefusal([
          {
            field: 'media',
            issue: 'AT_LEAST_ONE_IMAGE_REQUIRED',
            section: 'media',
          },
          {
            field: 'attributeValues.total_rooms',
            issue: 'REQUIRED_ATTRIBUTE_MISSING',
            section: 'attributes',
          },
        ]),
      });
      renderReviewStep();

      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent(
        t('partner.listingWizard.errorSummary.title'),
      );
      expect(alert).toHaveTextContent(
        t('apiErrors.issues.AT_LEAST_ONE_IMAGE_REQUIRED'),
      );
      expect(alert).toHaveTextContent(
        `${t('partner.listingWizard.attributes.total_rooms')}: ${t('apiErrors.issues.REQUIRED_ATTRIBUTE_MISSING')}`,
      );
      expect(alert).not.toHaveTextContent('Listing is not ready to publish.');
      expect(alert).not.toHaveTextContent('attributeValues');
    });

    test('an admin publish refusal is worded as a publish refusal', () => {
      mockSubmission({
        mode: 'publish',
        error: readinessRefusal([
          {
            field: 'media',
            issue: 'AT_LEAST_ONE_IMAGE_REQUIRED',
            section: 'media',
          },
        ]),
      });
      renderReviewStep();
      expect(screen.getByRole('alert')).toHaveTextContent(
        t('partner.listingWizard.errorSummary.publishTitle'),
      );
    });

    test('each refused item has a Fix action — nothing navigates on its own', async () => {
      const user = userEvent.setup();
      mockSubmission({
        error: readinessRefusal([
          {
            field: 'policyValues.check_in_time',
            issue: 'REQUIRED_POLICY_MISSING',
            section: 'policies',
          },
        ]),
      });
      const { props } = renderReviewStep();
      expect(props.onFixIssue).not.toHaveBeenCalled();

      await user.click(
        within(screen.getByRole('alert')).getByRole('button', {
          name: t('partner.listingWizard.readiness.fixIssueLabel', {
            label: t('partner.listingWizard.steps.policies'),
            issue: `${t('partner.listingWizard.policies.check_in_time')}: ${t(
              'apiErrors.issues.REQUIRED_POLICY_MISSING',
            )}`,
          }),
        }),
      );
      expect(props.onFixIssue).toHaveBeenCalledWith(
        expect.objectContaining({
          field: 'policyValues.check_in_time',
          issue: 'REQUIRED_POLICY_MISSING',
        }),
      );
    });

    test('a refused click keeps the partner on Final check and moves focus to the summary', async () => {
      const user = userEvent.setup();
      const error = readinessRefusal([
        {
          field: 'media',
          issue: 'AT_LEAST_ONE_IMAGE_REQUIRED',
          section: 'media',
        },
      ]);
      mutateAsync = vi.fn().mockRejectedValue(error);
      mockSubmission({ error });
      const { props } = renderReviewStep();

      await user.click(screen.getByRole('button', { name: SUBMIT_LABEL() }));
      expect(props.onSubmitted).not.toHaveBeenCalled();
      await waitFor(() =>
        expect(document.activeElement).toBe(
          screen.getByRole('alert').parentElement,
        ),
      );
    });

    test('a non-readiness refusal (already under review) shows its translated reason', () => {
      mockSubmission({
        error: new ApiError({
          code: 'LISTING_UNDER_REVIEW',
          status: 409,
          message:
            'A listing currently under moderation review cannot be edited.',
        }),
      });
      renderReviewStep();
      expect(screen.getByRole('alert')).toHaveTextContent(
        t('apiErrors.codes.LISTING_UNDER_REVIEW'),
      );
    });
  });

  // Listing Lifetime / Renewal, Step B3.
  describe('publication period selector', () => {
    test('is not offered when this submission needs no period (an existing lifecycle)', () => {
      renderReviewStep({
        readiness: { ...READINESS, requiresPublicationPeriod: false },
      });
      expect(
        screen.queryByRole('group', { name: 'Հրապարակման ժամկետ' }),
      ).not.toBeInTheDocument();
    });

    test('renders exactly once, with exactly the 4 approved options and none other', () => {
      renderReviewStep();
      const group = screen.getByRole('group', { name: 'Հրապարակման ժամկետ' });
      expect(
        screen.getAllByRole('group', { name: 'Հրապարակման ժամկետ' }),
      ).toHaveLength(1);
      const buttons = within(group).getAllByRole('button');
      expect(buttons).toHaveLength(PUBLICATION_PERIOD_DAYS_OPTIONS.length);
      expect(PUBLICATION_PERIOD_DAYS_OPTIONS).toEqual([30, 90, 180, 365]);
    });

    test('90 is the selected option by default (a listing entering its first publication cycle)', () => {
      renderReviewStep({ publicationPeriodDays: 90 });
      const group = screen.getByRole('group', { name: 'Հրապարակման ժամկետ' });
      const selected = within(group).getByRole('button', {
        pressed: true,
      });
      expect(selected).toHaveTextContent('90');
    });

    test('selecting 30 days calls onPublicationPeriodDaysChange(30)', async () => {
      const user = userEvent.setup();
      const onPublicationPeriodDaysChange = vi.fn();
      renderReviewStep({ onPublicationPeriodDaysChange });
      const group = screen.getByRole('group', { name: 'Հրապարակման ժամկետ' });

      await user.click(within(group).getByRole('button', { name: /30/ }));
      expect(onPublicationPeriodDaysChange).toHaveBeenCalledWith(30);
    });

    test('selecting 180 days calls onPublicationPeriodDaysChange(180)', async () => {
      const user = userEvent.setup();
      const onPublicationPeriodDaysChange = vi.fn();
      renderReviewStep({ onPublicationPeriodDaysChange });
      const group = screen.getByRole('group', { name: 'Հրապարակման ժամկետ' });

      await user.click(within(group).getByRole('button', { name: /180/ }));
      expect(onPublicationPeriodDaysChange).toHaveBeenCalledWith(180);
    });

    test('selecting 365 days calls onPublicationPeriodDaysChange(365)', async () => {
      const user = userEvent.setup();
      const onPublicationPeriodDaysChange = vi.fn();
      renderReviewStep({ onPublicationPeriodDaysChange });
      const group = screen.getByRole('group', { name: 'Հրապարակման ժամկետ' });

      await user.click(within(group).getByRole('button', { name: /365/ }));
      expect(onPublicationPeriodDaysChange).toHaveBeenCalledWith(365);
    });

    // No custom/free-text input exists anywhere in this section — only
    // the 4 real toggle buttons.
    test('no numeric/text input exists for a custom period', () => {
      renderReviewStep();
      const group = screen.getByRole('group', { name: 'Հրապարակման ժամկետ' });
      expect(within(group).queryByRole('textbox')).not.toBeInTheDocument();
      expect(within(group).queryByRole('spinbutton')).not.toBeInTheDocument();
    });

    // The already-selected chip's own "click again to deselect" behavior
    // (ChipGroup's normal contract for an optional filter) must NOT apply
    // here — exactly one period is always selected.
    test('clicking the already-selected option does not clear the selection', async () => {
      const user = userEvent.setup();
      const onPublicationPeriodDaysChange = vi.fn();
      renderReviewStep({
        publicationPeriodDays: 90,
        onPublicationPeriodDaysChange,
      });
      const group = screen.getByRole('group', { name: 'Հրապարակման ժամկետ' });

      await user.click(within(group).getByRole('button', { name: /90/ }));
      expect(onPublicationPeriodDaysChange).not.toHaveBeenCalled();
    });

    // Native <button role="group"> semantics: keyboard-focusable,
    // aria-pressed reflects selection — real radio-like semantics without
    // a roving-tabindex custom widget.
    test('each option is a real, keyboard-focusable button with aria-pressed reflecting selection', () => {
      renderReviewStep({ publicationPeriodDays: 180 });
      const group = screen.getByRole('group', { name: 'Հրապարակման ժամկետ' });
      const options = within(group).getAllByRole('button');
      options.forEach((option) => {
        expect(option).toHaveAttribute('aria-pressed');
        expect(option.tagName).toBe('BUTTON');
      });
      const selected = options.find(
        (option) => option.getAttribute('aria-pressed') === 'true',
      );
      expect(selected).toHaveTextContent('180');
    });
  });

  test('names the listing in the language of the page', () => {
    renderReviewStep({
      listing: {
        ...LISTING,
        translations: [
          { language_code: 'en', title: 'Boutique Yerevan Hotel' },
          { language_code: 'hy', title: 'Բուտիկ հյուրանոց' },
        ],
      },
    });
    expect(screen.getByText('Բուտիկ հյուրանոց')).toBeInTheDocument();
    expect(screen.queryByText('Boutique Yerevan Hotel')).toBeNull();
  });

  // 2026 Partner Workspace redesign (Sprint 3 closeout).
  describe('translation completeness', () => {
    test('shows a per-locale status distinct from the required-to-publish widget, using real authored data', () => {
      renderReviewStep({
        listing: {
          ...LISTING,
          translations: [
            { language_code: 'en', title: 'Boutique Yerevan Hotel' },
            { language_code: 'hy', title: 'Բուտիկ հյուրանոց' },
          ],
          highlights: [{ language_code: 'en', text: 'Great location' }],
        },
      });
      expect(
        screen.getByText('Թարգմանության ամբողջականություն'),
      ).toBeInTheDocument();
      // en has title + highlights (2/7) => "Մասնակի" (partial); hy has
      // only title (1/7) => also partial; ru has nothing => "Չսկսված".
      expect(screen.getAllByText('Մասնակի')).toHaveLength(2);
      expect(screen.getByText('Չսկսված')).toBeInTheDocument();
    });

    test('a locale missing every translated field never blocks submission', async () => {
      const user = userEvent.setup();
      const { props } = renderReviewStep();
      // Two locales are completely untranslated in the base LISTING
      // fixture — the action must still be enabled and callable.
      await user.click(screen.getByRole('button', { name: SUBMIT_LABEL() }));
      await waitFor(() => expect(props.onSubmitted).toHaveBeenCalled());
    });
  });
});
