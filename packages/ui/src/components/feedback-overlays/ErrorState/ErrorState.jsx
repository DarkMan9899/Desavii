/**
 * ErrorState — the platform's one "request failed, let the user retry"
 * surface, mirroring `EmptyState`'s shape (title + optional description
 * + optional action) rather than re-implementing it per page.
 * `headingLevel` works as in `EmptyState`.
 */

import PropTypes from 'prop-types';
import { AlertTriangle } from 'lucide-react';
import Button from '../../primitives/Button/Button.jsx';
import styles from './ErrorState.module.scss';

export default function ErrorState({
  title,
  headingLevel = 3,
  description = undefined,
  retryLabel = undefined,
  onRetry = undefined,
}) {
  const Heading = `h${headingLevel}`;

  return (
    <div className={styles.errorState} role="alert">
      <AlertTriangle
        className={styles.icon}
        aria-hidden="true"
        focusable="false"
      />
      <Heading className={styles.title}>{title}</Heading>
      {description && <p className={styles.description}>{description}</p>}
      {retryLabel && onRetry && (
        <div className={styles.action}>
          <Button variant="secondary" onClick={onRetry}>
            {retryLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

ErrorState.propTypes = {
  title: PropTypes.string.isRequired,
  headingLevel: PropTypes.oneOf([1, 2, 3, 4, 5, 6]),
  description: PropTypes.string,
  retryLabel: PropTypes.string,
  onRetry: PropTypes.func,
};
