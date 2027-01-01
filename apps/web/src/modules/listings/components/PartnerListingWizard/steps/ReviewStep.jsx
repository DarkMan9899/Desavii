/**
 * ReviewStep — step 10, "Final check": the wizard's one submission point.
 *
 * Phase A1. What the partner sees, top to bottom:
 * 1. after a refused submission, an error summary that takes focus and
 *    lists exactly what the server refused, each with a "Fix" link;
 * 2. the readiness checklist (`ListingCompletenessWidget`) — the server's
 *    own evaluation of the stored listing, blocking items grouped by the
 *    step that fixes them, optional suggestions kept apart;
 * 3. the summary of what was entered, translation coverage and the
 *    (inactive) AI tools, unchanged;
 * 4. the publication period, only when this submission needs one (a
 *    listing's first lifecycle-managed submission — Step B3);
 * 5. a private preview link and the action.
 *
 * The action means what it does (`useListingSubmission`): a partner or
 * manager **submits for review**; only an admin holding `listing.publish`
 * **publishes**. It waits while another save is still in flight, cannot
 * be sent twice (pending), and succeeds only when the server confirms. A
 * listing under review or already live can't be resubmitted here — the
 * status banner above the stepper explains why.
 *
 * Location is summarised as the Partner chose it — street address and the
 * city in the page language (the same city list the Location step offers)
 * — falling back to the pin's coordinates only when no city is set.
 */

import { useRef } from 'react';
import PropTypes from 'prop-types';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import { ChipGroup } from '@desavii/ui/components/form-controls';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import { Button } from '@desavii/ui/components/primitives';
import ApiErrorAlert from '../../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import RouterLink from '../../../../../components/RouterLink.jsx';
import {
  API_ERROR_KINDS,
  parseApiError,
} from '../../../../../utils/apiErrorFeedback.js';
import { useDestinationsQuery } from '../../../../search/index.js';
import { PartnerAiToolsPanel, AskAiButton } from '../../../../ai/index.js';
import { PUBLICATION_PERIOD_DAYS_OPTIONS } from '../../../constants/publicationPeriod.js';
import {
  SUBMISSION_MODES,
  useListingSubmission,
} from '../../../hooks/useListingSubmission.js';
import getLocalizedTranslation from '../../../utils/getLocalizedTranslation.js';
import {
  describeIssue,
  getReadinessFieldLabel,
  getReadinessIssueMessage,
  getReadinessStepId,
  isMenuReadinessItem,
} from '../../../utils/publishReadiness.js';
import ReadinessMenuLink from '../ReadinessMenuLink.jsx';
import ListingCompletenessWidget from '../ListingCompletenessWidget.jsx';
import { isListingLocked } from '../ListingSubmissionStatus.jsx';
import TranslationCompletenessWidget from '../TranslationCompletenessWidget.jsx';
import WizardStepActions from '../WizardStepActions.jsx';
import styles from './ReviewStep.module.scss';

/** The refused submission's readiness issues, or null for any other error. */
function getRefusedIssues(error) {
  const parsed = parseApiError(error);
  if (parsed?.kind !== API_ERROR_KINDS.VALIDATION) return null;
  return parsed.issues.length > 0
    ? parsed.issues.map((issue) => ({ ...issue, field: issue.path }))
    : null;
}

export default function ReviewStep({
  listing,
  readiness,
  steps,
  publicationPeriodDays,
  onPublicationPeriodDaysChange,
  onBack = undefined,
  onFixIssue,
  onOpenStep,
  onSubmitted,
  menuHref = null,
}) {
  const { t, i18n } = useTranslation();
  const { locale } = useParams();
  const { mode, mutation, isSaving } = useListingSubmission();
  const { data: cities = [] } = useDestinationsQuery({ locale: i18n.language });
  const summaryRef = useRef(null);

  const isPublishMode = mode === SUBMISSION_MODES.PUBLISH;
  const isLocked = isListingLocked(listing);
  const refusedIssues = getRefusedIssues(mutation.error);

  const title = getLocalizedTranslation(
    listing.translations,
    i18n.language,
  )?.title;
  const { location } = listing;
  const cityName =
    cities.find((city) => city.id === location?.city_id)?.name ??
    location?.city_name;
  const place = [location?.address_line, cityName].filter(Boolean).join(', ');

  const periodOptions = PUBLICATION_PERIOD_DAYS_OPTIONS.map((days) => ({
    value: String(days),
    label: t('partner.listingWizard.publicationPeriod.dayCount', {
      count: days,
    }),
  }));

  function handlePeriodChange(nextValue) {
    // The chip group's own "click the selected chip again to deselect"
    // behavior doesn't apply here — exactly one option must always be
    // selected (no custom value, no empty state), so a `undefined`
    // deselect attempt is simply ignored, keeping the previous choice.
    if (nextValue === undefined) return;
    onPublicationPeriodDaysChange(Number(nextValue));
  }

  async function handleSubmit() {
    if (mutation.isPending || isSaving || isLocked) return;
    try {
      await mutation.mutateAsync({ id: listing.id, publicationPeriodDays });
      onSubmitted(mode);
    } catch {
      // The summary below renders `mutation.error`; move focus to it once
      // drawn so the refusal is the next thing read.
      window.requestAnimationFrame(() => summaryRef.current?.focus());
    }
  }

  const stepLabel = (stepId) =>
    t(steps.find((step) => step.id === stepId)?.labelKey ?? '');

  return (
    <div>
      <h2>{t('partner.listingWizard.steps.review')}</h2>

      {mutation.error && (
        <div ref={summaryRef} tabIndex={-1} className={styles.errorSummary}>
          {refusedIssues ? (
            <Alert
              variant="danger"
              title={t(
                isPublishMode
                  ? 'partner.listingWizard.errorSummary.publishTitle'
                  : 'partner.listingWizard.errorSummary.title',
              )}
            >
              <p className={styles.errorDescription}>
                {t('partner.listingWizard.errorSummary.description')}
              </p>
              <ul className={styles.errorList}>
                {refusedIssues.map((issue) => {
                  const fieldLabel = getReadinessFieldLabel(t, issue);
                  const message = getReadinessIssueMessage(t, issue);
                  return (
                    <li key={issue.field} className={styles.errorItem}>
                      <span>
                        {fieldLabel && (
                          <span className={styles.fieldLabel}>
                            {fieldLabel}:{' '}
                          </span>
                        )}
                        {message}
                      </span>
                      {isMenuReadinessItem(issue) ? (
                        <ReadinessMenuLink href={menuHref} />
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onFixIssue(issue)}
                          ariaLabel={t(
                            'partner.listingWizard.readiness.fixIssueLabel',
                            {
                              label: stepLabel(getReadinessStepId(issue)),
                              issue: describeIssue(t, issue),
                            },
                          )}
                        >
                          {t('partner.listingWizard.readiness.fix')}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Alert>
          ) : (
            <ApiErrorAlert error={mutation.error} />
          )}
        </div>
      )}

      <ListingCompletenessWidget
        readiness={readiness}
        steps={steps}
        onFixIssue={onFixIssue}
        onOpenStep={onOpenStep}
        menuHref={menuHref}
      />

      <Stack gap="2" as="dl" className={styles.summary}>
        <div>
          <dt>{t('partner.listingWizard.review.title')}</dt>
          <dd>{title}</dd>
        </div>
        <div>
          <dt>{t('partner.listingWizard.review.location')}</dt>
          <dd>
            {location
              ? place || `${location.latitude}, ${location.longitude}`
              : t('partner.listingWizard.review.notSet')}
          </dd>
        </div>
        <div>
          <dt>{t('partner.listingWizard.review.media')}</dt>
          <dd>
            {t('partner.listingWizard.review.mediaCount', {
              count: listing.media.length,
            })}
          </dd>
        </div>
        <div>
          <dt>{t('partner.listingWizard.review.amenities')}</dt>
          <dd>
            {t('partner.listingWizard.review.amenitiesCount', {
              count: listing.amenity_ids?.length ?? 0,
            })}
          </dd>
        </div>
        <div>
          <dt>{t('partner.listingWizard.review.pricing')}</dt>
          <dd>
            {listing.pricing
              ? `${listing.pricing.amount} ${listing.pricing.currency} (${t(
                  `partner.listingWizard.pricingModels.${listing.pricing.pricing_model}`,
                  listing.pricing.pricing_model,
                )})`
              : t('partner.listingWizard.review.notSet')}
          </dd>
        </div>
      </Stack>

      <TranslationCompletenessWidget listing={listing} />

      <PartnerAiToolsPanel listingId={listing.id} />

      <AskAiButton
        label={t('ai.contextButtons.improveListing')}
        contextType="listing"
        contextId={listing.id}
        initialMessage={t('ai.contextButtons.improveListingInitialMessage')}
        variant="secondary"
      />

      {readiness.requiresPublicationPeriod && !isLocked && (
        <section
          className={styles.publicationPeriod}
          data-readiness-field="publicationPeriodDays"
        >
          <p className={styles.publicationPeriodDescription}>
            {t('partner.listingWizard.publicationPeriod.description')}
          </p>
          <ChipGroup
            label={t('partner.listingWizard.publicationPeriod.heading')}
            options={periodOptions}
            selectedValue={String(publicationPeriodDays)}
            onChange={(nextValue) => handlePeriodChange(nextValue)}
          />
        </section>
      )}

      <p className={styles.preview}>
        <RouterLink
          href={`/${locale}/listings/${listing.slug ?? listing.id}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('partner.listingWizard.preview.link')}{' '}
          <span className={styles.newTab}>
            {t('partner.listingWizard.preview.newTab')}
          </span>
        </RouterLink>
      </p>

      {isSaving && (
        <p className={styles.saving} role="status">
          {t('partner.listingWizard.savingBeforeSubmit')}
        </p>
      )}

      <WizardStepActions
        onBack={onBack}
        onContinue={() => handleSubmit()}
        isSubmitting={mutation.isPending}
        continueDisabled={isSaving || isLocked}
        backLabel={t('partner.listingWizard.back')}
        continueLabel={t(
          isPublishMode
            ? 'partner.listingWizard.publish'
            : 'partner.listingWizard.submitForReview',
        )}
      />
    </div>
  );
}

const localizedRowShape = PropTypes.shape({
  language_code: PropTypes.string.isRequired,
});

ReviewStep.propTypes = {
  listing: PropTypes.shape({
    id: PropTypes.number.isRequired,
    slug: PropTypes.string,
    status: PropTypes.string,
    moderation_status: PropTypes.string,
    translations: PropTypes.arrayOf(
      PropTypes.shape({
        language_code: PropTypes.string.isRequired,
        title: PropTypes.string,
        summary: PropTypes.string,
        description: PropTypes.string,
      }),
    ).isRequired,
    // 2026 Partner Workspace redesign (Sprint 3 closeout):
    // TranslationCompletenessWidget reads these — same rich-content
    // arrays ContentStep already authors, passed straight through.
    highlights: PropTypes.arrayOf(localizedRowShape),
    included_items: PropTypes.arrayOf(localizedRowShape),
    faqs: PropTypes.arrayOf(localizedRowShape),
    itinerary_steps: PropTypes.arrayOf(localizedRowShape),
    location: PropTypes.shape({
      city_id: PropTypes.number,
      city_name: PropTypes.string,
      address_line: PropTypes.string,
      latitude: PropTypes.number,
      longitude: PropTypes.number,
    }),
    // eslint-disable-next-line react/forbid-prop-types -- only .length is read here; the full media item shape is MediaStep's concern
    media: PropTypes.array.isRequired,
    amenity_ids: PropTypes.arrayOf(PropTypes.number),
    pricing: PropTypes.shape({
      amount: PropTypes.number,
      currency: PropTypes.string,
      pricing_model: PropTypes.string,
    }),
  }).isRequired,
  // The `usePublishReadiness` result (see ListingCompletenessWidget).
  // eslint-disable-next-line react/forbid-prop-types -- shape owned and validated by ListingCompletenessWidget
  readiness: PropTypes.object.isRequired,
  steps: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      labelKey: PropTypes.string.isRequired,
    }),
  ).isRequired,
  publicationPeriodDays: PropTypes.number.isRequired,
  onPublicationPeriodDaysChange: PropTypes.func.isRequired,
  onBack: PropTypes.func,
  onFixIssue: PropTypes.func.isRequired,
  onOpenStep: PropTypes.func.isRequired,
  onSubmitted: PropTypes.func.isRequired,
  /** The restaurant menu page, where this workspace has one. */
  menuHref: PropTypes.string,
};
