/**
 * AdminPaymentDetailContent — `/:locale/admin/payments/:id`. The payment
 * with its refunds, the booking it belongs to, and issuing a refund. While online payments are
 * switched off a refund cannot be issued, and the page says why.
 */

import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import {
  usePaymentQuery,
  usePaymentsConfigQuery,
} from '../../../payments/index.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import ActionButton from '../shared/ActionButton.jsx';
import AdminRecordFallback from '../shared/AdminRecordFallback.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import DetailColumns from '../shared/DetailColumns.jsx';
import DetailList from '../shared/DetailList.jsx';
import PaymentsPausedNotice from '../shared/PaymentsPausedNotice.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import PaymentPanel from './PaymentPanel.jsx';
import RefundDialog from './RefundDialog.jsx';
import RefundsPanel from './RefundsPanel.jsx';

const REFUNDABLE_STATUSES = ['SUCCEEDED', 'PARTIALLY_REFUNDED'];

export default function AdminPaymentDetailContent() {
  const { t } = useTranslation();
  const { id } = useParams();
  const { permissions } = useAuth();
  const { formatDateTime } = useAdminFormat();
  const query = usePaymentQuery(Number(id));
  const { data: paymentsConfig } = usePaymentsConfigQuery();
  const [isRefunding, setIsRefunding] = useState(false);
  const closeDialog = useCallback(() => setIsRefunding(false), []);
  const payment = query.data;
  const text = (key, values) => t(`admin.payments.detail.${key}`, values);
  const trail = [{ label: t('admin.payments.heading'), path: 'payments' }];

  if (!payment) {
    return (
      <AdminRecordFallback
        trail={trail}
        query={query}
        errorTitle={text('error.title')}
      />
    );
  }

  const isPaused = Boolean(paymentsConfig && !paymentsConfig.enabled);
  const isRefundable =
    permissions.includes('payment.refund') &&
    REFUNDABLE_STATUSES.includes(payment.status);

  return (
    <AdminPage
      title={text('heading', { reference: payment.payment_reference })}
      trail={trail}
      actions={
        isRefundable && !isPaused ? (
          <ActionButton
            action={{
              label: text('refundAction'),
              run: () => setIsRefunding(true),
            }}
            size="md"
          />
        ) : undefined
      }
    >
      {isPaused && <PaymentsPausedNotice />}
      {isPaused && isRefundable && (
        <Alert variant="info" title={text('refundPaused.title')}>
          {text('refundPaused.description')}
        </Alert>
      )}
      <DetailColumns
        aside={
          <AdminPanel title={text('record')}>
            <DetailList
              items={[
                {
                  label: t('admin.payments.table.booking'),
                  value: (
                    <RecordLink kind="booking" id={payment.booking_id}>
                      {t('admin.payments.table.bookingLink', {
                        id: payment.booking_id,
                      })}
                    </RecordLink>
                  ),
                },
                {
                  label: t('admin.payments.table.created'),
                  value: formatDateTime(payment.created_at),
                },
                {
                  label: text('updated'),
                  value: formatDateTime(payment.updated_at),
                },
              ]}
            />
          </AdminPanel>
        }
      >
        <PaymentPanel payment={payment} />
        {payment.refunds.length > 0 && (
          <RefundsPanel refunds={payment.refunds} />
        )}
      </DetailColumns>
      {isRefunding && <RefundDialog payment={payment} onClose={closeDialog} />}
    </AdminPage>
  );
}
