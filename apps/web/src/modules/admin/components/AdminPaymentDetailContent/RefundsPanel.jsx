/** Every refund of one payment. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import useAdminFormat, { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminTable from '../shared/AdminTable.jsx';

export default function RefundsPanel({ refunds }) {
  const { t } = useTranslation();
  const { formatAmount, formatDate } = useAdminFormat();
  const heading = t('payments.summary.refundsHeading');

  const columns = [
    { key: 'refund_reference', header: t('payments.summary.reference') },
    {
      key: 'created',
      header: t('admin.payments.table.created'),
      isNoWrap: true,
      render: (refund) => formatDate(refund.created_at),
    },
    {
      key: 'reason',
      header: t('admin.payments.detail.refundReason'),
      render: (refund) => refund.reason || EMPTY_VALUE,
    },
    {
      key: 'amount',
      header: t('admin.payments.detail.refundAmountLabel'),
      align: 'right',
      isNoWrap: true,
      render: (refund) => formatAmount(refund.amount, refund.currency),
    },
  ];

  return (
    <AdminPanel title={heading} isFlush>
      <AdminTable
        caption={heading}
        columns={columns}
        rows={refunds}
        query={{ isPending: false }}
        emptyTitle={t('admin.payments.detail.noRefunds')}
        isFramed={false}
      />
    </AdminPanel>
  );
}

RefundsPanel.propTypes = {
  refunds: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.number.isRequired,
      refund_reference: PropTypes.string.isRequired,
      amount: PropTypes.string.isRequired,
      currency: PropTypes.string.isRequired,
      reason: PropTypes.string,
      created_at: PropTypes.string,
    }),
  ).isRequired,
};
