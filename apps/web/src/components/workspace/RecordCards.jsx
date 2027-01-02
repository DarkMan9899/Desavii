/**
 * Records that read as text (reviews, messages) rather than as rows of a
 * table: one card each, with the same loading, empty, failed and "more to
 * load" states as `RecordTable`.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Card } from '@desavii/ui/components/primitives';
import {
  EmptyState,
  ErrorState,
  Skeleton,
} from '@desavii/ui/components/feedback-overlays';
import ListFooter, { listQueryShape } from './ListFooter.jsx';
import styles from './RecordCards.module.scss';

const SKELETON_LINES = 4;
const HEADING_LEVEL = 2;

export default function RecordCards({
  label,
  rows,
  query,
  emptyTitle,
  emptyDescription = undefined,
  renderCard,
}) {
  const { t } = useTranslation();

  if (rows.length === 0) {
    return (
      <Card padding="lg">
        {query.isPending && <Skeleton variant="text" count={SKELETON_LINES} />}
        {query.isError && (
          <ErrorState
            title={t('workspace.common.loadError')}
            headingLevel={HEADING_LEVEL}
            retryLabel={t('workspace.common.retry')}
            onRetry={query.refetch}
          />
        )}
        {!query.isPending && !query.isError && (
          <EmptyState
            title={emptyTitle}
            description={emptyDescription}
            headingLevel={HEADING_LEVEL}
          />
        )}
      </Card>
    );
  }

  return (
    <div>
      <ul aria-label={label} className={styles.cards}>
        {rows.map((row) => (
          <li key={row.id}>
            <Card padding="lg">{renderCard(row)}</Card>
          </li>
        ))}
      </ul>
      <ListFooter query={query} count={rows.length} />
    </div>
  );
}

RecordCards.propTypes = {
  label: PropTypes.string.isRequired,
  rows: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.number.isRequired }))
    .isRequired,
  query: listQueryShape.isRequired,
  emptyTitle: PropTypes.string.isRequired,
  emptyDescription: PropTypes.string,
  renderCard: PropTypes.func.isRequired,
};
