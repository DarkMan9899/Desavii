/**
 * EmptyState — COMPONENT_LIBRARY.md Part II §4 "EmptyState".
 * Explains why a list/section has no content and offers one next action.
 * `headingLevel` is 3 inside a page's section; a page that consists of this
 * message alone passes 1.
 */

import PropTypes from 'prop-types';
import Button from '../../primitives/Button/Button.jsx';
import styles from './EmptyState.module.scss';

export default function EmptyState({
  illustration = undefined,
  title,
  headingLevel = 3,
  description = undefined,
  actionLabel = undefined,
  onAction = undefined,
}) {
  const Heading = `h${headingLevel}`;

  return (
    <div className={styles.emptyState}>
      {illustration && (
        <span className={styles.illustration} aria-hidden="true">
          {illustration}
        </span>
      )}
      <Heading className={styles.title}>{title}</Heading>
      {description && <p className={styles.description}>{description}</p>}
      {actionLabel && onAction && (
        <div className={styles.action}>
          <Button variant="primary" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

EmptyState.propTypes = {
  illustration: PropTypes.node,
  title: PropTypes.string.isRequired,
  headingLevel: PropTypes.oneOf([1, 2, 3, 4, 5, 6]),
  description: PropTypes.string,
  actionLabel: PropTypes.string,
  onAction: PropTypes.func,
};
