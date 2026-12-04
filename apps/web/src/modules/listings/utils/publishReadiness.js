/**
 * Phase A1 — the web side of the publication-readiness contract
 * (`apps/api/src/core/domain/listingPublishReadiness.js`). The server
 * decides what is required; this file only maps each issue to the wizard
 * step that fixes it, names it for a partner, and moves focus to it.
 *
 * Every issue and suggestion carries a `section` (the server's own word
 * for "the part of the listing that fixes it"). Each section is a wizard
 * step id, except `submission`, which is chosen on the Review step, and
 * `menu`, which a restaurant manages on its own page (no wizard step). An
 * issue from an older payload without `section` falls back to its path.
 */

import { getIssueMessage } from '../../../utils/apiErrorFeedback.js';

const STEP_ID_BY_SECTION = Object.freeze({
  basicInfo: 'basicInfo',
  location: 'location',
  attributes: 'attributes',
  media: 'media',
  booking: 'booking',
  policies: 'policies',
  content: 'content',
  submission: 'review',
});

// Pre-A1 issues (and Zod details) carry only a path.
const STEP_ID_BY_PATH_ROOT = Object.freeze({
  translations: 'basicInfo',
  location: 'location',
  attributeValues: 'attributes',
  media: 'media',
  bookableUnits: 'booking',
  pricing: 'booking',
  policyValues: 'policies',
  highlights: 'content',
  faqs: 'content',
  publicationPeriodDays: 'review',
});

// `attributeValues.<code>` / `policyValues.<code>` -> the label namespace
// the field itself uses (`MetadataFieldRenderer`).
const LABEL_NAMESPACE_BY_PATH_ROOT = Object.freeze({
  attributeValues: 'attributes',
  policyValues: 'policies',
});

/** The wizard step that fixes `issue`, or null when none does. */
export function getReadinessStepId(issue) {
  const path = issue.field ?? issue.path ?? '';
  return (
    STEP_ID_BY_SECTION[issue.section] ??
    STEP_ID_BY_PATH_ROOT[path.split('.')[0]] ??
    null
  );
}

/**
 * A readiness item managed on its own page rather than a wizard step: a
 * restaurant's menu, or (Phase B5) any other listing's catalog.
 */
export function isMenuReadinessItem(item) {
  return item.section === 'menu' || item.section === 'catalog';
}

/** The group name of such an item: the restaurant's menu, or the catalog. */
export function getOffPageGroupLabelKey(item) {
  return item?.section === 'catalog'
    ? 'partner.listingWizard.readiness.catalogGroup'
    : 'partner.listingWizard.readiness.menuGroup';
}

/**
 * The field's own label: a metadata field's label, or a bookable unit's
 * own name for a unit-price issue (`bookableUnits.<id>.price`) when the
 * partner named it; otherwise null.
 */
export function getReadinessFieldLabel(t, issue) {
  const path = issue.field ?? issue.path ?? '';
  const [root, code] = path.split('.');
  if (root === 'bookableUnits' && code) {
    return issue.params?.unitLabel || null;
  }
  const namespace = LABEL_NAMESPACE_BY_PATH_ROOT[root];
  if (!namespace || !code) return null;
  return t(`partner.listingWizard.${namespace}.${code}`, code);
}

// Readiness issues whose sentence reads the issue's own safe `params`.
const PARAMETERISED_ISSUES = new Set(['MENU_ITEM_PRICE_INVALID']);

/** A blocking issue's sentence, in the partner's language. */
export function getReadinessIssueMessage(t, issue) {
  if (PARAMETERISED_ISSUES.has(issue.issue)) {
    return t(`apiErrors.issues.${issue.issue}`, issue.params ?? {});
  }
  return getIssueMessage(t, {
    path: issue.field ?? issue.path ?? '',
    issue: issue.issue,
  });
}

/**
 * The issue as one phrase — "Check-in time: Set this required policy." —
 * for an accessible name, so several items of the same kind (three
 * required policies) never share one name.
 */
export function describeIssue(t, issue) {
  const label = getReadinessFieldLabel(t, issue);
  const message = getReadinessIssueMessage(t, issue);
  return label ? `${label}: ${message}` : message;
}

/** An optional suggestion's sentence, in the partner's language. */
export function getRecommendationMessage(t, recommendation) {
  return t(
    `partner.listingWizard.readiness.recommendations.${recommendation.code}`,
    recommendation.params ?? {},
  );
}

/** Wizard step ids with at least one blocking issue, in `steps` order. */
export function getAttentionStepIds(steps, issues) {
  const flagged = new Set(issues.map(getReadinessStepId));
  return steps.map((step) => step.id).filter((id) => flagged.has(id));
}

const FOCUSABLE_SELECTOR = [
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'button:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * The element marked `data-readiness-field` for `field` (or, for a
 * nested path such as `location.cityId`, its parent `location`) inside
 * `root`, or null while it hasn't rendered yet.
 */
export function findReadinessTarget(root, field) {
  if (!root || !field) return null;
  const segments = field.split('.');
  const { length: depth } = segments;
  for (let length = depth; length > 0; length -= 1) {
    const name = segments.slice(0, length).join('.');
    const target = root.querySelector(
      `[data-readiness-field="${CSS.escape(name)}"]`,
    );
    if (target) return target;
  }
  return null;
}

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Moves focus to the control that fixes `field`: the marked element
 * itself when it is focusable, otherwise its first focusable descendant
 * (custom controls such as `Select`, the map picker or a stepper own
 * their own inputs — `setError`'s `shouldFocus` can't reach those).
 * With no marked target, the step's heading receives focus instead, so
 * focus never stays on the button that navigated away.
 *
 * @returns {boolean} true when a field (not the heading fallback) was focused.
 */
export function focusReadinessTarget(root, field) {
  const container = findReadinessTarget(root, field);
  const control = container?.matches(FOCUSABLE_SELECTOR)
    ? container
    : container?.querySelector(FOCUSABLE_SELECTOR);
  const heading = root?.querySelector('h2');
  const target = control ?? heading;
  if (!target) return false;
  if (!control) target.setAttribute('tabindex', '-1');
  target.scrollIntoView({
    block: 'center',
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
  });
  target.focus({ preventScroll: true });
  return Boolean(control);
}
