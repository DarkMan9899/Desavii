/**
 * The application the person has in progress: to edit while it is theirs,
 * to read while the platform reviews it.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import { Badge } from '@desavii/ui/components/primitives';
import { Stack } from '@desavii/ui/components/layout';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import { toFormValues } from '../../constants/applicationForm.js';
import { useApplicationQuery } from '../../queries/useApplicationQuery.js';
import ApplicationForm from './ApplicationForm.jsx';

const PREFIX = 'partnerOnboarding';
const STATUS_VARIANT = {
  DRAFT: 'neutral',
  PENDING: 'warning',
  NEEDS_CHANGES: 'warning',
};

export default function ApplicationInProgress({ summary }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const query = useApplicationQuery(summary.partner_id);
  const status = summary.verification_status;
  const isUnderReview = status === 'PENDING';
  const application = query.data;
  const isReady = Boolean(application);
  const note = status === 'NEEDS_CHANGES' && application?.review_note;

  return (
    <Stack gap="6">
      <Panel
        title={summary.display_name}
        actions={
          <Badge
            variant={STATUS_VARIANT[status]}
            label={t(`${PREFIX}.status.${status}`)}
          />
        }
        isLoading={query.isPending}
        // A form without what was saved would overwrite it when saved.
        isError={query.isError && !isReady}
        onRetry={query.refetch}
      >
        <Stack gap="4">
          {isUnderReview && (
            <Alert variant="info">{t(`${PREFIX}.status.pendingNotice`)}</Alert>
          )}
          {note && (
            <Alert
              variant="warning"
              title={t(`${PREFIX}.status.reviewNoteLabel`)}
            >
              {note}
            </Alert>
          )}
          {isUnderReview ? (
            <DetailList
              items={Object.entries(toFormValues(application, locale)).map(
                ([name, value]) => ({
                  label: t(`${PREFIX}.fields.${name}Label`),
                  value,
                  isWide: name === 'description',
                }),
              )}
            />
          ) : (
            !note && t(`${PREFIX}.status.draftNotice`)
          )}
        </Stack>
      </Panel>
      {isReady && !isUnderReview && (
        <ApplicationForm key={application.id} application={application} />
      )}
    </Stack>
  );
}

ApplicationInProgress.propTypes = {
  // From `GET /partners/applications`.
  summary: PropTypes.shape({
    partner_id: PropTypes.number.isRequired,
    display_name: PropTypes.string.isRequired,
    verification_status: PropTypes.string.isRequired,
  }).isRequired,
};
