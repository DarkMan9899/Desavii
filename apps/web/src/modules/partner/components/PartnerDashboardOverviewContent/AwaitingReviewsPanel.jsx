/** What guests say about the company, and the newest reviews left unanswered. */

import { useTranslation } from 'react-i18next';
import { Star } from 'lucide-react';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { useCompanyReviewsQuery } from '../../../reviews/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import styles from './AwaitingReviewsPanel.module.scss';

const PREFIX = 'partner.dashboard.reviews';
const SHOWN = 3;
const ICON_SIZE = 16;

export default function AwaitingReviewsPanel() {
  const { t } = useTranslation();
  const { formatNumber } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const { activePartnerId } = usePartnerContext();
  const query = useCompanyReviewsQuery({
    partnerId: activePartnerId,
    replyStatus: 'awaiting',
    limit: SHOWN,
  });
  const [page] = query.data?.pages ?? [];

  return (
    <Panel
      title={t(`${PREFIX}.heading`)}
      actions={
        <TextLink href={partnerHref('reviews')}>
          {t(`${PREFIX}.viewAll`)}
        </TextLink>
      }
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={query.refetch}
      emptyText={
        page?.meta.review_count === 0 ? t(`${PREFIX}.empty`) : undefined
      }
    >
      {page && (
        <>
          <p className={styles.rating}>
            <Star size={ICON_SIZE} aria-hidden="true" />
            {t(`${PREFIX}.rating`, {
              rating: formatNumber(page.meta.rating_average),
              value: formatNumber(page.meta.review_count),
            })}
          </p>
          {page.results.length === 0 ? (
            <p className={styles.note}>{t(`${PREFIX}.allAnswered`)}</p>
          ) : (
            <>
              <p className={styles.note}>
                <TextLink
                  href={partnerHref('reviews', { replyStatus: 'awaiting' })}
                >
                  {t(`${PREFIX}.awaiting`, {
                    value: formatNumber(page.meta.awaiting_reply),
                  })}
                </TextLink>
              </p>
              <ul className={styles.reviews}>
                {page.results.map((review) => (
                  <li key={review.id}>
                    <span className={styles.head}>
                      {t('partner.reviews.stars', {
                        value: formatNumber(review.rating),
                      })}
                      {' · '}
                      {review.listing_title}
                    </span>
                    <span className={styles.text}>
                      {review.title || review.content}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </Panel>
  );
}
