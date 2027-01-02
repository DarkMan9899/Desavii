/**
 * A search with one choice among the records it finds. Records that are
 * already taken stay in the list, marked and unavailable, so nobody
 * wonders where they went.
 */

import { useId } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { ErrorState, Skeleton } from '@desavii/ui/components/feedback-overlays';
import AdminSearchField from './AdminSearchField.jsx';
import styles from './RecordPicker.module.scss';

const SKELETON_LINES = 4;

export default function RecordPicker({
  title,
  searchLabel,
  searchPlaceholder = undefined,
  keyword,
  onSearch,
  query,
  options,
  emptyText,
  chosenId = null,
  onChoose,
}) {
  const { t } = useTranslation();
  const groupName = useId();
  const optionId = (option) => `${groupName}-${option.id}`;

  return (
    <div className={styles.content}>
      <AdminSearchField
        label={searchLabel}
        placeholder={searchPlaceholder}
        value={keyword}
        onSearch={onSearch}
      />
      {query.isPending && <Skeleton variant="text" count={SKELETON_LINES} />}
      {query.isError && (
        <ErrorState
          title={t('workspace.common.loadError')}
          retryLabel={t('workspace.common.retry')}
          onRetry={query.refetch}
        />
      )}
      {!query.isPending && !query.isError && options.length === 0 && (
        <p className={styles.description} role="status">
          {emptyText}
        </p>
      )}
      {options.length > 0 && (
        <fieldset className={styles.options}>
          <legend className={styles.legend}>{title}</legend>
          {options.map((option) => (
            <label
              key={option.id}
              htmlFor={optionId(option)}
              className={styles.option}
            >
              <input
                id={optionId(option)}
                type="radio"
                name={groupName}
                className={styles.radio}
                checked={option.id === chosenId}
                disabled={Boolean(option.unavailableNote)}
                onChange={() => onChoose(option)}
              />
              <span className={styles.text}>
                {option.name}
                <span className={styles.detail}>{option.detail}</span>
              </span>
              {option.unavailableNote && (
                <span className={styles.detail}>{option.unavailableNote}</span>
              )}
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}

export const recordPickerPropTypes = {
  title: PropTypes.string.isRequired,
  searchLabel: PropTypes.string.isRequired,
  searchPlaceholder: PropTypes.string,
  keyword: PropTypes.string.isRequired,
  onSearch: PropTypes.func.isRequired,
  query: PropTypes.shape({
    isPending: PropTypes.bool,
    isError: PropTypes.bool,
    refetch: PropTypes.func,
  }).isRequired,
  options: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.number.isRequired,
      name: PropTypes.string.isRequired,
      detail: PropTypes.string,
      // Why this one cannot be chosen.
      unavailableNote: PropTypes.string,
    }),
  ).isRequired,
  emptyText: PropTypes.string.isRequired,
};

RecordPicker.propTypes = {
  ...recordPickerPropTypes,
  chosenId: PropTypes.number,
  onChoose: PropTypes.func.isRequired,
};
