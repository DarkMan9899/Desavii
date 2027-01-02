/** Every action open on one record, side by side. */

import PropTypes from 'prop-types';
import ActionButton from './ActionButton.jsx';
import styles from './ActionButtons.module.scss';

export default function ActionButtons({ actions, size = 'sm', align = 'end' }) {
  if (actions.length === 0) return null;
  return (
    <div className={`${styles.actions} ${styles[`actions--${align}`]}`}>
      {actions.map((action) => (
        <ActionButton key={action.id} action={action} size={size} />
      ))}
    </div>
  );
}

ActionButtons.propTypes = {
  actions: PropTypes.arrayOf(
    PropTypes.shape({ id: PropTypes.string.isRequired }),
  ).isRequired,
  size: PropTypes.oneOf(['sm', 'md']),
  // `end` closes a table row or a page header; `start` follows the text.
  align: PropTypes.oneOf(['start', 'end']),
};
