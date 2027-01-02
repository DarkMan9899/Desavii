/**
 * Under a list: how many records are shown, and more of them on request.
 * Records already on screen stay there when only the next page fails.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import useWorkspaceFormat from '../../hooks/useWorkspaceFormat.js';
import styles from './ListFooter.module.scss';

export default function ListFooter({ query, count }) {
  const { t } = useTranslation();
  const { formatNumber } = useWorkspaceFormat();
  const {
    isPending = false,
    isError = false,
    hasNextPage = false,
    fetchNextPage,
    isFetchingNextPage = false,
  } = query;

  return (
    <>
      {isError && (
        <div className={styles.alert}>
          <Alert variant="danger" title={t('workspace.common.loadMoreError')} />
        </div>
      )}
      {!isPending && count > 0 && (
        <div className={styles.footer}>
          <p className={styles.count} role="status">
            {t('workspace.common.shown', { value: formatNumber(count) })}
          </p>
          {hasNextPage && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => fetchNextPage()}
              loading={isFetchingNextPage}
            >
              {t('workspace.common.loadMore')}
            </Button>
          )}
        </div>
      )}
    </>
  );
}

/** What React Query returned for a list. */
export const listQueryShape = PropTypes.shape({
  isPending: PropTypes.bool,
  isError: PropTypes.bool,
  refetch: PropTypes.func,
  hasNextPage: PropTypes.bool,
  fetchNextPage: PropTypes.func,
  isFetchingNextPage: PropTypes.bool,
});

ListFooter.propTypes = {
  query: listQueryShape.isRequired,
  // Records on screen.
  count: PropTypes.number.isRequired,
};
