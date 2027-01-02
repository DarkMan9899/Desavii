import { describe, expect, test } from 'vitest';
import {
  changedDescriptions,
  findShownDescription,
  toDescriptions,
} from './companyDescription.js';

const row = (code, description) => ({ language_code: code, description });

describe('companyDescription', () => {
  test('a form gets exactly what is stored, never another language', () => {
    expect(toDescriptions([row('ru', 'Домики')])).toEqual({
      hy: '',
      ru: 'Домики',
      en: '',
    });
    expect(toDescriptions()).toEqual({ hy: '', ru: '', en: '' });
  });

  test('only the changed languages are saved, a cleared one as empty', () => {
    const saved = { hy: 'Տնակներ', ru: 'Домики', en: 'Cabins' };
    expect(
      changedDescriptions({ ...saved, ru: '', en: 'Eco cabins' }, saved),
    ).toEqual({ ru: '', en: 'Eco cabins' });
    expect(changedDescriptions(saved, saved)).toEqual({});
  });

  test.each([
    [
      'its own text',
      'hy',
      [row('en', 'Cabins'), row('hy', 'Տնակներ')],
      'Տնակներ',
    ],
    [
      'English first',
      'ru',
      [row('hy', 'Տնակներ'), row('en', 'Cabins')],
      'Cabins',
    ],
    ['any other text', 'en', [row('ru', 'Домики'), row('hy', ' ')], 'Домики'],
    ['nothing without any', 'en', [row('en', null)], ''],
  ])('a reader is shown %s', (_, language, translations, shown) => {
    expect(findShownDescription(translations, language)).toBe(shown);
  });
});
