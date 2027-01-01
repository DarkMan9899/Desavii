/** A few choices in a row, one pressed: a period, a ready-made view. */

import PropTypes from 'prop-types';
import { Button } from '@desavii/ui/components/primitives';
import styles from './ChoiceButtons.module.scss';

export default function ChoiceButtons({
  label,
  choices,
  chosen = undefined,
  onChoose,
}) {
  return (
    <div role="group" aria-label={label} className={styles.choices}>
      {choices.map((choice) => (
        <Button
          key={choice.id}
          size="sm"
          variant={choice.id === chosen ? 'primary' : 'secondary'}
          ariaPressed={choice.id === chosen}
          onClick={() => onChoose(choice.id)}
        >
          {choice.label}
        </Button>
      ))}
    </div>
  );
}

ChoiceButtons.propTypes = {
  label: PropTypes.string.isRequired,
  choices: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
    }),
  ).isRequired,
  // None is pressed when what is shown is not one of the choices.
  chosen: PropTypes.string,
  onChoose: PropTypes.func.isRequired,
};
