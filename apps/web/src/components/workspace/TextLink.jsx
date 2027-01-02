/** A link inside a workspace page's content. */

import PropTypes from 'prop-types';
import RouterLink from '../RouterLink.jsx';
import styles from './TextLink.module.scss';

// Opened by the person's own mail or phone program, not by the site.
const CONTACT_LINK = /^(mailto|tel):/;

export default function TextLink({
  href,
  isExternal = false,
  onClick = undefined,
  children,
}) {
  if (CONTACT_LINK.test(href)) {
    return (
      <a href={href} className={styles.link}>
        {children}
      </a>
    );
  }
  if (isExternal) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={styles.link}>
        {children}
      </a>
    );
  }
  return (
    <RouterLink href={href} className={styles.link} onClick={onClick}>
      {children}
    </RouterLink>
  );
}

TextLink.propTypes = {
  href: PropTypes.string.isRequired,
  // Another site: opens in its own tab.
  isExternal: PropTypes.bool,
  // For a page of this site: what to do as it opens.
  onClick: PropTypes.func,
  children: PropTypes.node.isRequired,
};
