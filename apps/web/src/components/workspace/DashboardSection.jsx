/** A part of the dashboard made of several blocks under one heading. */

import { useId } from 'react';
import PropTypes from 'prop-types';
import styles from './DashboardSection.module.scss';

export default function DashboardSection({
  title,
  description = undefined,
  controls = undefined,
  isUpdating = false,
  children,
}) {
  const titleId = useId();

  return (
    <section
      className={styles.section}
      aria-labelledby={titleId}
      aria-busy={isUpdating}
    >
      <div className={styles.header}>
        <div>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          {description && <p className={styles.description}>{description}</p>}
        </div>
        {controls}
      </div>
      {children}
    </section>
  );
}

DashboardSection.propTypes = {
  title: PropTypes.string.isRequired,
  description: PropTypes.string,
  // What changes the figures below, beside the heading.
  controls: PropTypes.node,
  // Newer figures are on their way.
  isUpdating: PropTypes.bool,
  children: PropTypes.node.isRequired,
};
