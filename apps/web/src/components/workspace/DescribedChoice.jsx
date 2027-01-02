/** One of a few options, each with a line on what it means. */

import { useId } from 'react';
import PropTypes from 'prop-types';
import { Radio } from '@desavii/ui/components/form-controls';
import styles from './DescribedChoice.module.scss';

export default function DescribedChoice({ label, options, value, onChange }) {
  const name = useId();

  return (
    <fieldset className={styles.choice}>
      <legend className={styles.legend}>{label}</legend>
      {options.map((option) => (
        <Radio
          key={option.value}
          name={name}
          value={option.value}
          checked={option.value === value}
          onChange={() => onChange(option.value)}
          label={
            <span className={styles.option}>
              <span className={styles.name}>{option.label}</span>{' '}
              <span className={styles.summary}>{option.summary}</span>
            </span>
          }
        />
      ))}
    </fieldset>
  );
}

DescribedChoice.propTypes = {
  label: PropTypes.string.isRequired,
  options: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
      summary: PropTypes.string.isRequired,
    }),
  ).isRequired,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
};
