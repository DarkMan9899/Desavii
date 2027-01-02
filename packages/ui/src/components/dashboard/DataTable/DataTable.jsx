/**
 * DataTable — COMPONENT_LIBRARY.md Part II §5 "Table", the first generic
 * table/list-with-columns primitive in this package (every prior list
 * page hand-rolled its own card grid) — a real `<table>` for correct
 * screen-reader semantics, columns config + optional per-column
 * `render`, and a "Load more" footer matching this app's established
 * cursor-pagination convention (`useAdminUsersQuery.js`'s own note)
 * rather than the unused `Pagination` primitive.
 *
 * Sprint L fix: row keys now go through an actual `rowKey` prop (string
 * field name or `(row, index) => key` function, defaulting to `'id'`)
 * instead of a hardcoded `row.id`. Several call sites (AI usage stats,
 * system health queues, AI moderation queue, CSV import preview) render
 * rows with no `id` field at all and were already passing `rowKey` —
 * silently dropped since this prop never existed, so every one of their
 * rows keyed to `undefined` and printed React's duplicate-key warning.
 *
 * Step A6.2 fix: a clickable row (`onRowClick`) is now keyboard-operable
 * — `tabIndex={0}` + `role="button"` + Enter/Space activation — found
 * live during Partner Analytics QA (its listing/promotion rows were the
 * first `onRowClick` consumers actually exercised by keyboard): the row
 * had a click handler but no way to reach or activate it without a
 * mouse. Scoped to only the `onRowClick` branch — a plain, non-clickable
 * row is unaffected.
 *
 * Phase 2.1 (Admin workspace), all optional: `caption` names the table for
 * assistive technology, `dense` suits long operational lists, and
 * `isStacked` turns each row into a labeled card below the tablet
 * breakpoint instead of scrolling sideways. The cards are made with CSS
 * `display`, which drops a table's native semantics in some browsers, so a
 * stacked table states its roles explicitly.
 *
 * Phase 03.5 (TD-205): a table that scrolls sideways with nothing focusable
 * in it is a tab stop itself, named after its caption (`useScrollStop`).
 */

import { useRef } from 'react';
import PropTypes from 'prop-types';
import Button from '../../primitives/Button/Button.jsx';
import Skeleton from '../../feedback-overlays/Skeleton/Skeleton.jsx';
import EmptyState from '../../feedback-overlays/EmptyState/EmptyState.jsx';
import useScrollStop from '../../../hooks/useScrollStop.js';
import styles from './DataTable.module.scss';

const SKELETON_ROW_COUNT = 5;

const classNames = (...names) => names.filter(Boolean).join(' ') || undefined;

function resolveRowKey(rowKey, row, rowIndex) {
  if (typeof rowKey === 'function') return rowKey(row, rowIndex);
  return row[rowKey] ?? rowIndex;
}

// A named region says what the tab stop is for; without a caption there is no
// name to give, and the box is only made reachable.
const scrollStopProps = (caption) => ({
  tabIndex: 0,
  ...(caption && { role: 'region', 'aria-label': caption }),
});

function rowRole(isClickable, isStacked) {
  if (isClickable) return 'button';
  return isStacked ? 'row' : undefined;
}

function handleRowKeyDown(event, row, onRowClick) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  // Space's default action is page scroll — only relevant once this row
  // is the thing being activated (Enter has no default to prevent here).
  event.preventDefault();
  onRowClick(row);
}

export default function DataTable({
  columns,
  rows,
  rowKey = 'id',
  isLoading = false,
  emptyTitle,
  emptyDescription = undefined,
  emptyHeadingLevel = 3,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore = undefined,
  loadMoreLabel = undefined,
  onRowClick = undefined,
  caption = undefined,
  dense = false,
  isStacked = false,
}) {
  const wrapperRef = useRef(null);
  const isScrollStop = useScrollStop(wrapperRef);
  const stackedRole = (role) => (isStacked ? role : undefined);
  const cellProps = (column) => ({
    role: stackedRole('cell'),
    'data-label':
      isStacked && typeof column.header === 'string' && column.header
        ? column.header
        : undefined,
  });

  return (
    <div
      ref={wrapperRef}
      className={styles.tableWrapper}
      // eslint-disable-next-line react/jsx-props-no-spreading -- a tab stop with a name only while needed, see `scrollStopProps`
      {...(isScrollStop && scrollStopProps(caption))}
    >
      <table
        role={stackedRole('table')}
        className={classNames(
          styles.table,
          dense && styles['table--dense'],
          isStacked && styles['table--stacked'],
        )}
      >
        {caption && <caption className={styles.caption}>{caption}</caption>}
        <thead role={stackedRole('rowgroup')}>
          <tr role={stackedRole('row')}>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                role={stackedRole('columnheader')}
                className={classNames(
                  column.align && styles[`align-${column.align}`],
                  column.isPinned && styles.pinned,
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role={stackedRole('rowgroup')}>
          {isLoading &&
            Array.from({ length: SKELETON_ROW_COUNT }, (_, rowIndex) => (
              // eslint-disable-next-line react/no-array-index-key -- fixed-count skeleton placeholder rows, no real identity
              <tr key={rowIndex} role={stackedRole('row')}>
                {columns.map((column) => (
                  // eslint-disable-next-line react/jsx-props-no-spreading -- role and label of a stacked cell, see `cellProps`
                  <td key={column.key} {...cellProps(column)}>
                    <Skeleton variant="text" />
                  </td>
                ))}
              </tr>
            ))}
          {!isLoading &&
            rows.map((row, rowIndex) => (
              <tr
                key={resolveRowKey(rowKey, row, rowIndex)}
                className={onRowClick ? styles.clickableRow : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={
                  onRowClick
                    ? (event) => handleRowKeyDown(event, row, onRowClick)
                    : undefined
                }
                tabIndex={onRowClick ? 0 : undefined}
                role={rowRole(Boolean(onRowClick), isStacked)}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    // eslint-disable-next-line react/jsx-props-no-spreading -- role and label of a stacked cell, see `cellProps`
                    {...cellProps(column)}
                    className={classNames(
                      column.align && styles[`align-${column.align}`],
                      column.isNoWrap && styles.noWrap,
                      column.isPinned && styles.pinned,
                    )}
                  >
                    {column.render ? column.render(row) : row[column.key]}
                  </td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>

      {!isLoading && rows.length === 0 && (
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          headingLevel={emptyHeadingLevel}
        />
      )}

      {!isLoading && hasMore && onLoadMore && (
        <div className={styles.loadMore}>
          <Button
            variant="secondary"
            onClick={onLoadMore}
            loading={isLoadingMore}
          >
            {loadMoreLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

const columnShape = PropTypes.shape({
  key: PropTypes.string.isRequired,
  header: PropTypes.node.isRequired,
  align: PropTypes.oneOf(['left', 'center', 'right']),
  // Keeps short values, such as dates, on one line.
  isNoWrap: PropTypes.bool,
  // Stays in view while the other columns scroll sideways; the last one only.
  isPinned: PropTypes.bool,
  render: PropTypes.func,
});

DataTable.propTypes = {
  columns: PropTypes.arrayOf(columnShape).isRequired,
  // eslint-disable-next-line react/forbid-prop-types -- row shape is entirely caller-defined, keyed only by `columns[].key`/`.render`
  rows: PropTypes.arrayOf(PropTypes.object).isRequired,
  rowKey: PropTypes.oneOfType([PropTypes.string, PropTypes.func]),
  isLoading: PropTypes.bool,
  emptyTitle: PropTypes.string.isRequired,
  emptyDescription: PropTypes.string,
  emptyHeadingLevel: PropTypes.oneOf([1, 2, 3, 4, 5, 6]),
  hasMore: PropTypes.bool,
  isLoadingMore: PropTypes.bool,
  onLoadMore: PropTypes.func,
  loadMoreLabel: PropTypes.string,
  onRowClick: PropTypes.func,
  // Read by assistive technology, not shown.
  caption: PropTypes.string,
  dense: PropTypes.bool,
  isStacked: PropTypes.bool,
};
