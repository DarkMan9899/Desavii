import { describe, test, expect } from 'vitest';
import { toFormValues, toProfileChanges } from './profileForm.js';

const PROFILE = {
  display_name: 'Sevan Tours',
  email: null,
  phone: '+374 10 000000',
  website: null,
  social_links: null,
  translations: [{ language_code: 'en', description: 'About us' }],
};

describe('profileForm', () => {
  test('leaves a language without a description empty', () => {
    const values = toFormValues(PROFILE);
    expect(values.descriptions).toEqual({ en: 'About us', hy: '', ru: '' });
    expect(values.email).toBe('');
    expect(values.socialLinks.facebook).toBe('');
  });

  test('sends only the languages that were changed', () => {
    const saved = toFormValues(PROFILE);
    expect(toProfileChanges(saved, saved).descriptions).toEqual([]);
    const changes = toProfileChanges(
      { ...saved, descriptions: { ...saved.descriptions, ru: 'О нас' } },
      saved,
    );
    expect(changes.descriptions).toEqual([
      { locale: 'ru', description: 'О нас' },
    ]);
    expect(changes.details).not.toHaveProperty('descriptions');
    expect(changes.details.displayName).toBe('Sevan Tours');
  });
});
