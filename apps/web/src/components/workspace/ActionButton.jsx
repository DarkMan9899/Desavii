/**
 * The button of one action on a record. A destructive action is named, not
 * shouted: it looks like every other action here and turns red in the
 * dialog that asks to confirm it.
 */

import PropTypes from 'prop-types';
import { Button } from '@desavii/ui/components/primitives';

export default function ActionButton({ action = undefined, size = 'sm' }) {
  if (!action) return null;
  return (
    <Button
      variant={action.isPrimary ? 'primary' : 'secondary'}
      size={size}
      onClick={action.run}
      loading={action.isRunning}
      disabled={action.isDisabled}
    >
      {action.label}
    </Button>
  );
}

ActionButton.propTypes = {
  action: PropTypes.shape({
    label: PropTypes.string.isRequired,
    // The decision a record is waiting for.
    isPrimary: PropTypes.bool,
    isRunning: PropTypes.bool,
    // Another decision is on its way.
    isDisabled: PropTypes.bool,
    run: PropTypes.func.isRequired,
  }),
  size: PropTypes.oneOf(['sm', 'md']),
};
