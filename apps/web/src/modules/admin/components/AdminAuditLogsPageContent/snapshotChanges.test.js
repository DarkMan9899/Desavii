import { describe, test, expect } from 'vitest';
import snapshotChanges from './snapshotChanges.js';

describe('snapshotChanges', () => {
  test('with both sides known it lists only what differs', () => {
    expect(
      snapshotChanges(
        { status: 'ACTIVE', name: 'Ani', tags: [1] },
        { status: 'SUSPENDED', name: 'Ani', tags: [1, 2] },
        'hidden',
      ),
    ).toEqual([
      { field: 'status', before: 'ACTIVE', after: 'SUSPENDED' },
      { field: 'tags', before: '[1]', after: '[1,2]' },
    ]);
  });

  test('with one side only it lists everything', () => {
    expect(snapshotChanges(null, { name: 'Tours', id: 3 }, 'hidden')).toEqual([
      { field: 'name', before: undefined, after: 'Tours' },
      { field: 'id', before: undefined, after: '3' },
    ]);
  });

  test('nothing recorded gives nothing', () => {
    expect(snapshotChanges(null, null, 'hidden')).toEqual([]);
  });

  test('hides anything named like a secret, at any depth', () => {
    const changes = snapshotChanges(
      null,
      { value: { apiKey: 'k-1', items: [{ password: 'p-1' }] } },
      'hidden',
    );
    expect(JSON.stringify(changes)).not.toMatch(/k-1|p-1/);
  });
});
