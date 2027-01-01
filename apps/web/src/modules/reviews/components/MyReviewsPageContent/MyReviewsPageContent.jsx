/** `/:locale/account/reviews` — everything the customer wrote about places. */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { Star } from 'lucide-react';
import {
  EmptyState,
  ErrorState,
  Skeleton,
} from '@desavii/ui/components/feedback-overlays';
import AccountPage from '../../../../components/AccountPage/AccountPage.jsx';
import ListFooter from '../../../../components/workspace/ListFooter.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { useMyReviewsQuery } from '../../queries/useMyReviewsQuery.js';
import MyReviewCard from './MyReviewCard.jsx';
import styles from './MyReviewsPageContent.module.scss';

const SKELETON_IDS = ['first', 'second'];
const SKELETON_HEIGHT = 180;
const ICON_SIZE = 40;

export default function MyReviewsPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const navigate = useNavigate();
  const query = useMyReviewsQuery();
  const reviews = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );
  // The trips a review can be written about.
  const completedHref = `/${locale}/account/bookings?group=past&status=COMPLETED`;

  function renderContent() {
    if (query.isPending) {
      return SKELETON_IDS.map((id) => (
        <Skeleton key={id} variant="rect" height={SKELETON_HEIGHT} />
      ));
    }
    if (query.isError && reviews.length === 0) {
      return (
        <ErrorState
          title={t('reviews.list.errorTitle')}
          headingLevel={2}
          retryLabel={t('reviews.list.errorRetry')}
          onRetry={query.refetch}
        />
      );
    }
    if (reviews.length === 0) {
      return (
        <EmptyState
          illustration={<Star size={ICON_SIZE} />}
          title={t('reviews.mine.emptyTitle')}
          headingLevel={2}
          description={t('reviews.mine.emptyDescription')}
          actionLabel={t('reviews.mine.openPast')}
          onAction={() => navigate(completedHref)}
        />
      );
    }
    return (
      <>
        <ul className={styles.list}>
          {reviews.map((review) => (
            <li key={review.id}>
              <MyReviewCard review={review} />
            </li>
          ))}
        </ul>
        <ListFooter query={query} count={reviews.length} />
      </>
    );
  }

  return (
    <AccountPage
      title={t('account.nav.reviews')}
      description={t('reviews.mine.description')}
      actions={
        reviews.length > 0 && (
          <TextLink href={completedHref}>{t('reviews.mine.openPast')}</TextLink>
        )
      }
    >
      {renderContent()}
    </AccountPage>
  );
}
