/**
 * One titled block of an Admin page. It can wait for its own request: a
 * failed request says so and offers another try, so it is never mistaken
 * for an empty block.
 */

import { useId } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Card } from '@desavii/ui/components/primitives';
import { ErrorState, Skeleton } from '@desavii/ui/components/feedback-overlays';
import styles from './Panel.module.scss';

const SKELETON_LINES = 3;

function PanelBody({
  isLoading,
  isError,
  onRetry = undefined,
  emptyText = undefined,
  children = undefined,
}) {
  const { t } = useTranslation();
  if (isLoading) return <Skeleton variant="text" count={SKELETON_LINES} />;
  if (isError) {
    return (
      <ErrorState
        title={t('workspace.common.loadError')}
        retryLabel={t('workspace.common.retry')}
        onRetry={onRetry}
      />
    );
  }
  if (emptyText) return <p className={styles.empty}>{emptyText}</p>;
  return children;
}

PanelBody.propTypes = {
  isLoading: PropTypes.bool.isRequired,
  isError: PropTypes.bool.isRequired,
  onRetry: PropTypes.func,
  emptyText: PropTypes.string,
  children: PropTypes.node,
};

export default function Panel({
  title,
  description = undefined,
  actions = undefined,
  isLoading = false,
  isError = false,
  onRetry = undefined,
  emptyText = undefined,
  isFlush = false,
  children = undefined,
}) {
  const titleId = useId();

  return (
    <Card as="section" padding="none" aria-labelledby={titleId}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          {description && <p className={styles.description}>{description}</p>}
        </div>
        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
      <div className={isFlush ? styles.flush : styles.body}>
        <PanelBody
          isLoading={isLoading}
          isError={isError}
          onRetry={onRetry}
          emptyText={emptyText}
        >
          {children}
        </PanelBody>
      </div>
    </Card>
  );
}

Panel.propTypes = {
  title: PropTypes.string.isRequired,
  description: PropTypes.string,
  actions: PropTypes.node,
  isLoading: PropTypes.bool,
  isError: PropTypes.bool,
  onRetry: PropTypes.func,
  // Shown instead of the content when there is nothing to show.
  emptyText: PropTypes.string,
  // For a table, which brings its own cell padding.
  isFlush: PropTypes.bool,
  children: PropTypes.node,
};
