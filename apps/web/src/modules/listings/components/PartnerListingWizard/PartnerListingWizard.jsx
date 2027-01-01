/**
 * PartnerListingWizard — the step orchestrator. Owns navigation/identity
 * via `useListingWizardState` (URL-per-step, per that hook's own file
 * header) and the current listing's server data via `useListingQuery`
 * (only enabled once `wizard.listingId` exists — i.e. from
 * `BasicInfoStep` onward). Also reads `GET /listings/metadata` itself
 * (the same React-Query cache entry every dynamic step already reads —
 * calling the same key twice is a cache hit, not a second request) so it
 * can convert the listing's raw `attribute_values`/`policy_values` wire
 * arrays into the domain-value objects `DynamicAttributesStep`/
 * `PoliciesStep` expect as `initialValues`, without either step needing
 * to know how to seed itself from a resumed draft.
 *
 * A direct URL edit that jumps past Basic Information without a
 * `listingId` (no legitimate UI path produces this, but URLs are
 * user-editable) is redirected back to `basicInfo` — every step from
 * Location onward assumes a real listing id. Step L1: a direct URL edit
 * that reaches `basicInfo` itself with no category chosen at all (and no
 * `listingId` yet) is likewise redirected back to `category` — Basic
 * Information's own creation submit no longer asks for `listingType`
 * (§8), so it has no fallback if the category was skipped entirely.
 *
 * The same Wizard serves the partner, manager and admin workspaces;
 * `exitPath` is where each returns after submitting or publishing (the
 * partner dashboard by default).
 *
 * Phase A1 — publication readiness across the whole wizard. One server
 * read (`usePublishReadiness`) drives:
 * - the stepper: a saved draft opens every step; a step with a blocking
 *   item is marked "needs attention" once the partner has passed it (or
 *   is fixing items from Final check, or the listing came back from a
 *   moderator); "completed" never means merely "visited" any more;
 * - the per-step notice while fixing from Final check;
 * - Final check's checklist and its submit / publish action.
 * The read is refreshed on every step change, after the previous step's
 * save has landed. A "Fix" link opens the step and focuses the field
 * (`useReadinessFocus`), never just the top of the page.
 */

import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { WizardProgress } from '@desavii/ui/components/navigation';
import { Container } from '@desavii/ui/components/layout';
import PageLoader from '../../../../components/PageLoader/PageLoader.jsx';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { useListingWizardState } from './useListingWizardState.js';
import { acceptsGuestNotes } from '../../constants/guestNotes.js';
import { useListingQuery } from '../../queries/useListingQuery.js';
import listingKeys from '../../constants/queryKeys.js';
import { usePublishReadiness } from '../../hooks/usePublishReadiness.js';
import { useReadinessFocus } from '../../hooks/useReadinessFocus.js';
import { SUBMISSION_MODES } from '../../hooks/useListingSubmission.js';
import {
  getAttentionStepIds,
  getReadinessStepId,
} from '../../utils/publishReadiness.js';
import { useListingMetadataQuery } from '../../queries/useListingMetadataQuery.js';
import { useBookableUnitProfile } from '../../hooks/useBookableUnitProfile.js';
import { fromAttributeValuesResponse } from '../../utils/attributeValueMapping.js';
import { fromPolicyValuesResponse } from '../../utils/policyValueMapping.js';
import { LISTING_CREATION_STEP_ID } from './wizardSteps.js';
import ListingSubmissionStatus, {
  getSubmissionState,
} from './ListingSubmissionStatus.jsx';
import StepReadinessNotice from './StepReadinessNotice.jsx';
import CategoryStep from './steps/CategoryStep.jsx';
import BasicInfoStep from './steps/BasicInfoStep.jsx';
import LocationStep from './steps/LocationStep.jsx';
import DynamicAttributesStep from './steps/DynamicAttributesStep.jsx';
import AmenitiesStep from './steps/AmenitiesStep.jsx';
import MediaStep from './steps/MediaStep.jsx';
import BookingStep from './steps/BookingStep.jsx';
import PoliciesStep from './steps/PoliciesStep.jsx';
import ContentStep from './steps/ContentStep.jsx';
import ReviewStep from './steps/ReviewStep.jsx';
import styles from './PartnerListingWizard.module.scss';

// Listing types whose guests follow a step-by-step schedule — the only
// ones the Guest information step offers an itinerary to.
const ITINERARY_LISTING_TYPES = ['TOUR', 'ATTRACTION'];

const REVIEW_STEP_ID = 'review';
const MENU_WORKSPACES = ['partner', 'manager'];
// Steps whose own content no readiness rule belongs to.
const STEPS_WITHOUT_NOTICE = ['category', REVIEW_STEP_ID];

export default function PartnerListingWizard({
  partnerships,
  defaultPartnerId = null,
  exitPath = undefined,
  canUnpublish = true,
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { locale } = useParams();
  const { pathname } = useLocation();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const wizard = useListingWizardState();
  const stepBodyRef = useRef(null);
  const listingQuery = useListingQuery(wizard.listingId);
  const readiness = usePublishReadiness(wizard.listingId);
  const listing = listingQuery.data;
  const categoryId = listing?.category_ids?.[0] ?? wizard.categoryId;
  const metadataQuery = useListingMetadataQuery(categoryId, locale);
  const unitProfile = useBookableUnitProfile(listing);
  // Step L6: Details/Policies seed their form state from `initialValues`
  // once, on mount. After a hard refresh the listing resolves before the
  // category metadata, so they would mount with `{}` and keep it — blank
  // fields that, on Continue, replace the stored values with nothing.
  // They are remounted exactly once, when metadata first arrives; a later
  // refetch (e.g. a UI-language switch) never remounts them, so unsaved
  // edits survive it.
  const [hasMetadata, setHasMetadata] = useState(Boolean(metadataQuery.data));
  useEffect(() => {
    if (metadataQuery.data) setHasMetadata(true);
  }, [metadataQuery.data]);

  // Each step saves before it navigates, so a step change is when the
  // stored listing (and so its readiness) may have changed. The first
  // render's read is the query's own mount fetch.
  const previousStepIdRef = useRef(wizard.currentStepId);
  useEffect(() => {
    if (previousStepIdRef.current === wizard.currentStepId) return;
    previousStepIdRef.current = wizard.currentStepId;
    if (!wizard.listingId) return;
    queryClient.invalidateQueries({
      queryKey: listingKeys.completeness(wizard.listingId),
    });
  }, [queryClient, wizard.listingId, wizard.currentStepId]);

  useReadinessFocus({
    rootRef: stepBodyRef,
    field: wizard.focusField,
    stepId: wizard.currentStepId,
    onDone: wizard.clearFocusField,
  });

  const requiresListing = wizard.currentStepIndex > 1;
  // Step L1: Basic Information is where the listing (and therefore its
  // fixed category) is actually created — reaching it with no category
  // chosen at all (a direct/manually-edited `?step=basicInfo` URL,
  // skipping Category entirely) would otherwise let `createListing` fall
  // through to requiring an explicit `listingType`, exactly the
  // redundant question this step closed. Only applies pre-creation —
  // once `listingId` exists the category is already fixed server-side.
  const requiresCategory =
    wizard.currentStepId === LISTING_CREATION_STEP_ID &&
    !wizard.listingId &&
    !wizard.categoryId;
  useEffect(() => {
    if (requiresListing && !wizard.listingId) {
      wizard.goToStep(LISTING_CREATION_STEP_ID, { replace: true });
      return;
    }
    if (requiresCategory) {
      wizard.goToStep('category', { replace: true });
    }
    // Only re-check when the step or listing/category id actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requiresListing, requiresCategory, wizard.listingId, wizard.categoryId]);

  if (requiresListing && !wizard.listingId) {
    return null;
  }
  if (requiresCategory) {
    return null;
  }

  if (wizard.listingId && listingQuery.isPending) {
    return <PageLoader />;
  }

  function handleSubmitted(mode) {
    showToast(
      t(
        mode === SUBMISSION_MODES.PUBLISH
          ? 'partner.listingWizard.publishSuccess'
          : 'partner.listingWizard.submitSuccess',
      ),
      { variant: 'success' },
    );
    navigate(exitPath ?? `/${locale}/partner`);
  }

  function handleFixIssue(issue) {
    const stepId = getReadinessStepId(issue);
    if (!stepId) return;
    if (stepId === wizard.currentStepId) {
      wizard.requestFocus(issue.field);
      return;
    }
    wizard.goToStep(stepId, { focus: issue.field, returnToReview: true });
  }

  function handleOpenStep(stepId, field) {
    wizard.goToStep(stepId, { focus: field, returnToReview: true });
  }

  function handleBackToReview() {
    wizard.goToStep(REVIEW_STEP_ID, { returnToReview: false });
  }

  const submissionState = getSubmissionState(listing);
  // A restaurant's menu page — and, Phase B5, every other listing's catalog
  // page — lives in the partner and manager workspaces
  // (`/:locale/{partner|manager}/listings/:id/{menu|catalog}`); the admin
  // editor has neither, so those items show without a link.
  const workspace = pathname.split('/')[2];
  const offeringsPage =
    listing?.listing_type === 'RESTAURANT' ? 'menu' : 'catalog';
  const menuHref =
    wizard.listingId && MENU_WORKSPACES.includes(workspace)
      ? `/${locale}/${workspace}/listings/${wizard.listingId}/${offeringsPage}`
      : null;
  const attentionCandidates = getAttentionStepIds(
    wizard.steps,
    readiness.issues,
  );
  // Before the partner has been through a step, an unmet requirement is
  // simply "not done yet" — flagged only once it is behind them, or when
  // the whole list matters (Final check, fixing from it, or returned).
  const showsAllAttention =
    wizard.currentStepId === REVIEW_STEP_ID ||
    wizard.isFixingForReview ||
    submissionState === 'returned';
  const attentionStepIds = attentionCandidates.filter(
    (stepId) => showsAllAttention || wizard.completedStepIds.includes(stepId),
  );
  const navigableStepIds = wizard.listingId
    ? wizard.steps.map((step) => step.id)
    : undefined;
  const showsStepNotice =
    wizard.isFixingForReview &&
    readiness.isLoaded &&
    !STEPS_WITHOUT_NOTICE.includes(wizard.currentStepId);

  const metadataStepKey = hasMetadata ? 'metadata-ready' : 'metadata-pending';

  const stepLabels = wizard.steps.map((step) => ({
    id: step.id,
    label: t(step.labelKey),
  }));
  const currentStepLabel = t(
    wizard.steps[wizard.currentStepIndex]?.labelKey ?? '',
  );

  return (
    <Container size="content" className={styles.wizard}>
      <WizardProgress
        steps={stepLabels}
        currentStepId={wizard.currentStepId}
        completedStepIds={wizard.completedStepIds}
        navigableStepIds={navigableStepIds}
        attentionStepIds={attentionStepIds}
        onStepClick={(stepId) => wizard.goToStep(stepId)}
        ariaLabel={t('partner.listingWizard.progressLabel')}
        summaryText={t('partner.listingWizard.progressSummary', {
          current: wizard.currentStepIndex + 1,
          total: wizard.steps.length,
          label: currentStepLabel,
        })}
        stepAriaLabel={(step) =>
          t(
            attentionStepIds.includes(step.id)
              ? 'partner.listingWizard.stepAttention'
              : 'partner.listingWizard.goToStep',
            { label: step.label },
          )
        }
      />

      <ListingSubmissionStatus listing={listing} canUnpublish={canUnpublish} />

      {
        // Step L2 (brief §5) — a single, persistent legend explaining the
        // asterisk convention every required field already uses
        // (`Label.jsx`), instead of repeating "(required)" beside each
        // one. Omitted on Category, which has no labeled form fields at
        // all (a card picker, not text/select inputs).
        wizard.currentStepId !== 'category' && (
          <p className={styles.requiredLegend}>
            {t('partner.listingWizard.requiredLegend')}
          </p>
        )
      }

      <div className={styles.stepBody} ref={stepBodyRef}>
        {showsStepNotice && (
          <StepReadinessNotice
            issues={readiness.issuesByStepId[wizard.currentStepId] ?? []}
            onFocusIssue={(issue) => wizard.requestFocus(issue.field)}
            onBackToReview={() => handleBackToReview()}
          />
        )}

        {wizard.currentStepId === 'category' && (
          <CategoryStep
            value={categoryId}
            onChange={wizard.setCategoryId}
            onNext={wizard.goToNextStep}
            // Step L1: the primary category is immutable once a listing
            // exists (brief §2) — manually navigating back to this step
            // (the progress bar's own "Category" button is clickable once
            // `listingId` exists, see `completedStepIds`) must show the
            // stored category as fixed, never re-offer it as a live,
            // silently-inert choice.
            readOnly={Boolean(wizard.listingId)}
          />
        )}

        {wizard.currentStepId === 'basicInfo' && (
          <BasicInfoStep
            listingId={wizard.listingId}
            categoryId={categoryId}
            partnerships={partnerships}
            defaultPartnerId={defaultPartnerId}
            initialTranslations={listing?.translations ?? []}
            authoringLocale={wizard.authoringLocale}
            onAuthoringLocaleChange={wizard.setAuthoringLocale}
            onCreated={wizard.completeCreationStep}
            onBack={wizard.goToPreviousStep}
            onNext={wizard.goToNextStep}
          />
        )}

        {wizard.currentStepId === 'location' && listing && (
          <LocationStep
            listingId={wizard.listingId}
            listingType={listing.listing_type}
            initialValues={{
              cityId: listing.location?.city_id ?? undefined,
              addressLine: listing.location?.address_line ?? undefined,
              latitude: listing.location?.latitude ?? undefined,
              longitude: listing.location?.longitude ?? undefined,
            }}
            onBack={wizard.goToPreviousStep}
            onNext={wizard.goToNextStep}
          />
        )}

        {wizard.currentStepId === 'attributes' && listing && (
          <DynamicAttributesStep
            key={metadataStepKey}
            listingId={wizard.listingId}
            categoryId={categoryId}
            initialValues={
              metadataQuery.data
                ? fromAttributeValuesResponse(
                    metadataQuery.data.attributes,
                    listing.attribute_values,
                  )
                : {}
            }
            onBack={wizard.goToPreviousStep}
            onNext={wizard.goToNextStep}
          />
        )}

        {wizard.currentStepId === 'amenities' && listing && (
          <AmenitiesStep
            listingId={wizard.listingId}
            categoryId={categoryId}
            initialValues={listing.amenity_ids ?? []}
            onBack={wizard.goToPreviousStep}
            onNext={wizard.goToNextStep}
          />
        )}

        {wizard.currentStepId === 'media' && listing && (
          <MediaStep
            listingId={wizard.listingId}
            media={listing.media}
            onBack={wizard.goToPreviousStep}
            onNext={wizard.goToNextStep}
          />
        )}

        {wizard.currentStepId === 'booking' && unitProfile && (
          <BookingStep
            listingId={wizard.listingId}
            categoryId={categoryId}
            listingType={listing.listing_type}
            unitProfile={unitProfile}
            initialPricing={
              listing.pricing
                ? {
                    modelCode: listing.pricing.pricing_model,
                    amount: listing.pricing.amount,
                    currencyCode: listing.pricing.currency,
                  }
                : {}
            }
            initialRules={
              listing.booking_rules
                ? {
                    minimumStayNights:
                      listing.booking_rules.minimum_stay_nights,
                    maximumStayNights:
                      listing.booking_rules.maximum_stay_nights,
                    advanceBookingMinHours:
                      listing.booking_rules.advance_booking_min_hours,
                    advanceBookingMaxDays:
                      listing.booking_rules.advance_booking_max_days,
                  }
                : {}
            }
            onBack={wizard.goToPreviousStep}
            onNext={wizard.goToNextStep}
          />
        )}

        {wizard.currentStepId === 'policies' && listing && (
          <PoliciesStep
            key={metadataStepKey}
            listingId={wizard.listingId}
            categoryId={categoryId}
            initialValues={
              metadataQuery.data
                ? fromPolicyValuesResponse(
                    metadataQuery.data.policies,
                    listing.policy_values,
                  )
                : {}
            }
            onBack={wizard.goToPreviousStep}
            onNext={wizard.goToNextStep}
          />
        )}

        {wizard.currentStepId === 'content' && listing && (
          <ContentStep
            listingId={wizard.listingId}
            // 2026 Partner Workspace redesign (Sprint 3): `listing.highlights`/
            // etc. carry every language's rows in one flat array — `ContentStep`
            // now owns splitting that by locale itself (`getLocalizedItemsExact`,
            // no fallback — this is the authoring UI, not a public reader), so
            // the full arrays pass straight through unfiltered.
            initialHighlights={listing.highlights}
            initialItinerarySteps={listing.itinerary_steps}
            initialIncludedItems={listing.included_items}
            initialFaqs={listing.faqs}
            initialGuestNotes={listing.guest_notes}
            showItinerary={ITINERARY_LISTING_TYPES.includes(
              listing.listing_type,
            )}
            showGuestNotes={acceptsGuestNotes(listing.listing_type)}
            authoringLocale={wizard.authoringLocale}
            onAuthoringLocaleChange={wizard.setAuthoringLocale}
            onBack={wizard.goToPreviousStep}
            onNext={wizard.goToNextStep}
          />
        )}

        {wizard.currentStepId === 'review' && listing && (
          <ReviewStep
            listing={listing}
            readiness={readiness}
            steps={wizard.steps}
            publicationPeriodDays={wizard.publicationPeriodDays}
            onPublicationPeriodDaysChange={wizard.setPublicationPeriodDays}
            onBack={wizard.goToPreviousStep}
            onFixIssue={(issue) => handleFixIssue(issue)}
            onOpenStep={(stepId, field) => handleOpenStep(stepId, field)}
            onSubmitted={(mode) => handleSubmitted(mode)}
            menuHref={menuHref}
          />
        )}
      </div>
    </Container>
  );
}

const partnershipShape = PropTypes.shape({
  partner_id: PropTypes.number.isRequired,
  display_name: PropTypes.string.isRequired,
});

PartnerListingWizard.propTypes = {
  partnerships: PropTypes.arrayOf(partnershipShape).isRequired,
  // Phase 1.5: the workspace's active company, preselected for a new
  // listing (ignored unless it is one of `partnerships`).
  defaultPartnerId: PropTypes.number,
  exitPath: PropTypes.string,
  // Whether this person may take a published listing off the site.
  canUnpublish: PropTypes.bool,
};
