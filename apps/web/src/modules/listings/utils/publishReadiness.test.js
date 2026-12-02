import { describe, test, expect, vi, afterEach } from 'vitest';
import {
  findReadinessTarget,
  focusReadinessTarget,
  getAttentionStepIds,
  getReadinessFieldLabel,
  getReadinessIssueMessage,
  getReadinessStepId,
  isMenuReadinessItem,
} from './publishReadiness.js';

const STEPS = [
  { id: 'category' },
  { id: 'basicInfo' },
  { id: 'location' },
  { id: 'attributes' },
  { id: 'media' },
  { id: 'booking' },
  { id: 'policies' },
  { id: 'review' },
];

describe('getReadinessStepId', () => {
  test('uses the server section, mapping submission to the Review step', () => {
    expect(getReadinessStepId({ field: 'media', section: 'media' })).toBe(
      'media',
    );
    expect(
      getReadinessStepId({
        field: 'publicationPeriodDays',
        section: 'submission',
      }),
    ).toBe('review');
  });

  test('falls back to the path for a payload without a section', () => {
    expect(getReadinessStepId({ field: 'policyValues.check_in_time' })).toBe(
      'policies',
    );
    expect(getReadinessStepId({ path: 'pricing.modelCode' })).toBe('booking');
    expect(getReadinessStepId({ field: 'unknownThing' })).toBeNull();
  });
});

describe('getReadinessFieldLabel', () => {
  const t = (key, fallback) => `${key}|${fallback}`;

  test('names a metadata field with its own label', () => {
    expect(
      getReadinessFieldLabel(t, { field: 'policyValues.check_in_time' }),
    ).toBe('partner.listingWizard.policies.check_in_time|check_in_time');
  });

  test('returns null for a field the message already names', () => {
    expect(getReadinessFieldLabel(t, { field: 'location.cityId' })).toBeNull();
  });
});

describe('pricing and menu items (Phase A1 closure)', () => {
  const t = (key, options) =>
    typeof options === 'object' ? `${key}|${JSON.stringify(options)}` : key;

  test('a unit-price issue is named by the unit itself, when the partner named it', () => {
    expect(
      getReadinessFieldLabel(t, {
        field: 'bookableUnits.12.price',
        params: { unitId: 12, unitLabel: 'Deluxe' },
      }),
    ).toBe('Deluxe');
    expect(
      getReadinessFieldLabel(t, {
        field: 'bookableUnits.12.price',
        params: { unitId: 12, unitLabel: null },
      }),
    ).toBeNull();
  });

  test('a unit-price issue opens the Booking & pricing step', () => {
    expect(
      getReadinessStepId({
        field: 'bookableUnits.12.price',
        section: 'booking',
      }),
    ).toBe('booking');
  });

  test('a menu item has no wizard step — it is managed on the menu page', () => {
    const item = { field: 'menu.items', section: 'menu' };
    expect(isMenuReadinessItem(item)).toBe(true);
    expect(getReadinessStepId(item)).toBeNull();
  });

  test('the dish-price sentence reads its count', () => {
    expect(
      getReadinessIssueMessage(t, {
        issue: 'MENU_ITEM_PRICE_INVALID',
        params: { count: 2 },
      }),
    ).toBe('apiErrors.issues.MENU_ITEM_PRICE_INVALID|{"count":2}');
  });
});

describe('getAttentionStepIds', () => {
  test('lists each flagged step once, in wizard order', () => {
    const issues = [
      { field: 'bookableUnits', section: 'booking' },
      { field: 'location', section: 'location' },
      { field: 'location.cityId', section: 'location' },
    ];
    expect(getAttentionStepIds(STEPS, issues)).toEqual(['location', 'booking']);
  });
});

describe('focus helpers', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  function mount(html) {
    document.body.innerHTML = `<div id="root">${html}</div>`;
    const root = document.getElementById('root');
    root.querySelectorAll('*').forEach((element) => {
      // jsdom has no layout; scrolling is irrelevant to these checks.
      // eslint-disable-next-line no-param-reassign
      element.scrollIntoView = vi.fn();
    });
    return root;
  }

  test('finds the exact field, else its parent path', () => {
    const root = mount(
      '<div data-readiness-field="location"><input id="lat" /></div>',
    );
    expect(findReadinessTarget(root, 'location.cityId')).toBe(
      root.querySelector('[data-readiness-field="location"]'),
    );
  });

  test('focuses the first control inside a custom field wrapper', () => {
    const root = mount(
      '<h2>Location</h2><div data-readiness-field="location.cityId"><button type="button" id="city">City</button></div>',
    );
    expect(focusReadinessTarget(root, 'location.cityId')).toBe(true);
    expect(document.activeElement.id).toBe('city');
  });

  test('falls back to the step heading when no field is marked', () => {
    const root = mount('<h2 id="heading">Media</h2>');
    expect(focusReadinessTarget(root, 'media')).toBe(false);
    expect(document.activeElement.id).toBe('heading');
    expect(document.activeElement.getAttribute('tabindex')).toBe('-1');
  });

  test('skips disabled controls', () => {
    const root = mount(
      '<div data-readiness-field="media"><button disabled>Upload</button><input id="file" type="file" /></div>',
    );
    focusReadinessTarget(root, 'media');
    expect(document.activeElement.id).toBe('file');
  });
});
