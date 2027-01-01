/**
 * One queue on the Dashboard: how much waits, the records that have waited
 * longest, and the way to all of them.
 */

import { useId } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { CircleCheck } from 'lucide-react';
import { Card } from '@desavii/ui/components/primitives';
import { ErrorState, Skeleton } from '@desavii/ui/components/feedback-overlays';
import RecordRows from '../../../../components/workspace/RecordRows.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { QUEUE_PREVIEW_SIZE } from '../../constants/queues.js';
import styles from './QueueCard.module.scss';

const ICON_SIZE = 20;
const HEADING_LEVEL = 4;
// The shape of a row still loading: a name, a date, each one line high.
const NAME_WIDTH = '10rem';
const DETAIL_WIDTH = '5rem';
const LINE = '1lh';

/** As many rows as will come, so that nothing moves when they do. */
const loadingRows = (count) =>
  Array.from({ length: Math.min(count, QUEUE_PREVIEW_SIZE) }, (_, index) => ({
    key: index,
    name: <Skeleton width={NAME_WIDTH} height={LINE} />,
    detail: <Skeleton width={DETAIL_WIDTH} height={LINE} />,
  }));

export default function QueueCard({
  Icon,
  title,
  count,
  countLabel,
  href,
  query,
  toRow,
}) {
  const { t } = useTranslation();
  const { formatNumber } = useWorkspaceFormat();
  const titleId = useId();
  const isEmpty = count === 0;
  const records = query.data?.pages[0].results ?? [];

  return (
    <Card
      as="section"
      padding="none"
      aria-labelledby={titleId}
      className={
        isEmpty ? `${styles.card} ${styles['card--empty']}` : styles.card
      }
    >
      <div className={styles.header}>
        <span className={styles.icon}>
          <Icon size={ICON_SIZE} aria-hidden="true" />
        </span>
        <h3 id={titleId} className={styles.title}>
          {title}
        </h3>
      </div>
      <p className={styles.waiting}>
        <span className={styles.count}>{formatNumber(count)}</span>
        <span>{countLabel}</span>
      </p>
      <div className={styles.records}>
        {isEmpty && (
          <p className={styles.clear}>
            <CircleCheck size={ICON_SIZE} aria-hidden="true" />
            {t('moderator.dashboard.queues.clear')}
          </p>
        )}
        {!isEmpty && query.isPending && (
          <div aria-hidden="true">
            <RecordRows rows={loadingRows(count)} />
          </div>
        )}
        {!isEmpty && query.isError && (
          <ErrorState
            title={t('workspace.common.loadError')}
            headingLevel={HEADING_LEVEL}
            retryLabel={t('workspace.common.retry')}
            onRetry={query.refetch}
          />
        )}
        {!isEmpty && records.length > 0 && (
          <RecordRows rows={records.map(toRow)} />
        )}
      </div>
      <div className={styles.footer}>
        <TextLink href={href}>
          {t(
            isEmpty
              ? 'moderator.dashboard.queues.openList'
              : 'moderator.dashboard.queues.openQueue',
          )}
          <span className={styles.hidden}>: {title}</span>
        </TextLink>
      </div>
    </Card>
  );
}

QueueCard.propTypes = {
  Icon: PropTypes.elementType.isRequired,
  title: PropTypes.string.isRequired,
  count: PropTypes.number.isRequired,
  // What the number counts.
  countLabel: PropTypes.string.isRequired,
  href: PropTypes.string.isRequired,
  // The longest waiting; not asked for while nothing waits.
  query: PropTypes.shape({
    data: PropTypes.shape({
      pages: PropTypes.arrayOf(
        PropTypes.shape({ results: PropTypes.arrayOf(PropTypes.shape({})) }),
      ),
    }),
    isPending: PropTypes.bool,
    isError: PropTypes.bool,
    refetch: PropTypes.func,
  }).isRequired,
  toRow: PropTypes.func.isRequired,
};
