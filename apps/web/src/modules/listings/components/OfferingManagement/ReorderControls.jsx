/**
 * ReorderControls — Phase B5. "Move up" / "Move down" for one row of a
 * Partner-ordered list (menu sections and dishes, catalog sections and
 * items). Buttons, never drag-only, so keyboard and touch users can order
 * a menu too. Each button names the row it moves; at an end of the list it
 * is disabled, and when the button just used becomes disabled the focus
 * moves to its sibling so it is never dropped on the page.
 */

import { useRef } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import styles from './ReorderControls.module.scss';

const UP = 0;
const DOWN = 1;

export default function ReorderControls({
  label,
  index,
  count,
  onMove,
  disabled = false,
}) {
  const { t } = useTranslation();
  const groupRef = useRef(null);

  async function move(delta) {
    await onMove(delta);
    const target = index + delta;
    const buttons = groupRef.current?.querySelectorAll('button') ?? [];
    if (delta < 0 && target === 0) buttons[DOWN]?.focus();
    if (delta > 0 && target === count - 1) buttons[UP]?.focus();
  }

  if (count < 2) return null;
  return (
    <div
      ref={groupRef}
      className={styles.controls}
      role="group"
      aria-label={t('partner.offerings.reorderGroup', { label })}
    >
      <Button
        variant="ghost"
        size="sm"
        disabled={disabled || index === 0}
        ariaLabel={t('partner.offerings.moveUp', { label })}
        onClick={() => move(-1)}
      >
        <span aria-hidden="true">↑</span>
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={disabled || index === count - 1}
        ariaLabel={t('partner.offerings.moveDown', { label })}
        onClick={() => move(1)}
      >
        <span aria-hidden="true">↓</span>
      </Button>
    </div>
  );
}

ReorderControls.propTypes = {
  label: PropTypes.string.isRequired,
  index: PropTypes.number.isRequired,
  count: PropTypes.number.isRequired,
  onMove: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
};
