import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { readPreference, writePreference } from './displayPreferences.js';

describe('displayPreferences', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  test('returns what was written, and the fallback for what never was', () => {
    writePreference('admin', 'closedGroups', ['system']);
    expect(readPreference('admin', 'closedGroups', [])).toEqual(['system']);
    expect(readPreference('admin', 'theme', 'light')).toBe('light');
  });

  test('each workspace keeps its own', () => {
    writePreference('admin', 'theme', 'dark');
    expect(readPreference('partner', 'theme', 'light')).toBe('light');
  });

  test('a value that is not JSON counts as never written', () => {
    window.localStorage.setItem('desavii.admin.theme', '{broken');
    expect(readPreference('admin', 'theme', null)).toBeNull();
  });

  test('works without storage: nothing is remembered and nothing fails', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => writePreference('admin', 'theme', 'dark')).not.toThrow();
    expect(readPreference('admin', 'theme', 'light')).toBe('light');
  });
});
