/**
 * The search and filters above an Admin list. The search is always in
 * sight; on phones the other filters open on request, so the list itself
 * starts near the top.
 */

import { Children, useId, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import styles from './ListFilters.module.scss';

const ICON_SIZE = 16;

export default function ListFilters({
  search = undefined,
  activeCount,
  onClear,
  children = undefined,
}) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const fieldsId = useId();
  const hasFields = Children.toArray(children).length > 0;

  return (
    <div
      role="search"
      aria-label={t('workspace.common.filters')}
      className={styles.filters}
    >
      {search && <div className={styles.search}>{search}</div>}
      {hasFields && (
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={isOpen}
          aria-controls={fieldsId}
          onClick={() => setIsOpen((current) => !current)}
        >
          <SlidersHorizontal size={ICON_SIZE} aria-hidden="true" />
          {activeCount > 0
            ? t('workspace.common.filtersActive', { value: activeCount })
            : t('workspace.common.filters')}
        </button>
      )}
      {hasFields && (
        <div
          id={fieldsId}
          className={[styles.fields, !isOpen && styles['fields--closed']]
            .filter(Boolean)
            .join(' ')}
        >
          {children}
        </div>
      )}
      {activeCount > 0 && (
        <div className={styles.clear}>
          <Button
            variant="ghost"
            onClick={onClear}
            iconLeft={<X size={ICON_SIZE} aria-hidden="true" />}
          >
            {t('workspace.common.clearFilters')}
          </Button>
        </div>
      )}
    </div>
  );
}

ListFilters.propTypes = {
  search: PropTypes.node,
  // Filters that differ from the default list, the search included.
  activeCount: PropTypes.number.isRequired,
  onClear: PropTypes.func.isRequired,
  children: PropTypes.node,
};
