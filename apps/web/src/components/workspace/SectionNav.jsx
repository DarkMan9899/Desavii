/**
 * The pages of one record side by side, each with its own address: a row of
 * links that scrolls by itself when it does not fit.
 */

import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import RouterLink from '../RouterLink.jsx';
import styles from './SectionNav.module.scss';

export default function SectionNav({ label, items, current }) {
  const listRef = useRef(null);

  // On a narrow screen the page one is on may start out of sight.
  useEffect(() => {
    const list = listRef.current;
    const link = list.querySelector('[aria-current="page"]');
    if (link) list.scrollLeft = link.offsetLeft - list.offsetLeft;
  }, [current]);

  return (
    <nav aria-label={label}>
      <ul ref={listRef} className={styles.list}>
        {items.map((item) => (
          <li key={item.id}>
            <RouterLink
              href={item.href}
              className={styles.link}
              aria-current={item.id === current ? 'page' : undefined}
            >
              {item.label}
            </RouterLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

SectionNav.propTypes = {
  label: PropTypes.string.isRequired,
  items: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
      href: PropTypes.string.isRequired,
    }),
  ).isRequired,
  current: PropTypes.string.isRequired,
};
