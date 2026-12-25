import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  clearActiveCompanyPreference,
  getActiveCompanyPreference,
  setActiveCompanyPreference,
} from './activeCompanyPreference.js';

describe('activeCompanyPreference (apps/web/src/utils)', () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  test('stores and reads a company id per workspace and per user', () => {
    setActiveCompanyPreference('partner', 7, 12);
    setActiveCompanyPreference('manager', 7, 30);
    setActiveCompanyPreference('partner', 8, 44);

    expect(getActiveCompanyPreference('partner', 7)).toBe(12);
    expect(getActiveCompanyPreference('manager', 7)).toBe(30);
    expect(getActiveCompanyPreference('partner', 8)).toBe(44);
  });

  test('another user on the same browser never inherits the selection', () => {
    setActiveCompanyPreference('partner', 7, 12);
    expect(getActiveCompanyPreference('partner', 9)).toBeNull();
  });

  test('clear removes only that user and workspace', () => {
    setActiveCompanyPreference('partner', 7, 12);
    setActiveCompanyPreference('manager', 7, 30);
    clearActiveCompanyPreference('partner', 7);

    expect(getActiveCompanyPreference('partner', 7)).toBeNull();
    expect(getActiveCompanyPreference('manager', 7)).toBe(30);
  });

  test.each([
    ['a non-numeric value', 'abc'],
    ['zero', '0'],
    ['a negative id', '-4'],
    ['a fraction', '2.5'],
  ])('ignores a tampered stored value: %s', (_label, raw) => {
    window.localStorage.setItem('desavii:activeCompany:v1:partner:7', raw);
    expect(getActiveCompanyPreference('partner', 7)).toBeNull();
  });

  test('writes nothing for an unknown workspace, a missing user or an invalid id', () => {
    setActiveCompanyPreference('admin', 7, 12);
    setActiveCompanyPreference('partner', undefined, 12);
    setActiveCompanyPreference('partner', 7, Number.NaN);
    expect(window.localStorage.length).toBe(0);
  });

  test('treats unavailable storage as "no preference" instead of throwing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(() => setActiveCompanyPreference('partner', 7, 12)).not.toThrow();
    expect(getActiveCompanyPreference('partner', 7)).toBeNull();
  });
});
