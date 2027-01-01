/** What was paid, how, and what became of it. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import { SimulatedPaymentNotice } from '../../../payments/index.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import DetailList from '../shared/DetailList.jsx';

export default function PaymentPanel({ payment }) {
  const { t } = useTranslation();
  const { formatAmount, formatDateTime } = useAdminFormat();
  const amount = (value) => formatAmount(value, payment.currency);

  const items = [
    {
      label: t('admin.payments.table.status'),
      value: <AdminStatusBadge kind="payment" status={payment.status} />,
    },
    { label: t('payments.summary.total'), value: amount(payment.total_amount) },
    {
      label: t('payments.summary.provider'),
      value: t(`payments.provider.${payment.provider}`, {
        defaultValue: payment.provider,
      }),
    },
    {
      label: t('payments.summary.paidAt'),
      value: payment.succeeded_at
        ? formatDateTime(payment.succeeded_at)
        : t('payments.summary.notYet'),
    },
  ];
  if (Number(payment.refunded_amount) > 0) {
    items.push({
      label: t('payments.summary.refundableRemaining'),
      value: amount(payment.refundable_amount),
    });
  }
  if (payment.failure_message) {
    items.push({
      label: t('admin.payments.detail.failure'),
      value: payment.failure_message,
      isWide: true,
    });
  }

  return (
    <AdminPanel title={t('admin.payments.detail.payment')}>
      <Stack gap="4">
        <DetailList items={items} />
        {payment.is_simulated && <SimulatedPaymentNotice />}
      </Stack>
    </AdminPanel>
  );
}

PaymentPanel.propTypes = {
  payment: PropTypes.shape({
    status: PropTypes.string.isRequired,
    provider: PropTypes.string,
    currency: PropTypes.string,
    total_amount: PropTypes.string,
    refunded_amount: PropTypes.string,
    refundable_amount: PropTypes.string,
    succeeded_at: PropTypes.string,
    failure_message: PropTypes.string,
    is_simulated: PropTypes.bool,
  }).isRequired,
};
