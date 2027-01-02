/** The state of a company's application, and the decisions open on it. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import useApplicationReview from '../../hooks/useApplicationReview.jsx';
import ActionButtons from '../shared/ActionButtons.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import DetailList from '../shared/DetailList.jsx';

export default function PartnerReviewPanel({ partner }) {
  const { t } = useTranslation();
  const { getActions, dialog } = useApplicationReview();
  const actions = getActions(partner);

  return (
    <AdminPanel
      title={t('admin.partnerDetail.verification.heading')}
      actions={
        actions.length > 0 && <ActionButtons actions={actions} align="start" />
      }
    >
      <DetailList
        items={[
          {
            label: t('admin.partners.table.verification'),
            value: (
              <AdminStatusBadge
                kind="partnerVerification"
                status={partner.verification_status}
              />
            ),
          },
          ...(partner.review_note
            ? [
                {
                  label: t('admin.partnerDetail.verification.reviewNoteLabel'),
                  value: partner.review_note,
                  isWide: true,
                },
              ]
            : []),
        ]}
      />
      {dialog}
    </AdminPanel>
  );
}

PartnerReviewPanel.propTypes = {
  partner: PropTypes.shape({
    id: PropTypes.number.isRequired,
    display_name: PropTypes.string.isRequired,
    verification_status: PropTypes.string.isRequired,
    review_note: PropTypes.string,
  }).isRequired,
};
