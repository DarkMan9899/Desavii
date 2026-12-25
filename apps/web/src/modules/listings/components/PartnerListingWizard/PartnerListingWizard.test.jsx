import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PropTypes from 'prop-types';
import { MemoryRouter, useLocation } from 'react-router-dom';
import i18n from 'i18next';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PartnerListingWizard from './PartnerListingWizard.jsx';
import { useListingQuery } from '../../queries/useListingQuery.js';
import { useListingMetadataQuery } from '../../queries/useListingMetadataQuery.js';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { useListingCompletenessQuery } from '../../queries/useListingCompletenessQuery.js';

vi.mock('../../queries/useListingQuery.js', () => ({
  useListingQuery: vi.fn(),
}));
vi.mock('../../queries/useListingMetadataQuery.js', () => ({
  useListingMetadataQuery: vi.fn(),
}));
vi.mock('../../../../contexts/ToastContext.jsx', () => ({
  useToast: vi.fn(),
}));
// Phase A1: the wizard's one readiness read.
vi.mock('../../queries/useListingCompletenessQuery.js', () => ({
  useListingCompletenessQuery: vi.fn(),
}));

vi.mock('./steps/CategoryStep.jsx', () => ({
  default: () => <div>CategoryStep</div>,
}));
vi.mock('./steps/BasicInfoStep.jsx', () => ({
  default: () => <div>BasicInfoStep</div>,
}));
vi.mock('./steps/LocationStep.jsx', () => ({
  default: () => <div>LocationStep</div>,
}));
// Step L6: like the real steps, these seed their state from
// `initialValues` ONCE on mount — so a test can see exactly which values a
// step was seeded with and how many times it (re)mounted.
const stepMounts = vi.hoisted(() => ({ attributes: 0 }));

vi.mock('./steps/DynamicAttributesStep.jsx', async () => {
  const { useEffect, useState } = await vi.importActual('react');
  return {
    default: function SeededDynamicAttributesStep({ initialValues }) {
      const [seeded] = useState(initialValues);
      useEffect(() => {
        stepMounts.attributes += 1;
      }, []);
      return <div>DynamicAttributesStep {JSON.stringify(seeded)}</div>;
    },
  };
});
vi.mock('./steps/AmenitiesStep.jsx', () => ({
  default: () => <div>AmenitiesStep</div>,
}));
vi.mock('./steps/MediaStep.jsx', () => ({
  // Phase A1: like the real step, its upload control is a readiness target.
  default: () => (
    <div>
      <h2>MediaStep</h2>
      <div data-readiness-field="media">
        <button type="button">Upload photos</button>
      </div>
    </div>
  ),
}));
vi.mock('./steps/BookingStep.jsx', () => ({
  default: () => <div>BookingStep</div>,
}));
vi.mock('./steps/PoliciesStep.jsx', async () => {
  const { useState } = await vi.importActual('react');
  return {
    default: function SeededPoliciesStep({ initialValues }) {
      const [seeded] = useState(initialValues);
      return <div>PoliciesStep {JSON.stringify(seeded)}</div>;
    },
  };
});
vi.mock('./steps/ContentStep.jsx', () => ({
  default: ({ showItinerary }) => (
    <div>{`ContentStep itinerary=${showItinerary}`}</div>
  ),
}));
vi.mock('./steps/ReviewStep.jsx', () => {
  function MockReviewStep({ readiness, onFixIssue, onSubmitted }) {
    return (
      <div>
        ReviewStep
        <button type="button" onClick={() => onFixIssue(readiness.issues[0])}>
          fix first issue
        </button>
        <button type="button" onClick={() => onSubmitted('submit')}>
          submitted
        </button>
      </div>
    );
  }
  MockReviewStep.propTypes = {
    readiness: PropTypes.shape({
      issues: PropTypes.arrayOf(PropTypes.shape({})),
    }).isRequired,
    onFixIssue: PropTypes.func.isRequired,
    onSubmitted: PropTypes.func.isRequired,
  };
  return { default: MockReviewStep };
});

const PARTNERSHIPS = [{ partner_id: 1, display_name: 'Yerevan Boutique' }];

function LocationProbe() {
  const location = useLocation();
  return <span data-testid="location">{location.search}</span>;
}

function renderWizard(initialEntry) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const tree = () => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <PartnerListingWizard partnerships={PARTNERSHIPS} />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>
  );
  const view = render(tree());
  return { ...view, rerenderWizard: () => view.rerender(tree()) };
}

const RESUMED_LISTING = {
  id: 7,
  category_ids: [1],
  translations: [{ title: 'Hotel Ararat' }],
  media: [],
  attribute_values: [{ code: 'star_rating', option_codes: ['4'] }],
  policy_values: [{ code: 'check_in_time', value: '14:00' }],
  amenity_ids: [],
  location: null,
  pricing: null,
  booking_rules: null,
};

const HOTEL_METADATA = {
  attributes: [{ code: 'star_rating', data_type: 'ENUM' }],
  policies: [{ code: 'check_in_time', data_type: 'STRING' }],
};

describe('PartnerListingWizard (orchestrator)', () => {
  beforeEach(() => {
    useListingCompletenessQuery.mockReturnValue({ data: undefined });
    // jsdom has no layout; readiness focus scrolls its target into view.
    Element.prototype.scrollIntoView = vi.fn();
  });

  test('renders CategoryStep by default with no listing yet', () => {
    useListingQuery.mockReturnValue({ data: undefined, isPending: false });
    useListingMetadataQuery.mockReturnValue({ data: undefined });
    useToast.mockReturnValue({ showToast: vi.fn() });

    renderWizard('/hy/partner/listings/new');
    expect(screen.getByText('CategoryStep')).toBeInTheDocument();
  });

  test('renders BasicInfoStep for ?step=basicInfo once a category is already chosen', () => {
    useListingQuery.mockReturnValue({ data: undefined, isPending: false });
    useListingMetadataQuery.mockReturnValue({ data: undefined });
    useToast.mockReturnValue({ showToast: vi.fn() });

    renderWizard('/hy/partner/listings/new?step=basicInfo&categoryId=3');
    expect(screen.getByText('BasicInfoStep')).toBeInTheDocument();
  });

  // Step L1 (brief §7): Basic Information's own creation submit no
  // longer asks for `listingType` — reaching it with no category chosen
  // at all (no `listingId` either) has no fallback, so it redirects back
  // to Category instead of rendering an unusable form.
  test('redirects ?step=basicInfo with no listingId and no categoryId back to Category', () => {
    useListingQuery.mockReturnValue({ data: undefined, isPending: false });
    useListingMetadataQuery.mockReturnValue({ data: undefined });
    useToast.mockReturnValue({ showToast: vi.fn() });

    renderWizard('/hy/partner/listings/new?step=basicInfo');
    expect(screen.getByText('CategoryStep')).toBeInTheDocument();
    expect(screen.queryByText('BasicInfoStep')).not.toBeInTheDocument();
  });

  // Step L1: a later step requested with neither listingId nor
  // categoryId ultimately resolves all the way back to Category (via
  // basicInfo) — the original "no listingId -> basicInfo" redirect and
  // the new "no categoryId -> category" redirect both apply in sequence.
  test('redirects back to Category (via basicInfo) when a later step is requested with no listingId or category', () => {
    useListingQuery.mockReturnValue({ data: undefined, isPending: false });
    useListingMetadataQuery.mockReturnValue({ data: undefined });
    useToast.mockReturnValue({ showToast: vi.fn() });

    renderWizard('/hy/partner/listings/new?step=media');
    expect(screen.getByText('CategoryStep')).toBeInTheDocument();
    expect(screen.queryByText('MediaStep')).not.toBeInTheDocument();
    expect(screen.queryByText('BasicInfoStep')).not.toBeInTheDocument();
  });

  // The pre-existing "no listingId -> basicInfo" redirect still holds on
  // its own once a category IS already chosen — it just doesn't bounce
  // any further, since basicInfo now has what it needs.
  test('redirects a later step with no listingId but a chosen category to basicInfo, not further back to Category', () => {
    useListingQuery.mockReturnValue({ data: undefined, isPending: false });
    useListingMetadataQuery.mockReturnValue({ data: undefined });
    useToast.mockReturnValue({ showToast: vi.fn() });

    renderWizard('/hy/partner/listings/new?step=media&categoryId=3');
    expect(screen.getByText('BasicInfoStep')).toBeInTheDocument();
    expect(screen.queryByText('MediaStep')).not.toBeInTheDocument();
    expect(screen.queryByText('CategoryStep')).not.toBeInTheDocument();
  });

  test('shows a PageLoader while the listing is still loading for a resumed draft', () => {
    useListingQuery.mockReturnValue({ data: undefined, isPending: true });
    useListingMetadataQuery.mockReturnValue({ data: undefined });
    useToast.mockReturnValue({ showToast: vi.fn() });

    renderWizard('/hy/partner/listings/new?listingId=7&step=media');
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByText('MediaStep')).not.toBeInTheDocument();
  });

  test('renders MediaStep once the resumed draft listing has loaded', () => {
    useListingQuery.mockReturnValue({
      data: {
        id: 7,
        category_ids: [3],
        translations: [{ title: 'Villa Ararat' }],
        media: [],
        attribute_values: [],
        policy_values: [],
        amenity_ids: [],
        location: null,
        pricing: null,
        booking_rules: null,
      },
      isPending: false,
    });
    useListingMetadataQuery.mockReturnValue({ data: undefined });
    useToast.mockReturnValue({ showToast: vi.fn() });

    renderWizard('/hy/partner/listings/new?listingId=7&step=media');
    expect(screen.getByText('MediaStep')).toBeInTheDocument();
  });

  test('renders ContentStep once the resumed draft listing has loaded', () => {
    useListingQuery.mockReturnValue({
      data: {
        id: 7,
        category_ids: [3],
        translations: [{ title: 'Villa Ararat' }],
        media: [],
        attribute_values: [],
        policy_values: [],
        amenity_ids: [],
        location: null,
        pricing: null,
        booking_rules: null,
        highlights: [],
        itinerary_steps: [],
        included_items: [],
        faqs: [],
      },
      isPending: false,
    });
    useListingMetadataQuery.mockReturnValue({ data: undefined });
    useToast.mockReturnValue({ showToast: vi.fn() });

    renderWizard('/hy/partner/listings/new?listingId=7&step=content');
    expect(screen.getByText(/^ContentStep/)).toBeInTheDocument();
  });

  // Wizard rebuild (field-gap X4): only tours and attractions author an
  // itinerary; a stay, a restaurant or a car never sees that section.
  test.each([
    ['TOUR', true],
    ['ATTRACTION', true],
    ['HOTEL', false],
    ['PROPERTY', false],
    ['RESTAURANT', false],
    ['CAR_RENTAL', false],
  ])(
    'Guest information for a %s listing shows the itinerary: %s',
    (listingType, shown) => {
      useListingQuery.mockReturnValue({
        data: { ...RESUMED_LISTING, listing_type: listingType },
        isPending: false,
      });
      useListingMetadataQuery.mockReturnValue({ data: undefined });
      useToast.mockReturnValue({ showToast: vi.fn() });

      renderWizard('/hy/partner/listings/new?listingId=7&step=content');
      expect(
        screen.getByText(`ContentStep itinerary=${shown}`),
      ).toBeInTheDocument();
    },
  );

  // Pricing and Availability merged into Booking & pricing: an old
  // bookmarked step URL lands on the merged step.
  test.each(['booking', 'pricing', 'availability'])(
    '?step=%s renders the Booking & pricing step',
    (step) => {
      useListingQuery.mockReturnValue({
        data: { ...RESUMED_LISTING, listing_type: 'HOTEL' },
        isPending: false,
      });
      useListingMetadataQuery.mockReturnValue({ data: undefined });
      useToast.mockReturnValue({ showToast: vi.fn() });

      renderWizard(`/hy/partner/listings/new?listingId=7&step=${step}`);
      expect(screen.getByText('BookingStep')).toBeInTheDocument();
    },
  );

  // Step L2 (brief §5): a required-field legend explains the `*` marker
  // on every step except Category, which has no required-field markers
  // of its own (it's a single-choice picker, not a labeled-field form).
  describe('required-field legend (Step L2)', () => {
    test('is hidden on the Category step', () => {
      useListingQuery.mockReturnValue({ data: undefined, isPending: false });
      useListingMetadataQuery.mockReturnValue({ data: undefined });
      useToast.mockReturnValue({ showToast: vi.fn() });

      renderWizard('/hy/partner/listings/new');
      expect(
        screen.queryByText(
          '* նշված դաշտերը պարտադիր են։ Մնացած բոլորը կամընտիր են։',
        ),
      ).not.toBeInTheDocument();
    });

    test('is shown on the Basic Info step', () => {
      useListingQuery.mockReturnValue({ data: undefined, isPending: false });
      useListingMetadataQuery.mockReturnValue({ data: undefined });
      useToast.mockReturnValue({ showToast: vi.fn() });

      renderWizard('/hy/partner/listings/new?step=basicInfo&categoryId=3');
      expect(
        screen.getByText(
          '* նշված դաշտերը պարտադիր են։ Մնացած բոլորը կամընտիր են։',
        ),
      ).toBeInTheDocument();
    });
  });

  // Step L6: after a hard refresh on Details/Policies the listing resolves
  // before the category metadata. The step must not stay seeded with the
  // empty pre-metadata values (blank fields that Continue would save).
  describe('hard refresh on a metadata-driven step (Step L6)', () => {
    test('Details is re-seeded with the stored values once metadata arrives', () => {
      useListingQuery.mockReturnValue({
        data: RESUMED_LISTING,
        isPending: false,
      });
      useListingMetadataQuery.mockReturnValue({ data: undefined });
      useToast.mockReturnValue({ showToast: vi.fn() });

      const { rerenderWizard } = renderWizard(
        '/hy/partner/listings/new?listingId=7&step=attributes',
      );
      expect(screen.getByText('DynamicAttributesStep {}')).toBeInTheDocument();

      useListingMetadataQuery.mockReturnValue({ data: HOTEL_METADATA });
      rerenderWizard();

      expect(
        screen.getByText('DynamicAttributesStep {"star_rating":"4"}'),
      ).toBeInTheDocument();
    });

    test('Policies is re-seeded with the stored values once metadata arrives', () => {
      useListingQuery.mockReturnValue({
        data: RESUMED_LISTING,
        isPending: false,
      });
      useListingMetadataQuery.mockReturnValue({ data: undefined });
      useToast.mockReturnValue({ showToast: vi.fn() });

      const { rerenderWizard } = renderWizard(
        '/hy/partner/listings/new?listingId=7&step=policies',
      );
      useListingMetadataQuery.mockReturnValue({ data: HOTEL_METADATA });
      rerenderWizard();

      expect(
        screen.getByText('PoliciesStep {"check_in_time":"14:00"}'),
      ).toBeInTheDocument();
    });

    test('a later metadata refetch (e.g. a language switch) never remounts the step', () => {
      useListingQuery.mockReturnValue({
        data: RESUMED_LISTING,
        isPending: false,
      });
      useListingMetadataQuery.mockReturnValue({ data: HOTEL_METADATA });
      useToast.mockReturnValue({ showToast: vi.fn() });

      const { rerenderWizard } = renderWizard(
        '/hy/partner/listings/new?listingId=7&step=attributes',
      );
      const mountsAfterLoad = stepMounts.attributes;

      useListingMetadataQuery.mockReturnValue({ data: undefined });
      rerenderWizard();
      useListingMetadataQuery.mockReturnValue({ data: HOTEL_METADATA });
      rerenderWizard();

      expect(stepMounts.attributes).toBe(mountsAfterLoad);
    });
  });

  test('renders the WizardProgress step indicator', () => {
    useListingQuery.mockReturnValue({ data: undefined, isPending: false });
    useListingMetadataQuery.mockReturnValue({ data: undefined });
    useToast.mockReturnValue({ showToast: vi.fn() });

    renderWizard('/hy/partner/listings/new');
    expect(screen.getByText('Քայլ 1 10-ից. Կատեգորիա')).toBeInTheDocument();
  });

  describe('publication readiness across the wizard (Phase A1)', () => {
    const t = (key, options) => i18n.t(key, options);
    const TITLE_ISSUE = {
      field: 'translations',
      issue: 'AT_LEAST_ONE_TRANSLATION_REQUIRED',
      section: 'basicInfo',
    };
    const MEDIA_ISSUE = {
      field: 'media',
      issue: 'AT_LEAST_ONE_IMAGE_REQUIRED',
      section: 'media',
    };
    const UNIT_ISSUE = {
      field: 'bookableUnits',
      issue: 'AT_LEAST_ONE_BOOKABLE_UNIT_REQUIRED',
      section: 'booking',
    };

    function withReadiness(issues, listing = RESUMED_LISTING) {
      useListingQuery.mockReturnValue({ data: listing, isPending: false });
      useListingMetadataQuery.mockReturnValue({ data: HOTEL_METADATA });
      useToast.mockReturnValue({ showToast: vi.fn() });
      useListingCompletenessQuery.mockReturnValue({
        data: {
          is_publish_ready: issues.length === 0,
          percent_complete: 50,
          required_total: 9,
          required_passed: 9 - issues.length,
          requires_publication_period: true,
          sections: [],
          issues,
          recommendations: [],
        },
      });
    }

    const stepButton = (labelKey) =>
      screen.getByRole('button', {
        name: t('partner.listingWizard.goToStep', { label: t(labelKey) }),
      });
    const attentionButton = (labelKey) =>
      screen.getByRole('button', {
        name: t('partner.listingWizard.stepAttention', { label: t(labelKey) }),
      });

    test('a saved draft opens every step, and only passed steps with a blocking item are flagged', () => {
      withReadiness([TITLE_ISSUE, UNIT_ISSUE]);
      renderWizard('/hy/partner/listings/new?listingId=7&step=media');

      // Basics is behind the partner and still blocking.
      expect(
        attentionButton('partner.listingWizard.steps.basicInfo'),
      ).toBeEnabled();
      // Booking hasn't been reached yet: not flagged, but reachable.
      const booking = stepButton('partner.listingWizard.steps.booking');
      expect(booking).toBeEnabled();
      expect(booking.className).not.toMatch(/attention/);
      expect(stepButton('partner.listingWizard.steps.review')).toBeEnabled();
    });

    test('on Final check every blocking step is flagged', () => {
      withReadiness([TITLE_ISSUE, UNIT_ISSUE]);
      renderWizard('/hy/partner/listings/new?listingId=7&step=review');

      expect(
        attentionButton('partner.listingWizard.steps.basicInfo'),
      ).toBeInTheDocument();
      expect(
        attentionButton('partner.listingWizard.steps.booking'),
      ).toBeInTheDocument();
      // A passed step without issues is completed, not flagged.
      expect(
        stepButton('partner.listingWizard.steps.location').className,
      ).toMatch(/completed/);
    });

    test('a Fix link opens the step that fixes it and focuses the field', async () => {
      const user = userEvent.setup();
      withReadiness([MEDIA_ISSUE]);
      renderWizard('/hy/partner/listings/new?listingId=7&step=review');

      await user.click(screen.getByRole('button', { name: 'fix first issue' }));

      await waitFor(() =>
        expect(document.activeElement).toBe(
          screen.getByRole('button', { name: 'Upload photos' }),
        ),
      );
      // The one-shot focus request is cleared by a navigation of its own,
      // which may commit just after the focus moved; "fixing" mode stays.
      await waitFor(() => {
        const search = screen.getByTestId('location').textContent;
        expect(search).toContain('step=media');
        expect(search).toContain('returnTo=review');
        expect(search).not.toContain('focus=');
      });
    });

    test('while fixing, each step lists its own remaining items and leads back to Final check', async () => {
      const user = userEvent.setup();
      withReadiness([MEDIA_ISSUE, UNIT_ISSUE]);
      renderWizard(
        '/hy/partner/listings/new?listingId=7&step=media&returnTo=review',
      );

      const notice = screen
        .getByText(
          t('partner.listingWizard.readiness.stepRemaining', { count: 1 }),
        )
        .closest('[role="status"]');
      expect(
        within(notice).getByText(
          t('apiErrors.issues.AT_LEAST_ONE_IMAGE_REQUIRED'),
        ),
      ).toBeInTheDocument();
      // The other step's item belongs to that step, not this notice.
      expect(
        within(notice).queryByText(
          t('apiErrors.issues.AT_LEAST_ONE_BOOKABLE_UNIT_REQUIRED'),
        ),
      ).toBeNull();

      await user.click(
        screen.getByRole('button', {
          name: t('partner.listingWizard.readiness.backToReview'),
        }),
      );
      expect(screen.getByText('ReviewStep')).toBeInTheDocument();
      expect(screen.getByTestId('location').textContent).not.toContain(
        'returnTo',
      );
    });

    test('a step whose items are fixed says so instead of disappearing', () => {
      withReadiness([UNIT_ISSUE]);
      renderWizard(
        '/hy/partner/listings/new?listingId=7&step=media&returnTo=review',
      );
      expect(
        screen.getByText(t('partner.listingWizard.readiness.stepDone')),
      ).toBeInTheDocument();
    });

    test('no notice outside fixing mode', () => {
      withReadiness([MEDIA_ISSUE]);
      renderWizard('/hy/partner/listings/new?listingId=7&step=media');
      expect(
        screen.queryByText(
          t('partner.listingWizard.readiness.stepRemaining', { count: 1 }),
        ),
      ).toBeNull();
    });

    test('a listing returned by a moderator shows the note as text, and flags every blocking step', () => {
      withReadiness([UNIT_ISSUE], {
        ...RESUMED_LISTING,
        status: 'DRAFT',
        moderation_status: 'REJECTED',
        moderation_notes: '<b>Add</b> a photo of the entrance.',
      });
      renderWizard('/hy/partner/listings/new?listingId=7&step=basicInfo');

      expect(
        screen.getByText(
          t('partner.listingWizard.submissionStatus.returned.title'),
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByText('<b>Add</b> a photo of the entrance.'),
      ).toBeInTheDocument();
      expect(
        attentionButton('partner.listingWizard.steps.booking'),
      ).toBeInTheDocument();
    });

    test('a listing under review says it cannot be edited until the moderator responds', () => {
      withReadiness([], { ...RESUMED_LISTING, status: 'PENDING_REVIEW' });
      renderWizard('/hy/partner/listings/new?listingId=7&step=basicInfo');
      expect(
        screen.getByText(
          t('partner.listingWizard.submissionStatus.underReview.description'),
        ),
      ).toBeInTheDocument();
    });

    test('a partner submission confirms with the review wording, never "published"', async () => {
      const user = userEvent.setup();
      const showToast = vi.fn();
      withReadiness([]);
      useToast.mockReturnValue({ showToast });
      renderWizard('/hy/partner/listings/new?listingId=7&step=review');

      await user.click(screen.getByRole('button', { name: 'submitted' }));
      expect(showToast).toHaveBeenCalledWith(
        t('partner.listingWizard.submitSuccess'),
        { variant: 'success' },
      );
    });
  });
});
