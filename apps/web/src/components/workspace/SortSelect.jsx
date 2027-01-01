/** The order of an Admin list: newest or oldest records first. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import FilterSelect from './FilterSelect.jsx';

export const DEFAULT_SORT = 'newest';

export default function SortSelect({ value, onChange }) {
  const { t } = useTranslation();
  return (
    <FilterSelect
      label={t('workspace.common.sort.label')}
      options={[
        { value: DEFAULT_SORT, label: t('workspace.common.sort.newest') },
        { value: 'oldest', label: t('workspace.common.sort.oldest') },
      ]}
      value={value}
      onChange={onChange}
    />
  );
}

SortSelect.propTypes = {
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
};
