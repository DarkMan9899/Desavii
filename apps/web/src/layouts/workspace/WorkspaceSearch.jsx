/**
 * WorkspaceSearch — goes to a page of the workspace by name, or hands what
 * was typed to a list that can search its own records (listings, bookings).
 * It lists only what this person may open, and asks the server nothing
 * itself.
 *
 * Opens from the header or with Ctrl/⌘ + K; a dialog holding an editable
 * combobox with a listbox (WAI-ARIA APG): focus stays in the field, the
 * arrow keys move the active option.
 */

import { useEffect, useId, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Modal } from '@desavii/ui/components/feedback-overlays';
import styles from './WorkspaceSearch.module.scss';

const SHORTCUT_KEY = 'k';
const MIN_RECORD_QUERY_LENGTH = 2;

const sectionsShape = PropTypes.arrayOf(
  PropTypes.shape({
    id: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    href: PropTypes.string.isRequired,
    Icon: PropTypes.elementType.isRequired,
    groupLabel: PropTypes.string,
    hasRecordSearch: PropTypes.bool,
    // Filters that open the list on all its records, not on a part.
    recordFilters: PropTypes.objectOf(PropTypes.string),
  }),
);

function WorkspaceSearchPanel({ sections, placeholder, onDone }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const text = query.trim();

  const options = useMemo(() => {
    const needle = text.toLocaleLowerCase();
    const pages = sections
      .filter((section) =>
        [section.label, section.groupLabel ?? ''].some((name) =>
          name.toLocaleLowerCase().includes(needle),
        ),
      )
      .map(({ id, label, href, Icon }) => ({ id, label, href, Icon }));
    const records =
      text.length < MIN_RECORD_QUERY_LENGTH
        ? []
        : sections
            .filter((section) => section.hasRecordSearch)
            .map(({ id, label, href, recordFilters }) => ({
              id: `${id}-records`,
              label: t('workspace.search.findIn', {
                section: label,
                query: text,
              }),
              href: `${href}?${new URLSearchParams({ ...recordFilters, keyword: text })}`,
              Icon: Search,
            }));
    return [...pages, ...records];
  }, [sections, text, t]);
  const optionId = (index) => `${listId}-${index}`;

  useEffect(() => {
    document
      .getElementById(`${listId}-${activeIndex}`)
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, listId]);

  function open(option) {
    if (!option) return;
    onDone();
    navigate(option.href);
  }

  function handleKeyDown(event) {
    const last = options.length - 1;
    const moves = {
      ArrowDown: activeIndex >= last ? 0 : activeIndex + 1,
      ArrowUp: activeIndex <= 0 ? last : activeIndex - 1,
    };
    if (event.key in moves && options.length > 0) {
      event.preventDefault();
      setActiveIndex(moves[event.key]);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      open(options[activeIndex]);
    }
  }

  return (
    <div className={styles.panel}>
      <div className={styles.field}>
        <Search aria-hidden="true" focusable="false" />
        <input
          type="text"
          role="combobox"
          data-initial-focus
          className={styles.input}
          value={query}
          placeholder={placeholder}
          aria-label={t('workspace.search.label')}
          aria-expanded={options.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            options.length > 0 ? optionId(activeIndex) : undefined
          }
          autoComplete="off"
          spellCheck="false"
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
        />
      </div>
      <ul
        id={listId}
        role="listbox"
        aria-label={t('workspace.search.results')}
        className={styles.list}
      >
        {options.map((option, index) => (
          // The keyboard is handled by the field (aria-activedescendant);
          // these rows are never focused.
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events
          <li
            key={option.id}
            id={optionId(index)}
            role="option"
            aria-selected={index === activeIndex}
            className={[
              styles.option,
              index === activeIndex && styles.optionActive,
            ]
              .filter(Boolean)
              .join(' ')}
            onMouseMove={() => setActiveIndex(index)}
            onClick={() => open(option)}
          >
            <option.Icon aria-hidden="true" focusable="false" />
            <span className={styles.optionLabel}>{option.label}</span>
          </li>
        ))}
      </ul>
      <p role="status" className={styles.empty}>
        {options.length === 0 ? t('workspace.search.empty') : ''}
      </p>
    </div>
  );
}

WorkspaceSearchPanel.propTypes = {
  sections: sectionsShape.isRequired,
  placeholder: PropTypes.string.isRequired,
  onDone: PropTypes.func.isRequired,
};

export default function WorkspaceSearch({ sections, placeholder }) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  useEffect(() => {
    function handleShortcut(event) {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === SHORTCUT_KEY
      ) {
        // Another dialog keeps the page to itself.
        if (document.querySelector('[role="dialog"]')) return;
        event.preventDefault();
        setIsOpen(true);
      }
    }
    document.addEventListener('keydown', handleShortcut);
    return () => document.removeEventListener('keydown', handleShortcut);
  }, []);

  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        aria-label={t('workspace.search.label')}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        onClick={() => setIsOpen(true)}
      >
        <Search aria-hidden="true" focusable="false" />
        <span className={styles.triggerText}>
          {t('workspace.search.label')}
        </span>
        <kbd className={styles.shortcut}>Ctrl K</kbd>
      </button>
      <Modal
        isOpen={isOpen}
        onClose={close}
        title={t('workspace.search.label')}
        closeLabel={t('common.close')}
      >
        <WorkspaceSearchPanel
          sections={sections}
          placeholder={placeholder}
          onDone={close}
        />
      </Modal>
    </>
  );
}

WorkspaceSearch.propTypes = {
  sections: sectionsShape.isRequired,
  // Examples of what this workspace can find.
  placeholder: PropTypes.string.isRequired,
};
