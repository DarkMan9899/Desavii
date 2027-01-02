/** Whether guests see a company, how many listings it has, and hiding it. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import usePartnerModerationAction from '../../hooks/usePartnerModerationAction.js';
import SuspendCompanyDialog from '../shared/SuspendCompanyDialog.jsx';
import { companyVisibility } from '../../utils/companyVisibility.js';
import ActionButton from '../shared/ActionButton.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import DetailList from '../shared/DetailList.jsx';

export default function CompanyVisibilityPanel({ partner }) {
  const { t } = useTranslation();
  const { formatNumber } = useAdminFormat();
  const { getModerationAction, suspending, suspend, cancelSuspension } =
    usePartnerModerationAction();

  return (
    <AdminPanel
      title={t('admin.partnerDetail.moderation.heading')}
      actions={<ActionButton action={getModerationAction(partner)} />}
    >
      <DetailList
        items={[
          {
            label: t('admin.partners.table.moderation'),
            value: (
              <AdminStatusBadge
                kind="partnerModeration"
                status={companyVisibility(partner)}
              />
            ),
          },
          ...(partner.suspension_reason
            ? [
                {
                  label: t('admin.partnerDetail.moderation.reasonLabel'),
                  value: partner.suspension_reason,
                  isWide: true,
                },
              ]
            : []),
          {
            label: t('admin.partnerDetail.stats.totalListings'),
            value: formatNumber(partner.total_listing_count),
          },
          {
            label: t('admin.partnerDetail.stats.publishedListings'),
            value: formatNumber(partner.published_listing_count),
          },
        ]}
      />
      {suspending && (
        <SuspendCompanyDialog
          company={suspending}
          onSuspend={suspend}
          onClose={cancelSuspension}
        />
      )}
    </AdminPanel>
  );
}

CompanyVisibilityPanel.propTypes = {
  partner: PropTypes.shape({
    moderation_status: PropTypes.string.isRequired,
    standing: PropTypes.string,
    suspension_reason: PropTypes.string,
    total_listing_count: PropTypes.number,
    published_listing_count: PropTypes.number,
  }).isRequired,
};
