/**
 * One filter of an Admin list. "All" is a real choice with the empty value.
 */

import PropTypes from 'prop-types';
import { Select } from '@desavii/ui/components/form-controls';
import useSelectTexts from '../../hooks/useSelectTexts.js';

export default function FilterSelect({
  label,
  allLabel = undefined,
  options,
  value,
  onChange,
  error = undefined,
}) {
  const selectTexts = useSelectTexts();
  return (
    <Select
      // eslint-disable-next-line react/jsx-props-no-spreading -- the select's shared, translated texts
      {...selectTexts}
      label={label}
      options={
        allLabel ? [{ value: '', label: allLabel }, ...options] : options
      }
      value={value}
      onChange={onChange}
      error={error}
    />
  );
}

FilterSelect.propTypes = {
  label: PropTypes.string.isRequired,
  allLabel: PropTypes.string,
  options: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
    }),
  ).isRequired,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  // In a form: what is wrong with the choice.
  error: PropTypes.string,
};
