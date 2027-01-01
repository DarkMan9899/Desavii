/** A few things to do next, each a whole card to press. */

import PropTypes from 'prop-types';
import { ArrowRight } from 'lucide-react';
import RouterLink from '../RouterLink.jsx';
import styles from './ActionCards.module.scss';

const ICON_SIZE = 22;
const ARROW_SIZE = 18;

export default function ActionCards({ label, actions }) {
  return (
    <nav aria-label={label}>
      <ul className={styles.cards}>
        {actions.map(({ id, icon: Icon, title, hint, href }) => (
          <li key={id}>
            <RouterLink href={href} className={styles.card}>
              <span className={styles.icon}>
                <Icon size={ICON_SIZE} aria-hidden="true" />
              </span>
              <span className={styles.text}>
                <span className={styles.title}>{title}</span>
                <span className={styles.hint}>{hint}</span>
              </span>
              <ArrowRight
                size={ARROW_SIZE}
                aria-hidden="true"
                className={styles.arrow}
              />
            </RouterLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

ActionCards.propTypes = {
  // What the actions have in common, for a screen reader.
  label: PropTypes.string.isRequired,
  actions: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      icon: PropTypes.elementType.isRequired,
      title: PropTypes.string.isRequired,
      hint: PropTypes.string.isRequired,
      href: PropTypes.string.isRequired,
    }),
  ).isRequired,
};
