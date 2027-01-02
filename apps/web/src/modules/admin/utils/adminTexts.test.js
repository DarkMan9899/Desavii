import { describe, test, expect } from 'vitest';
import i18n from 'i18next';
import { auditActionLabel, auditTargetLabel } from './auditLabels.js';
import { cmsPageName, cmsPublicHref } from './cmsPages.js';
import { PLATFORM_ROLES, roleName } from './platformRoles.js';
import SLUG_PATTERN from './slugPattern.js';

const LOCALES = ['hy', 'en', 'ru'];
const en = i18n.getFixedT('en');

describe('Admin texts made from data', () => {
  test.each(LOCALES)('every platform role has a name (%s)', (locale) => {
    const t = i18n.getFixedT(locale);
    const names = PLATFORM_ROLES.map((code) => roleName(t, code));
    expect(names.filter((name) => PLATFORM_ROLES.includes(name))).toEqual([]);
  });

  test('an audit action without a translation is still readable', () => {
    expect(auditActionLabel(en, 'some_module.new_thing_done')).toBe(
      'some module: new thing done',
    );
  });

  test('an audit target names its kind and number', () => {
    expect(
      auditTargetLabel(en, { target_type: 'listing', target_id: 131 }),
    ).toMatch(/listing.*131/i);
  });

  test('a content page the site shows has a name and an address; any other keeps its slug', () => {
    expect(cmsPublicHref('ru', 'faq')).toBe('/ru/faq');
    expect(cmsPageName(en, 'faq')).toBe('FAQ');
    expect(cmsPublicHref('ru', 'summer-2027')).toBeNull();
    expect(cmsPageName(en, 'summer-2027')).toBe('summer-2027');
  });

  test.each([
    ['yerevan-hotels', true],
    ['a', true],
    ['Yerevan', false],
    ['two--hyphens', false],
    ['-edge', false],
    ['', false],
  ])('address part %s: %s', (text, isValid) => {
    expect(SLUG_PATTERN.test(text)).toBe(isValid);
  });
});
