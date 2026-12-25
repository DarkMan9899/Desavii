/**
 * PartnerApplicationPageContent — `/:locale/partner/apply` (P1.2, Master
 * Roadmap). Wrapped in `RequireAuth` only, deliberately NOT
 * `RequirePartner` — an applicant has no partnership yet, that's the
 * whole point of this page (see `routes/index.jsx`'s route-group
 * comment).
 *
 * `GET /partners/applications` (unfiltered — `useMyApplicationsQuery`)
 * decides which of three views renders, mirroring the backend's own
 * state machine (`partnerService.js`'s `IN_PROGRESS_STATUSES`):
 *  - an IN_PROGRESS application (DRAFT/PENDING/NEEDS_CHANGES) exists →
 *    status + edit view (editable only while DRAFT/NEEDS_CHANGES,
 *    read-only while PENDING).
 *  - otherwise → the create form: a first-time applicant, a user whose
 *    earlier application was REJECTED (which deliberately does not block
 *    a new one, same as the backend), or (Phase 1.5, owner decision
 *    "minimal unblock") an owner of an APPROVED company starting another
 *    one. One account may own several companies; only a second
 *    in-progress application is refused, by the backend.
 *
 * No document/KYC upload fields — see `partnerService.js`'s
 * `REQUIRED_FIELDS_TO_SUBMIT` comment for that deliberate future
 * extension point; this page only collects what the backend already
 * requires to submit for review (displayName, legalName, email, phone).
 *
 * 2026 public-frontend audit: visual pass only — every hook, mutation,
 * conditional, and handler is unchanged; same three-view state machine,
 * same form fields, same validation. Replaces the bare `PageHeader` with
 * `EditorialPageHero` (the same shared shell `Become a Partner` — the
 * page this one is the natural continuation of — already uses), so the
 * conversion journey reads as one continuous experience rather than a
 * visual hand-off into a plainer page. The form itself gains calm
 * visual grouping (business identity / contact / about) via spacing
 * only — no new section headings/copy invented, no fields added.
 */

import PropTypes from 'prop-types';
import { useForm, Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Handshake } from 'lucide-react';
import { Input, Textarea } from '@desavii/ui/components/form-controls';
import { Button, Card, Badge } from '@desavii/ui/components/primitives';
import {
  Alert,
  Skeleton,
  ErrorState,
} from '@desavii/ui/components/feedback-overlays';
import { Container, Stack, Inline } from '@desavii/ui/components/layout';
import EmailVerificationNotice from '../../../../components/EmailVerificationNotice/EmailVerificationNotice.jsx';
import EditorialPageHero from '../../../../components/EditorialPageHero/EditorialPageHero.jsx';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import useNoIndex from '../../../../seo/useNoIndex.js';
import { submitPartnerApplication } from '../../../../api/partners.js';
import { getApiErrorSummary } from '../../../../utils/apiErrorFeedback.js';
import getLocalizedTranslation from '../../../listings/utils/getLocalizedTranslation.js';
import onboardingKeys from '../../constants/queryKeys.js';
import { useMyApplicationsQuery } from '../../queries/useMyApplicationsQuery.js';
import { useApplicationQuery } from '../../queries/useApplicationQuery.js';
import { useCreateApplicationMutation } from '../../mutations/useCreateApplicationMutation.js';
import { useUpdateApplicationMutation } from '../../mutations/useUpdateApplicationMutation.js';
import { useSubmitApplicationMutation } from '../../mutations/useSubmitApplicationMutation.js';
import styles from './PartnerApplicationPageContent.module.scss';

const IN_PROGRESS_STATUSES = ['DRAFT', 'PENDING', 'NEEDS_CHANGES'];
const EDITABLE_STATUSES = ['DRAFT', 'NEEDS_CHANGES'];
const REQUIRED_TO_SUBMIT = ['displayName', 'legalName', 'email', 'phone'];

const STATUS_BADGE_VARIANT = {
  DRAFT: 'neutral',
  PENDING: 'warning',
  NEEDS_CHANGES: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_PATTERN = /^https?:\/\/.+/i;

function ApplicationForm({
  defaultValues,
  readOnly,
  onSaveDraft,
  onSubmitForReview,
  isSaving,
  isSubmitting,
}) {
  const { t } = useTranslation();
  const {
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm({ defaultValues });

  const values = watch();
  const canSubmit = REQUIRED_TO_SUBMIT.every((field) =>
    Boolean(values[field]?.trim()),
  );

  return (
    <form onSubmit={handleSubmit(onSaveDraft)} noValidate>
      <Stack gap="4">
        <div className={styles.fieldGroup}>
          <Controller
            name="displayName"
            control={control}
            rules={{
              required: t('partnerOnboarding.fields.displayNameRequired'),
            }}
            render={({ field }) => (
              <Input
                label={t('partnerOnboarding.fields.displayNameLabel')}
                required
                disabled={readOnly}
                error={errors.displayName?.message}
                // eslint-disable-next-line react/jsx-props-no-spreading
                {...field}
              />
            )}
          />

          <Controller
            name="legalName"
            control={control}
            render={({ field }) => (
              <Input
                label={t('partnerOnboarding.fields.legalNameLabel')}
                disabled={readOnly}
                helperText={t('partnerOnboarding.fields.legalNameHelper')}
                // eslint-disable-next-line react/jsx-props-no-spreading
                {...field}
              />
            )}
          />
        </div>

        <div className={styles.fieldGroup}>
          <Inline gap="4" wrap>
            <Controller
              name="email"
              control={control}
              rules={{
                pattern: {
                  value: EMAIL_PATTERN,
                  message: t('partnerOnboarding.fields.emailInvalid'),
                },
              }}
              render={({ field }) => (
                <Input
                  type="email"
                  label={t('partnerOnboarding.fields.emailLabel')}
                  disabled={readOnly}
                  error={errors.email?.message}
                  // eslint-disable-next-line react/jsx-props-no-spreading
                  {...field}
                />
              )}
            />
            <Controller
              name="phone"
              control={control}
              render={({ field }) => (
                <Input
                  type="tel"
                  label={t('partnerOnboarding.fields.phoneLabel')}
                  disabled={readOnly}
                  // eslint-disable-next-line react/jsx-props-no-spreading
                  {...field}
                />
              )}
            />
          </Inline>

          <Controller
            name="website"
            control={control}
            rules={{
              pattern: {
                value: URL_PATTERN,
                message: t('partnerOnboarding.fields.websiteInvalid'),
              },
            }}
            render={({ field }) => (
              <Input
                type="url"
                label={t('partnerOnboarding.fields.websiteLabel')}
                disabled={readOnly}
                placeholder="https://"
                error={errors.website?.message}
                // eslint-disable-next-line react/jsx-props-no-spreading
                {...field}
              />
            )}
          />
        </div>

        <div className={styles.fieldGroup}>
          <Controller
            name="description"
            control={control}
            render={({ field }) => (
              <Textarea
                label={t('partnerOnboarding.fields.descriptionLabel')}
                disabled={readOnly}
                rows={5}
                // eslint-disable-next-line react/jsx-props-no-spreading
                {...field}
              />
            )}
          />
        </div>

        {!readOnly && (
          <Inline gap="3" wrap>
            <Button type="submit" variant="secondary" loading={isSaving}>
              {t('partnerOnboarding.actions.saveDraft')}
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={isSubmitting}
              disabled={!canSubmit}
              onClick={handleSubmit(onSubmitForReview)}
            >
              {t('partnerOnboarding.actions.submitForReview')}
            </Button>
          </Inline>
        )}
        {!readOnly && !canSubmit && (
          <p className={styles.hint}>
            {t('partnerOnboarding.status.submitRequiredFieldsHint')}
          </p>
        )}
      </Stack>
    </form>
  );
}

ApplicationForm.propTypes = {
  defaultValues: PropTypes.shape({
    displayName: PropTypes.string,
    legalName: PropTypes.string,
    email: PropTypes.string,
    phone: PropTypes.string,
    website: PropTypes.string,
    description: PropTypes.string,
  }).isRequired,
  readOnly: PropTypes.bool.isRequired,
  onSaveDraft: PropTypes.func.isRequired,
  onSubmitForReview: PropTypes.func.isRequired,
  isSaving: PropTypes.bool.isRequired,
  isSubmitting: PropTypes.bool.isRequired,
};

// P1.3 (Master Roadmap): `description` moved from a flat column to
// `partner_translations` (localized) — resolved here via the shared
// `getLocalizedTranslation` util (same one the public company page
// uses), never a raw `application.description` field, which no longer
// exists on the response at all.
function toFormValues(application, locale) {
  return {
    displayName: application?.display_name ?? '',
    legalName: application?.legal_name ?? '',
    email: application?.email ?? '',
    phone: application?.phone ?? '',
    website: application?.website ?? '',
    description:
      getLocalizedTranslation(application?.translations, locale)?.description ??
      '',
  };
}

export default function PartnerApplicationPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  useNoIndex();

  const applicationsQuery = useMyApplicationsQuery();
  const applications = applicationsQuery.data ?? [];
  const inProgressSummary = applications.find((application) =>
    IN_PROGRESS_STATUSES.includes(application.verification_status),
  );
  const hasRejected = applications.some(
    (application) => application.verification_status === 'REJECTED',
  );

  const applicationDetailQuery = useApplicationQuery(
    inProgressSummary?.partner_id,
    { enabled: Boolean(inProgressSummary) },
  );

  const createMutation = useCreateApplicationMutation();
  const updateMutation = useUpdateApplicationMutation(
    inProgressSummary?.partner_id,
  );
  const submitMutation = useSubmitApplicationMutation(
    inProgressSummary?.partner_id,
  );

  if (applicationsQuery.isPending) {
    return (
      <Container size="wide" className={styles.page}>
        <Skeleton variant="text" width="60%" />
      </Container>
    );
  }

  if (applicationsQuery.isError) {
    return (
      <Container size="wide" className={styles.page}>
        <ErrorState
          title={t('partnerOnboarding.error.title')}
          retryLabel={t('partnerOnboarding.error.retry')}
          onRetry={applicationsQuery.refetch}
        />
      </Container>
    );
  }

  const breadcrumbs = [
    { label: t('nav.home'), href: `/${locale}` },
    {
      label: t('partnerOnboarding.heading'),
      href: `/${locale}/partner/apply`,
    },
  ];

  async function handleCreate(values) {
    try {
      await createMutation.mutateAsync(values);
      showToast(t('partnerOnboarding.toast.createSuccess'), {
        variant: 'success',
      });
    } catch (err) {
      showToast(getApiErrorSummary(t, err), { variant: 'danger' });
    }
  }

  async function handleCreateAndSubmit(values) {
    try {
      const { data } = await createMutation.mutateAsync(values);
      await submitPartnerApplication(data.id);
      await queryClient.invalidateQueries({ queryKey: onboardingKeys.all });
      showToast(t('partnerOnboarding.toast.submitSuccess'), {
        variant: 'success',
      });
    } catch (err) {
      showToast(getApiErrorSummary(t, err), {
        variant: 'danger',
      });
    }
  }

  async function handleSaveDraft(values) {
    try {
      await updateMutation.mutateAsync(values);
      showToast(t('partnerOnboarding.toast.draftSaved'), {
        variant: 'success',
      });
    } catch (err) {
      showToast(getApiErrorSummary(t, err), { variant: 'danger' });
    }
  }

  async function handleSubmitForReview(values) {
    try {
      await updateMutation.mutateAsync(values);
      await submitMutation.mutateAsync();
      showToast(t('partnerOnboarding.toast.submitSuccess'), {
        variant: 'success',
      });
    } catch (err) {
      showToast(getApiErrorSummary(t, err), {
        variant: 'danger',
      });
    }
  }

  if (inProgressSummary) {
    const application = applicationDetailQuery.data;
    const status = inProgressSummary.verification_status;
    const readOnly = !EDITABLE_STATUSES.includes(status);

    return (
      <Container size="wide" className={styles.page}>
        <EditorialPageHero
          breadcrumbItems={breadcrumbs}
          heroSeed="partner-apply"
          icon={Handshake}
          title={t('partnerOnboarding.heading')}
          lead={t('partnerOnboarding.lead')}
        />
        <EmailVerificationNotice />
        <Card padding="lg" elevated className={styles.formCard}>
          <Stack gap="4">
            <Inline justify="space-between" align="center" wrap>
              <strong className={styles.applicationName}>
                {inProgressSummary.display_name}
              </strong>
              <Badge
                variant={STATUS_BADGE_VARIANT[status] ?? 'neutral'}
                label={t(`partnerOnboarding.status.${status}`)}
              />
            </Inline>

            {status === 'PENDING' && (
              <Alert variant="info">
                {t('partnerOnboarding.status.pendingNotice')}
              </Alert>
            )}
            {status === 'NEEDS_CHANGES' && application?.review_note && (
              <Alert variant="warning">
                <strong>{t('partnerOnboarding.status.reviewNoteLabel')}</strong>
                <p>{application.review_note}</p>
              </Alert>
            )}

            {applicationDetailQuery.isPending ? (
              <Skeleton variant="text" width="100%" />
            ) : (
              <ApplicationForm
                defaultValues={toFormValues(application, locale)}
                readOnly={readOnly}
                onSaveDraft={(values) => handleSaveDraft(values)}
                onSubmitForReview={(values) => handleSubmitForReview(values)}
                isSaving={updateMutation.isPending}
                isSubmitting={
                  updateMutation.isPending || submitMutation.isPending
                }
              />
            )}
          </Stack>
        </Card>
      </Container>
    );
  }

  return (
    <Container size="wide" className={styles.page}>
      <EditorialPageHero
        breadcrumbItems={breadcrumbs}
        heroSeed="partner-apply"
        icon={Handshake}
        title={t('partnerOnboarding.heading')}
        lead={t('partnerOnboarding.lead')}
      />
      {hasRejected && (
        <Alert variant="info">
          {t('partnerOnboarding.status.rejectedNotice')}
        </Alert>
      )}
      <EmailVerificationNotice />
      <Card padding="lg" elevated className={styles.formCard}>
        <ApplicationForm
          defaultValues={toFormValues(null)}
          readOnly={false}
          onSaveDraft={(values) => handleCreate(values)}
          onSubmitForReview={(values) => handleCreateAndSubmit(values)}
          isSaving={createMutation.isPending}
          isSubmitting={createMutation.isPending}
        />
      </Card>
    </Container>
  );
}
