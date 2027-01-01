/**
 * The menu of a workspace: its Dashboard, then groups that open and close
 * (disclosure pattern). A group with a single entry for this person is
 * that entry, without a level of its own.
 *
 * `isRail` is the icon-only form: every entry stays one press away, named
 * for assistive technology and by a label beside it on hover and focus.
 * `isTouch` gives every entry the height a finger needs.
 */

import { useEffect, useId, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import styles from './WorkspaceNavigation.module.scss';

const sectionShape = PropTypes.shape({
  id: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
  href: PropTypes.string.isRequired,
  Icon: PropTypes.elementType.isRequired,
  // How much waits there: the number, and the same in words.
  count: PropTypes.shape({
    text: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
  }),
});

function SectionLink({
  section,
  isActive,
  isRail,
  onNavigate = undefined,
  onPoint = undefined,
}) {
  const { Icon, count } = section;
  const name = count ? `${section.label}, ${count.label}` : section.label;
  const point = (event) =>
    onPoint?.({
      label: name,
      top: event.currentTarget.getBoundingClientRect().top,
    });
  const unpoint = () => onPoint?.(null);
  return (
    <Link
      to={section.href}
      aria-current={isActive ? 'page' : undefined}
      aria-label={isRail || count ? name : undefined}
      className={[styles.link, isActive && styles.linkActive]
        .filter(Boolean)
        .join(' ')}
      onClick={onNavigate}
      onMouseEnter={point}
      onMouseLeave={unpoint}
      onFocus={point}
      onBlur={unpoint}
    >
      <Icon className={styles.icon} aria-hidden="true" focusable="false" />
      {!isRail && <span className={styles.label}>{section.label}</span>}
      {count && (
        <span
          aria-hidden="true"
          className={isRail ? styles.countMark : styles.count}
        >
          {!isRail && count.text}
        </span>
      )}
    </Link>
  );
}

SectionLink.propTypes = {
  section: sectionShape.isRequired,
  isActive: PropTypes.bool.isRequired,
  isRail: PropTypes.bool.isRequired,
  onNavigate: PropTypes.func,
  onPoint: PropTypes.func,
};

/**
 * Scrolls the menu column to an entry outside its view. `scrollIntoView`
 * would do more than that: the next Tab would then start at the entry, past
 * the header and "Skip to content".
 */
function scrollColumnTo(column, link) {
  const view = column.getBoundingClientRect();
  const entry = link.getBoundingClientRect();
  const hiddenAbove = view.top - entry.top;
  const hiddenBelow = entry.bottom - view.bottom;
  if (hiddenAbove > 0) column.scrollBy({ top: -hiddenAbove - entry.height });
  if (hiddenBelow > 0) column.scrollBy({ top: hiddenBelow + entry.height });
}

export default function WorkspaceNavigation({
  label,
  groups,
  currentId = undefined,
  closedGroups,
  onToggleGroup,
  isRail = false,
  isTouch = false,
  onNavigate = undefined,
}) {
  const baseId = useId();
  const navRef = useRef(null);
  const [pointed, setPointed] = useState(null);

  useEffect(() => {
    const link = navRef.current.querySelector('[aria-current="page"]');
    if (!link) return;
    // The drawer keeps the focus inside itself, wherever it scrolls.
    if (isTouch) link.scrollIntoView?.({ block: 'nearest' });
    else scrollColumnTo(navRef.current.parentElement, link);
  }, [currentId, isTouch]);

  const renderLink = (section) => (
    <SectionLink
      section={section}
      isActive={section.id === currentId}
      isRail={isRail}
      onNavigate={onNavigate}
      onPoint={isRail ? setPointed : undefined}
    />
  );

  return (
    <nav
      ref={navRef}
      aria-label={label}
      className={[
        styles.nav,
        isRail && styles.navRail,
        isTouch && styles.navTouch,
      ]
        .filter(Boolean)
        .join(' ')}
      onScroll={() => setPointed(null)}
    >
      <ul className={styles.groups}>
        {groups.map((group) => {
          const isSingle = group.items.length === 1;
          const isOpen = isRail || !closedGroups.includes(group.id);
          const listId = `${baseId}-${group.id}`;
          if (isSingle) {
            return <li key={group.id}>{renderLink(group.items[0])}</li>;
          }
          return (
            <li key={group.id} className={styles.group}>
              {!isRail && (
                <button
                  type="button"
                  className={styles.groupToggle}
                  aria-expanded={isOpen}
                  aria-controls={listId}
                  onClick={() => onToggleGroup(group.id)}
                >
                  <span>{group.label}</span>
                  <ChevronDown
                    className={styles.chevron}
                    aria-hidden="true"
                    focusable="false"
                  />
                </button>
              )}
              <ul
                id={listId}
                className={styles.items}
                aria-label={group.label}
                hidden={!isOpen}
              >
                {group.items.map((section) => (
                  <li key={section.id}>{renderLink(section)}</li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
      {pointed && (
        // The link itself carries the name; this is its visible copy.
        <span
          aria-hidden="true"
          className={styles.railLabel}
          style={{ '--rail-label-top': `${pointed.top}px` }}
        >
          {pointed.label}
        </span>
      )}
    </nav>
  );
}

WorkspaceNavigation.propTypes = {
  // What this menu is of, for assistive technology.
  label: PropTypes.string.isRequired,
  groups: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      label: PropTypes.string,
      items: PropTypes.arrayOf(sectionShape).isRequired,
    }),
  ).isRequired,
  currentId: PropTypes.string,
  closedGroups: PropTypes.arrayOf(PropTypes.string).isRequired,
  onToggleGroup: PropTypes.func.isRequired,
  isRail: PropTypes.bool,
  isTouch: PropTypes.bool,
  onNavigate: PropTypes.func,
};
