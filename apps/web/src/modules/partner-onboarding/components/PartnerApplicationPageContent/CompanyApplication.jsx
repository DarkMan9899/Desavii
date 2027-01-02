/**
 * The application of one company: to edit while it is its owner's — also
 * after it was returned or rejected — and to read otherwise. A rejected one
 * is corrected and sent again as the same company.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import { Badge } from '@desavii/ui/components/primitives';
import { Stack } from '@desavii/ui/components/layout';
import Panel from '../../../../components/workspace/Panel.jsx';
import {
  READ_ONLY_STATUSES,
  STATUS_VARIANTS,
} from '../../constants/applicationStatus.js';
import { useApplicationQuery } from '../../queries/useApplicationQuery.js';
import ApplicationDetails from './ApplicationDetails.jsx';
import ApplicationForm from './ApplicationForm.jsx';

const PREFIX = 'partnerOnboarding.status';
const NOTICE_VARIANTS = { PENDING: 'info', REJECTED: 'warning' };

/** What the reviewer wrote to the applicant; a rejection without it says so. */
function ReviewerNote({ status, note = null }) {
  const { t } = useTranslation();
  if (!note && status !== 'REJECTED') return null;
  return (
    <Alert
      variant="warning"
      title={t(
        status === 'REJECTED'
          ? `${PREFIX}.rejectionReasonLabel`
          : `${PREFIX}.reviewNoteLabel`,
      )}
    >
      {note || t(`${PREFIX}.noRejectionReason`)}
    </Alert>
  );
}

ReviewerNote.propTypes = {
  status: PropTypes.string.isRequired,
  note: PropTypes.string,
};

export default function CompanyApplication({ summary }) {
  const { t } = useTranslation();
  const query = useApplicationQuery(summary.partner_id);
  const status = summary.verification_status;
  const isReadOnly = READ_ONLY_STATUSES.includes(status);
  const application = query.data;

  return (
    <Stack gap="6">
      <Panel
        title={summary.display_name}
        actions={
          <Badge
            variant={STATUS_VARIANTS[status]}
            label={t(`${PREFIX}.${status}`)}
          />
        }
        isLoading={query.isPending}
        // A form without what was saved would overwrite it when saved.
        isError={query.isError && !application}
        onRetry={query.refetch}
      >
        {application && (
          <Stack gap="4">
            <Alert variant={NOTICE_VARIANTS[status] ?? 'info'}>
              {t(`${PREFIX}.notices.${status}`)}
            </Alert>
            {!isReadOnly && (
              <ReviewerNote status={status} note={application.review_note} />
            )}
            {application.moderation_status === 'FLAGGED' && (
              <Alert variant="warning">
                {t(`${PREFIX}.suspendedNotice`)}
                {application.suspension_reason && (
                  <>
                    {' '}
                    {t('workspace.companyStanding.suspensionReason', {
                      reason: application.suspension_reason,
                    })}
                  </>
                )}
              </Alert>
            )}
            {isReadOnly && <ApplicationDetails application={application} />}
          </Stack>
        )}
      </Panel>
      {application && !isReadOnly && (
        <ApplicationForm key={application.id} application={application} />
      )}
    </Stack>
  );
}

CompanyApplication.propTypes = {
  // From `GET /partners/applications`.
  summary: PropTypes.shape({
    partner_id: PropTypes.number.isRequired,
    display_name: PropTypes.string.isRequired,
    verification_status: PropTypes.string.isRequired,
  }).isRequired,
};
