import { describe, test, expect } from 'vitest';
import {
  toTranslationFormState,
  toTranslationsPayload,
  hasAnyTitle,
  pickEditorText,
} from './catalogTranslations.js';

const EXISTING = {
  en: { title: 'Breakfast', description: 'Buffet' },
  hy: { title: 'Նախաճաշ', description: null },
};

describe('catalogTranslations', () => {
  test('form state has every supported language, blank when unwritten', () => {
    expect(toTranslationFormState(EXISTING, true)).toEqual({
      en: { title: 'Breakfast', description: 'Buffet' },
      hy: { title: 'Նախաճաշ', description: '' },
      ru: { title: '', description: '' },
    });
    expect(toTranslationFormState(undefined, false)).toEqual({
      en: { title: '' },
      hy: { title: '' },
      ru: { title: '' },
    });
  });

  test('a new item sends only the languages that were written', () => {
    const form = toTranslationFormState(undefined, true);
    form.en = { title: ' Airport transfer ', description: '  ' };
    expect(toTranslationsPayload(form, { withDescription: true })).toEqual({
      en: { title: 'Airport transfer', description: null },
    });
  });

  test('a language emptied while editing is removed (null), others kept', () => {
    const form = toTranslationFormState(EXISTING, true);
    form.hy.title = '';
    form.ru = { title: 'Завтрак', description: '' };
    expect(
      toTranslationsPayload(form, {
        existing: EXISTING,
        withDescription: true,
      }),
    ).toEqual({
      en: { title: 'Breakfast', description: 'Buffet' },
      hy: null,
      ru: { title: 'Завтрак', description: null },
    });
  });

  test('sections carry titles only', () => {
    const form = toTranslationFormState({ en: { title: 'Drinks' } }, false);
    expect(toTranslationsPayload(form, { withDescription: false })).toEqual({
      en: { title: 'Drinks' },
    });
  });

  test('hasAnyTitle needs at least one written language', () => {
    expect(hasAnyTitle(toTranslationFormState(undefined, false))).toBe(false);
    expect(hasAnyTitle(toTranslationFormState(EXISTING, false))).toBe(true);
  });

  test('the editor shows the UI language, else any written one', () => {
    expect(pickEditorText(EXISTING, 'hy').title).toBe('Նախաճաշ');
    // Fallback follows the supported-language order (hy, ru, en).
    expect(pickEditorText(EXISTING, 'ru').title).toBe('Նախաճաշ');
    expect(pickEditorText({ en: EXISTING.en }, 'ru').title).toBe('Breakfast');
    expect(pickEditorText({}, 'en')).toBeNull();
  });
});
