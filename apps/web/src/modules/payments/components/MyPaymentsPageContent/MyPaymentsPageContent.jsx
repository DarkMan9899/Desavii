/**
 * MyPaymentsPageContent — `/:locale/account/payments`: what the customer
 * paid, each payment with a link to its booking. Not in the account's menu
 * while online payments are off.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { PriceTag } from '@desavii/ui/components/data-display';
import {
  EmptyState,
  ErrorState,
  Skeleton,
} from '@desavii/ui/components/feedback-overlays';
import { Card } from '@desavii/ui/components/primitives';
import AccountPage from '../../../../components/AccountPage/AccountPage.jsx';
import ListFooter from '../../../../components/workspace/ListFooter.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { useMyPaymentsQuery } from '../../queries/useMyPaymentsQuery.js';
import PaymentStatusBadge from '../PaymentStatusBadge/PaymentStatusBadge.jsx';
import styles from './MyPaymentsPageContent.module.scss';

const SKELETON_HEIGHT = 320;

export default function MyPaymentsPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatDate } = useWorkspaceFormat();
  const query = useMyPaymentsQuery();
  const payments = query.data?.pages.flatMap((page) => page.results) ?? [];
  const isFailed = query.isError && payments.length === 0;

  return (
    <AccountPage title={t('payments.list.heading')}>
      {query.isPending && <Skeleton variant="rect" height={SKELETON_HEIGHT} />}
      {isFailed && (
        <ErrorState
          title={t('payments.list.error.title')}
          retryLabel={t('payments.list.error.retry')}
          onRetry={query.refetch}
          headingLevel={2}
        />
      )}
      {query.isSuccess && payments.length === 0 && (
        <EmptyState
          title={t('payments.list.empty.title')}
          description={t('payments.list.empty.description')}
          headingLevel={2}
        />
      )}
      {payments.length > 0 && (
        <ul className={styles.payments}>
          {payments.map((payment) => (
            <li key={payment.id}>
              <Card as="div" padding="lg" className={styles.payment}>
                <PaymentStatusBadge status={payment.status} />
                <PriceTag
                  locale={locale}
                  amount={payment.total_amount}
                  currencyCode={payment.currency}
                />
                <p className={styles.reference}>
                  <span>{payment.payment_reference}</span>
                  {' · '}
                  <span>{formatDate(payment.created_at)}</span>
                </p>
                <TextLink
                  href={`/${locale}/account/bookings/${payment.booking_id}`}
                >
                  {t('payments.list.viewBooking')}
                </TextLink>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {!isFailed && <ListFooter query={query} count={payments.length} />}
    </AccountPage>
  );
}
