/**
 * A list of records in a card: loading, empty, failed and "more to load"
 * states around the shared `DataTable`. Rows already on screen stay there
 * when only the next page fails to load.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Card } from '@desavii/ui/components/primitives';
import { DataTable } from '@desavii/ui/components/dashboard';
import { ErrorState } from '@desavii/ui/components/feedback-overlays';
import ListFooter, { listQueryShape } from './ListFooter.jsx';
import styles from './RecordTable.module.scss';

export default function RecordTable({
  caption,
  columns,
  rows,
  query,
  rowKey = 'id',
  emptyTitle,
  emptyDescription = undefined,
  isFramed = true,
}) {
  const { t } = useTranslation();
  // Under the page's own heading, or under the panel's.
  const headingLevel = isFramed ? 2 : 3;
  const { isPending = false, isError = false, refetch } = query;

  if (isError && rows.length === 0) {
    const errorState = (
      <ErrorState
        title={t('workspace.common.loadError')}
        headingLevel={headingLevel}
        retryLabel={t('workspace.common.retry')}
        onRetry={refetch}
      />
    );
    return isFramed ? <Card padding="lg">{errorState}</Card> : errorState;
  }

  /** What can be done with a row stands at its end and never scrolls away. */
  const placeActions = (column) =>
    column.key === 'actions'
      ? {
          ...column,
          header: (
            <span className={styles.hidden}>
              {t('workspace.common.actions')}
            </span>
          ),
          align: 'right',
          isPinned: true,
        }
      : column;

  const table = (
    <>
      <DataTable
        caption={caption}
        columns={columns.map(placeActions)}
        rows={rows}
        rowKey={rowKey}
        isLoading={isPending}
        emptyTitle={emptyTitle}
        emptyDescription={emptyDescription}
        emptyHeadingLevel={headingLevel}
        dense
        isStacked
      />
      <ListFooter query={query} count={rows.length} />
    </>
  );
  return isFramed ? <Card padding="none">{table}</Card> : table;
}

RecordTable.propTypes = {
  caption: PropTypes.string.isRequired,
  // As `DataTable` takes them; the one with the key `actions` goes last.
  // eslint-disable-next-line react/forbid-prop-types -- validated by DataTable itself
  columns: PropTypes.array.isRequired,
  // eslint-disable-next-line react/forbid-prop-types -- row shape is caller-defined
  rows: PropTypes.arrayOf(PropTypes.object).isRequired,
  // What React Query returned for these rows.
  query: listQueryShape.isRequired,
  rowKey: PropTypes.oneOfType([PropTypes.string, PropTypes.func]),
  emptyTitle: PropTypes.string.isRequired,
  emptyDescription: PropTypes.string,
  // `false` inside a panel, which is already a card.
  isFramed: PropTypes.bool,
};
