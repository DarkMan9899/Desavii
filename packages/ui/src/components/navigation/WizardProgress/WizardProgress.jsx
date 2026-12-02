/**
 * WizardProgress — Phase 5 (Partner Listing Wizard)'s multi-step
 * progress indicator. By default only completed or the current step are
 * clickable (`onStepClick`) — a not-yet-reached step stays disabled, since
 * the wizard's own step order encodes real prerequisites. A caller whose
 * prerequisites are already met (a saved draft) passes
 * `navigableStepIds` to open more steps than that.
 *
 * Phase A1: `attentionStepIds` marks steps that still block the wizard's
 * goal. The marker is an icon, never colour alone, and the caller names
 * the state in `stepAriaLabel` (it knows the wording and the language).
 * Attention outranks "completed": a step can't be done and blocking.
 *
 * Where the step row scrolls (below `laptop`), the current step is
 * scrolled into view whenever it changes — horizontally, inside the row
 * only, so the page itself never jumps.
 */

import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import styles from './WizardProgress.module.scss';

function AttentionIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
      <path
        d="M8 3.5v5.5M8 12.25v.25"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
      <path
        d="M3.5 8.5 6.5 11.5 12.5 4.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function WizardProgress({
  steps,
  currentStepId,
  completedStepIds = [],
  navigableStepIds = undefined,
  attentionStepIds = [],
  onStepClick,
  ariaLabel,
  summaryText,
  stepAriaLabel = (step) => step.label,
}) {
  const listRef = useRef(null);

  useEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector('[aria-current="step"]');
    if (!current || list.scrollWidth <= list.clientWidth) return;
    // Measured against the row itself, never `offsetLeft` (relative to the
    // nearest positioned ancestor, which beside a sidebar is the page).
    const listBox = list.getBoundingClientRect();
    const itemBox = current.closest('li').getBoundingClientRect();
    const itemStart = itemBox.left - listBox.left + list.scrollLeft;
    list.scrollLeft = itemStart - (listBox.width - itemBox.width) / 2;
  }, [currentStepId]);

  return (
    <nav aria-label={ariaLabel} className={styles.wizardProgress}>
      <p className={styles.summary}>{summaryText}</p>
      <ol className={styles.steps} ref={listRef}>
        {steps.map((step, index) => {
          const needsAttention = attentionStepIds.includes(step.id);
          const isCompleted =
            !needsAttention && completedStepIds.includes(step.id);
          const isCurrent = step.id === currentStepId;
          const isClickable =
            isCurrent ||
            (navigableStepIds
              ? navigableStepIds.includes(step.id)
              : completedStepIds.includes(step.id));

          return (
            <li className={styles.step} key={step.id}>
              <button
                type="button"
                className={[
                  styles.stepButton,
                  isCurrent && styles['stepButton--current'],
                  isCompleted && styles['stepButton--completed'],
                  needsAttention && styles['stepButton--attention'],
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={stepAriaLabel(step)}
                disabled={!isClickable}
                onClick={() => isClickable && onStepClick(step.id)}
              >
                <span className={styles.stepNumber}>
                  {needsAttention && <AttentionIcon />}
                  {isCompleted && <CheckIcon />}
                  {!needsAttention && !isCompleted && index + 1}
                </span>
                <span className={styles.stepLabel}>{step.label}</span>
              </button>
              {index < steps.length - 1 && (
                <span className={styles.connector} aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

WizardProgress.propTypes = {
  steps: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
    }),
  ).isRequired,
  currentStepId: PropTypes.string.isRequired,
  completedStepIds: PropTypes.arrayOf(PropTypes.string),
  navigableStepIds: PropTypes.arrayOf(PropTypes.string),
  attentionStepIds: PropTypes.arrayOf(PropTypes.string),
  onStepClick: PropTypes.func.isRequired,
  ariaLabel: PropTypes.string.isRequired,
  summaryText: PropTypes.string.isRequired,
  stepAriaLabel: PropTypes.func,
};
