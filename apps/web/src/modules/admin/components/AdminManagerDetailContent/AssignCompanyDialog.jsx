/** Puts one more company under a manager's care. */

import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { useAssignCompanyMutation } from '../../../managers/index.js';
import { useAdminPartnersQuery } from '../../queries/useAdminPartnersQuery.js';
import RecordPickerDialog from '../shared/RecordPickerDialog.jsx';

export default function AssignCompanyDialog({
  managerUserId,
  assignedPartnerIds,
  onClose,
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [keyword, setKeyword] = useState('');
  const partnersQuery = useAdminPartnersQuery({ keyword });
  const assignMutation = useAssignCompanyMutation();

  const options = useMemo(
    () =>
      (partnersQuery.data?.pages[0]?.results ?? []).map((partner) => ({
        id: partner.id,
        name: partner.display_name,
        detail: partner.email,
        unavailableNote: assignedPartnerIds.includes(partner.id)
          ? t('admin.managerDetail.alreadyAssigned')
          : undefined,
      })),
    [partnersQuery.data, assignedPartnerIds, t],
  );

  return (
    <RecordPickerDialog
      isOpen
      onClose={onClose}
      title={t('admin.managerDetail.assignHeading')}
      description={t('admin.managerDetail.assignDescription')}
      searchLabel={t('admin.partners.filters.keywordLabel')}
      searchPlaceholder={t('admin.partners.filters.keywordPlaceholder')}
      keyword={keyword}
      onSearch={setKeyword}
      query={partnersQuery}
      options={options}
      emptyText={t('admin.partners.empty.title')}
      confirmLabel={t('admin.managerDetail.assignAction')}
      onConfirm={async (partner) => {
        await assignMutation.mutateAsync({
          userId: managerUserId,
          partnerId: partner.id,
        });
        showToast(t('admin.managerDetail.assignSuccess'), {
          variant: 'success',
        });
      }}
    />
  );
}

AssignCompanyDialog.propTypes = {
  managerUserId: PropTypes.number.isRequired,
  assignedPartnerIds: PropTypes.arrayOf(PropTypes.number).isRequired,
  onClose: PropTypes.func.isRequired,
};
